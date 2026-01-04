import React, { createContext, useContext, useState, useCallback, ReactNode, useEffect } from 'react';
import { notifyNewDelivery } from "@/utils/notifications";
import { supabase } from "@/integrations/supabase/client";

// Interfaces adaptées à la base de données (snake_case -> camelCase)
export interface Delivery {
  id: string;
  address: string;
  lat: number;
  lng: number;
  customerName: string;
  customerPhone?: string;
  notes?: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  estimatedTime?: number;
  estimatedDistance?: number;
  order: number;
  createdAt: Date;
  completedAt?: Date;
}

export interface Driver {
  id: string;
  name: string;
  email: string;
  phone?: string;
  currentLat?: number;
  currentLng?: number;
  isOnline: boolean;
  deliveries: Delivery[];
}

interface DeliveryContextType {
  deliveries: Delivery[];
  drivers: Driver[];
  selectedDriver: Driver | null;
  addDelivery: (delivery: Omit<Delivery, 'id' | 'order' | 'createdAt'>) => void;
  updateDelivery: (id: string, updates: Partial<Delivery>) => void;
  removeDelivery: (id: string) => void;
  reorderDeliveries: (deliveries: Delivery[]) => void;
  completeDelivery: (id: string) => void;
  setSelectedDriver: (driver: Driver | null) => void;
  updateDriverLocation: (driverId: string, lat: number, lng: number) => void;
  calculateOptimalRoute: () => void;
  totalEstimatedTime: number;
  totalEstimatedDistance: number;
}

const DeliveryContext = createContext<DeliveryContextType | undefined>(undefined);

export const useDelivery = () => {
  const context = useContext(DeliveryContext);
  if (!context) {
    throw new Error('useDelivery must be used within a DeliveryProvider');
  }
  return context;
};

interface DeliveryProviderProps {
  children: ReactNode;
}

export const DeliveryProvider: React.FC<DeliveryProviderProps> = ({ children }) => {
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [selectedDriver, setSelectedDriver] = useState<Driver | null>(null);

  // 1. Charger les chauffeurs initiaux depuis la base de données
  useEffect(() => {
    const fetchDrivers = async () => {
      const { data, error } = await supabase
        .from('drivers')
        .select('*');
      
      if (!error && data) {
        // Mapping des colonnes DB (snake_case) vers notre interface (camelCase)
        const mappedDrivers: Driver[] = data.map((d: any) => ({
          id: d.id,
          name: d.name || 'Livreur',
          email: d.email || '',
          phone: d.phone,
          currentLat: d.current_lat,
          currentLng: d.current_lng,
          isOnline: d.is_online || false,
          deliveries: []
        }));
        setDrivers(mappedDrivers);
        if (mappedDrivers.length > 0) setSelectedDriver(mappedDrivers[0]);
      }
    };

    fetchDrivers();
  }, []);

  // 2. Écouter les changements en Temps Réel (Positions & Statuts)
  useEffect(() => {
    // Canal pour les COURSES (Insertions)
    const deliveryChannel = supabase
      .channel('public:deliveries')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'deliveries' }, (payload) => {
        const newDelivery = payload.new as Delivery;
        setDeliveries((prev) => [...prev, newDelivery]);
        notifyNewDelivery(newDelivery.customerName, newDelivery.address);
      })
      .subscribe();

    // Canal pour les CHAUFFEURS (Mises à jour de position/statut)
    const driverChannel = supabase
      .channel('public:drivers')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'drivers' }, (payload) => {
        const updatedDriver = payload.new;
        setDrivers((prev) => prev.map(d => {
          if (d.id === updatedDriver.id) {
            return {
              ...d,
              currentLat: updatedDriver.current_lat,
              currentLng: updatedDriver.current_lng,
              isOnline: updatedDriver.is_online
            };
          }
          return d;
        }));
      })
      .subscribe();

    return () => {
      supabase.removeChannel(deliveryChannel);
      supabase.removeChannel(driverChannel);
    };
  }, []);

  // --- Fonctions existantes ---

  const addDelivery = useCallback((delivery: Omit<Delivery, 'id' | 'order' | 'createdAt'>) => {
    // Cette fonction sert désormais surtout pour l'UI locale optimiste
    // La vraie source de vérité est Supabase Realtime ci-dessus
    const newDelivery: Delivery = {
      ...delivery,
      id: Math.random().toString(36).substr(2, 9),
      order: deliveries.length + 1,
      createdAt: new Date(),
    };
    setDeliveries(prev => [...prev, newDelivery]);
  }, [deliveries.length]);

  const updateDelivery = useCallback((id: string, updates: Partial<Delivery>) => {
    setDeliveries(prev =>
      prev.map(d => (d.id === id ? { ...d, ...updates } : d))
    );
  }, []);

  const removeDelivery = useCallback((id: string) => {
    setDeliveries(prev => {
      const filtered = prev.filter(d => d.id !== id);
      return filtered.map((d, index) => ({ ...d, order: index + 1 }));
    });
  }, []);

  const reorderDeliveries = useCallback((newDeliveries: Delivery[]) => {
    setDeliveries(newDeliveries.map((d, index) => ({ ...d, order: index + 1 })));
  }, []);

  const completeDelivery = useCallback((id: string) => {
    setDeliveries(prev =>
      prev.map(d =>
        d.id === id
          ? { ...d, status: 'completed' as const, completedAt: new Date() }
          : d
      )
    );
  }, []);

  const updateDriverLocation = useCallback(async (driverId: string, lat: number, lng: number) => {
    // Mise à jour locale optimiste
    setDrivers(prev =>
      prev.map(d =>
        d.id === driverId ? { ...d, currentLat: lat, currentLng: lng } : d
      )
    );

    // Envoi à Supabase (C'est ce qui permet au dashboard de voir la position !)
    await supabase
      .from('drivers')
      .update({ current_lat: lat, current_lng: lng })
      .eq('id', driverId);

  }, []);

  const calculateOptimalRoute = useCallback(() => {
    // (Votre algorithme de routage existant reste inchangé ici)
    if (deliveries.length < 2) return;
    const pendingDeliveries = deliveries.filter(d => d.status === 'pending');
    if (pendingDeliveries.length < 2) return;

    const startPoint = selectedDriver 
      ? { lat: selectedDriver.currentLat || 48.8566, lng: selectedDriver.currentLng || 2.3522 }
      : { lat: 48.8566, lng: 2.3522 };

    const optimized: Delivery[] = [];
    const remaining = [...pendingDeliveries];
    let currentPoint = startPoint;

    while (remaining.length > 0) {
      let nearestIndex = 0;
      let nearestDistance = Infinity;

      remaining.forEach((delivery, index) => {
        const distance = Math.sqrt(
          Math.pow(delivery.lat - currentPoint.lat, 2) +
          Math.pow(delivery.lng - currentPoint.lng, 2)
        );
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestIndex = index;
        }
      });

      const nearest = remaining.splice(nearestIndex, 1)[0];
      optimized.push(nearest);
      currentPoint = { lat: nearest.lat, lng: nearest.lng };
    }
    const completedDeliveries = deliveries.filter(d => d.status !== 'pending');
    reorderDeliveries([...optimized, ...completedDeliveries]);
  }, [deliveries, selectedDriver, reorderDeliveries]);

  const totalEstimatedTime = deliveries
    .filter(d => d.status === 'pending')
    .reduce((acc, d) => acc + (d.estimatedTime || 0), 0);

  const totalEstimatedDistance = deliveries
    .filter(d => d.status === 'pending')
    .reduce((acc, d) => acc + (d.estimatedDistance || 0), 0);

  return (
    <DeliveryContext.Provider
      value={{
        deliveries,
        drivers,
        selectedDriver,
        addDelivery,
        updateDelivery,
        removeDelivery,
        reorderDeliveries,
        completeDelivery,
        setSelectedDriver,
        updateDriverLocation,
        calculateOptimalRoute,
        totalEstimatedTime,
        totalEstimatedDistance,
      }}
    >
      {children}
    </DeliveryContext.Provider>
  );
};