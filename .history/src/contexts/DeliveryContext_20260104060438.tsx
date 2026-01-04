import React, { createContext, useContext, useState, useCallback, ReactNode, useEffect } from 'react';
import { notifyNewDelivery } from "@/utils/notifications";
import { supabase } from "@/integrations/supabase/client";

// --- INTERFACES ---

export interface Delivery {
 id: string;
  address: string;
  lat: number;
  lng: number;
  customerName: string;
  customerPhone?: string;
  notes?: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  order: number;
  priority?: 'low' | 'medium' | 'high'; // AJOUTEZ CETTE LIGNE
  driver_id?: string | null;            // AJOUTEZ CETTE LIGNE
  createdAt: Date;
  completedAt?: Date;
  estimatedTime?: number;
  estimatedDistance?: number;
}

export interface Driver {
  id: string; // Correspond au user_id / profile.id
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

  // 1. CHARGEMENT INITIAL (JOIN PROFILES + LOCATIONS)
  useEffect(() => {
    const fetchDriversAndLocations = async () => {
      // A. Récupérer tous les profils qui sont des "livreurs"
      const { data: profilesData, error: profilesError } = await supabase
        .from('profiles')
        .select('*')
        .eq('role', 'driver');

      if (profilesError || !profilesData) return;

      // B. Récupérer les dernières positions connues
      const { data: locationsData } = await supabase
        .from('driver_locations')
        .select('*');

      // C. Fusionner les deux
      const mergedDrivers: Driver[] = profilesData.map(profile => {
        // Trouver la location correspondante
        const loc = locationsData?.find(l => l.driver_id === profile.id);
        
        return {
          id: profile.id,
          name: profile.name || 'Livreur Inconnu',
          email: profile.email,
          phone: '', // Le téléphone n'est pas dans 'profiles' d'après vos types, à ajuster si besoin
          currentLat: loc?.lat,
          currentLng: loc?.lng,
          isOnline: loc?.is_online || false,
          deliveries: []
        };
      });

      setDrivers(mergedDrivers);
      if (mergedDrivers.length > 0 && !selectedDriver) {
        setSelectedDriver(mergedDrivers[0]);
      }
    };

    fetchDriversAndLocations();
  }, []);

  // 2. ÉCOUTE TEMPS RÉEL
  useEffect(() => {
    // A. Écoute des nouvelles courses
    const deliveryChannel = supabase
      .channel('public:deliveries')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'deliveries' }, (payload) => {
        // Mapping DB -> Frontend
        const newItem = payload.new as any;
        const newDelivery: Delivery = {
          id: newItem.id,
          address: newItem.address,
          lat: newItem.lat,
          lng: newItem.lng,
          customerName: newItem.customer_name,
          customerPhone: newItem.customer_phone,
          notes: newItem.notes,
          status: newItem.status || 'pending',
          order: newItem.order_index || 0,
          createdAt: newItem.created_at ? new Date(newItem.created_at) : new Date(),
          estimatedTime: newItem.estimated_time,
          estimatedDistance: newItem.estimated_distance
        };

        setDeliveries((prev) => [...prev, newDelivery]);
        notifyNewDelivery(newDelivery.customerName, newDelivery.address);
      })
      .subscribe();

    // B. Écoute des positions (Table driver_locations)
    const locationChannel = supabase
      .channel('public:driver_locations')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'driver_locations' }, (payload) => {
        const updatedLoc = payload.new as any;
        
        // Mettre à jour le driver correspondant dans le state local
        setDrivers((prev) => prev.map(d => {
          if (d.id === updatedLoc.driver_id) {
            return {
              ...d,
              currentLat: updatedLoc.lat,
              currentLng: updatedLoc.lng,
              isOnline: updatedLoc.is_online
            };
          }
          return d;
        }));
      })
      .subscribe();

    return () => {
      supabase.removeChannel(deliveryChannel);
      supabase.removeChannel(locationChannel);
    };
  }, []);

  // --- FONCTIONS ---

  const addDelivery = useCallback((delivery: Omit<Delivery, 'id' | 'order' | 'createdAt'>) => {
    // Optimistic UI update
    const newDelivery: Delivery = {
      ...delivery,
      id: Math.random().toString(36).substr(2, 9),
      order: deliveries.length + 1,
      createdAt: new Date(),
    };
    setDeliveries(prev => [...prev, newDelivery]);
  }, [deliveries.length]);

  const updateDelivery = useCallback((id: string, updates: Partial<Delivery>) => {
    setDeliveries(prev => prev.map(d => (d.id === id ? { ...d, ...updates } : d)));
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
    // 1. Mise à jour locale (rapide)
    setDrivers(prev =>
      prev.map(d =>
        d.id === driverId ? { ...d, currentLat: lat, currentLng: lng, isOnline: true } : d
      )
    );

    // 2. Mise à jour Supabase (Persistante)
    // On vérifie d'abord si une ligne existe pour ce driver
    const { data: existing } = await supabase
      .from('driver_locations')
      .select('id')
      .eq('driver_id', driverId)
      .single();

    if (existing) {
      await supabase
        .from('driver_locations')
        .update({ 
          lat: lat, 
          lng: lng, 
          is_online: true, 
          updated_at: new Date().toISOString() 
        })
        .eq('driver_id', driverId);
    } else {
      await supabase
        .from('driver_locations')
        .insert({
          driver_id: driverId,
          lat: lat,
          lng: lng,
          is_online: true,
          updated_at: new Date().toISOString()
        });
    }

  }, []);

  const calculateOptimalRoute = useCallback(() => {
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