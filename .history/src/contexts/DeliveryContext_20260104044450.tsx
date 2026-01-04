import React, { createContext, useContext, useState, useCallback, ReactNode, useEffect } from 'react';
import { notifyNewDelivery } from "@/utils/notifications";
import { supabase } from "@/integrations/supabase/client";

export interface Delivery {
  id: string;
  address: string;
  lat: number;
  lng: number;
  customerName: string;
  customerPhone?: string;
  notes?: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  estimatedTime?: number; // in minutes
  estimatedDistance?: number; // in km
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
  const [drivers, setDrivers] = useState<Driver[]>([
    {
      id: '1',
      name: 'Jean Dupont',
      email: 'jean@example.com',
      phone: '+33 6 12 34 56 78',
      currentLat: 48.8566,
      currentLng: 2.3522,
      isOnline: true,
      deliveries: [],
    },
  ]);
  const [selectedDriver, setSelectedDriver] = useState<Driver | null>(drivers[0]);

  // Écoute en temps réel des nouvelles courses ajoutées dans la base de données
  useEffect(() => {
    const channel = supabase
      .channel('schema-db-changes')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'deliveries' },
        (payload) => {
          const newDelivery = payload.new as Delivery;
          
          // Mise à jour de l'état local
          setDeliveries((prev) => [...prev, newDelivery]);
          
          // Déclenchement de la notification push
          notifyNewDelivery(newDelivery.customerName, newDelivery.address);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const addDelivery = useCallback((delivery: Omit<Delivery, 'id' | 'order' | 'createdAt'>) => {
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

  const updateDriverLocation = useCallback((driverId: string, lat: number, lng: number) => {
    setDrivers(prev =>
      prev.map(d =>
        d.id === driverId ? { ...d, currentLat: lat, currentLng: lng } : d
      )
    );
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