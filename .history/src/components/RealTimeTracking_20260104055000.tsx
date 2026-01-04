import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Navigation, Clock, Package, MapPin, Phone, RefreshCw, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useGoogleMaps } from '@/contexts/GoogleMapsContext';
import { GoogleMap, Marker, DirectionsRenderer, useJsApiLoader } from '@react-google-maps/api';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';

interface DriverLocation {
  driver_id: string;
  lat: number;
  lng: number;
  speed: number | null;
  heading: number | null;
  is_online: boolean;
  updated_at: string;
  profile?: {
    name: string;
    email: string;
  };
  deliveries_count?: number;
}

const RealTimeTracking: React.FC = () => {
  const { companyId } = useAuth();
  const { apiKey, libraries } = useGoogleMaps();
  const [driverLocations, setDriverLocations] = useState<DriverLocation[]>([]);
  const [selectedDriver, setSelectedDriver] = useState<string | null>(null);
  const [driverDeliveries, setDriverDeliveries] = useState<any[]>([]);
  const [directions, setDirections] = useState<google.maps.DirectionsResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [mapCenter, setMapCenter] = useState({ lat: 48.8566, lng: 2.3522 });

  const { isLoaded } = useJsApiLoader({
    googleMapsApiKey: apiKey,
    libraries,
  });

  // Nouvelle fonction pour ajuster la vue automatiquement
  const onMapLoad = (map: google.maps.Map) => {
    const onlineDrivers = driverLocations.filter(d => d.is_online);
    if (onlineDrivers.length > 0) {
      const bounds = new google.maps.LatLngBounds();
      onlineDrivers.forEach(driver => {
        bounds.extend({ lat: driver.lat, lng: driver.lng });
      });
      map.fitBounds(bounds);
    }
  };

  const fetchDriverLocations = async () => {
    if (!companyId) return;

    try {
      const { data: affiliations, error: affError } = await supabase
        .from('driver_affiliations')
        .select('driver_id')
        .eq('company_id', companyId)
        .eq('status', 'approved');

      if (affError) throw affError;

      const driverIds = (affiliations || []).map(a => a.driver_id);

      if (driverIds.length === 0) {
        setDriverLocations([]);
        setIsLoading(false);
        return;
      }

      const { data: locations, error: locError } = await supabase
        .from('driver_locations')
        .select('*')
        .in('driver_id', driverIds);

      if (locError) throw locError;

      const locationsWithProfiles = await Promise.all(
        (locations || []).map(async (loc) => {
          const { data: profile } = await supabase
            .from('profiles')
            .select('name, email')
            .eq('user_id', loc.driver_id)
            .single();

          const { count } = await supabase
            .from('deliveries')
            .select('*', { count: 'exact', head: true })
            .eq('driver_id', loc.driver_id)
            .in('status', ['pending', 'in_progress']);

          return {
            ...loc,
            profile,
            deliveries_count: count || 0,
          };
        })
      );

      setDriverLocations(locationsWithProfiles);

      const onlineDriver = locationsWithProfiles.find(d => d.is_online);
      if (onlineDriver) {
        setMapCenter({ lat: onlineDriver.lat, lng: onlineDriver.lng });
      }
    } catch (error) {
      console.error('Error fetching driver locations:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchDriverDeliveries = async (driverId: string) => {
    try {
      const { data, error } = await supabase
        .from('deliveries')
        .select('*')
        .eq('driver_id', driverId)
        .in('status', ['pending', 'in_progress'])
        .order('order_index');

      if (error) throw error;

      setDriverDeliveries(data || []);

      if (data && data.length > 0 && isLoaded) {
        const driverLoc = driverLocations.find(d => d.driver_id === driverId);
        if (driverLoc) {
          calculateRoute(driverLoc, data);
        }
      }
    } catch (error) {
      console.error('Error fetching driver deliveries:', error);
    }
  };

  const calculateRoute = async (driver: DriverLocation, deliveries: any[]) => {
    if (!window.google) return;

    const directionsService = new google.maps.DirectionsService();
    
    const origin = { lat: driver.lat, lng: driver.lng };
    const destination = { lat: deliveries[deliveries.length - 1].lat, lng: deliveries[deliveries.length - 1].lng };
    const waypoints = deliveries.slice(0, -1).map(d => ({
      location: { lat: d.lat, lng: d.lng },
      stopover: true,
    }));

    try {
      const result = await directionsService.route({
        origin,
        destination,
        waypoints,
        optimizeWaypoints: false,
        travelMode: google.maps.TravelMode.DRIVING,
      });

      setDirections(result);
    } catch (error) {
      console.error('Error calculating route:', error);
    }
  };

  useEffect(() => {
    if (!companyId) return;

    const channel = supabase
      .channel('driver-locations')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'driver_locations',
        },
        (payload) => {
          fetchDriverLocations();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [companyId]);

  useEffect(() => {
    fetchDriverLocations();
    const interval = setInterval(fetchDriverLocations, 30000);
    return () => clearInterval(interval);
  }, [companyId]);

  useEffect(() => {
    if (selectedDriver) {
      fetchDriverDeliveries(selectedDriver);
    } else {
      setDriverDeliveries([]);
      setDirections(null);
    }
  }, [selectedDriver]);

  const formatLastUpdate = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'À l\'instant';
    if (diffMins < 60) return `Il y a ${diffMins} min`;
    return format(date, 'HH:mm', { locale: fr });
  };

  const onlineDrivers = driverLocations.filter(d => d.is_online);
  const offlineDrivers = driverLocations.filter(d => !d.is_online);

  return (
    <div className="space-y-4">
      {/* Modification : Hauteur augmentée de h-80 à h-[500px] pour une meilleure visibilité */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden h-[500px] shadow-sm">
        {!isLoaded ? (
          <div className="h-full flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : (
          <GoogleMap
            mapContainerStyle={{ width: '100%', height: '100%' }}
            center={mapCenter}
            zoom={12}
            onLoad={onMapLoad}
            options={{
              disableDefaultUI: false,
              zoomControl: true,
              styles: [
                { elementType: 'geometry', stylers: [{ color: '#f5f5f5' }] },
                { elementType: 'labels.text.stroke', stylers: [{ color: '#ffffff' }] },
              ],
            }}
          >
            {driverLocations.map((driver) => (
              <Marker
                key={driver.driver_id}
                position={{ lat: driver.lat, lng: driver.lng }}
                onClick={() => setSelectedDriver(driver.driver_id)}
                icon={{
                  path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
                  scale: 6,
                  fillColor: driver.is_online ? '#22c55e' : '#9ca3af',
                  fillOpacity: 1,
                  strokeColor: '#ffffff',
                  strokeWeight: 2,
                  rotation: driver.heading || 0,
                }}
              />
            ))}
            
            {directions && <DirectionsRenderer directions={directions} />}
          </GoogleMap>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold flex items-center gap-2">
            <Navigation className="w-5 h-5 text-primary" />
            Livreurs ({onlineDrivers.length} en ligne)
          </h4>
          <button
            onClick={fetchDriverLocations}
            disabled={isLoading}
            className="p-2 hover:bg-muted rounded-lg transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            Chargement...
          </div>
        ) : driverLocations.length === 0 ? (
          <div className="text-center py-8 bg-muted/50 rounded-xl">
            <Navigation className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">Aucun livreur affilié</p>
          </div>
        ) : (
          <div className="space-y-2">
            {onlineDrivers.map((driver) => (
              <motion.button
                key={driver.driver_id}
                onClick={() => setSelectedDriver(
                  selectedDriver === driver.driver_id ? null : driver.driver_id
                )}
                className={`w-full p-4 bg-card border rounded-xl text-left transition-colors ${
                  selectedDriver === driver.driver_id 
                    ? 'border-primary ring-2 ring-primary/20' 
                    : 'border-border hover:bg-muted/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
                        <span className="text-sm font-medium text-primary">
                          {driver.profile?.name?.charAt(0) || '?'}
                        </span>
                      </div>
                      <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-success rounded-full border-2 border-card" />
                    </div>
                    <div>
                      <p className="font-medium">{driver.profile?.name || 'Livreur'}</p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{formatLastUpdate(driver.updated_at)}</span>
                        {driver.speed && <span>• {Math.round(driver.speed)} km/h</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1 text-sm bg-primary/10 text-primary px-2 py-1 rounded-full">
                      <Package className="w-3 h-3" />
                      {driver.deliveries_count}
                    </span>
                  </div>
                </div>

                {selectedDriver === driver.driver_id && driverDeliveries.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="mt-4 pt-4 border-t border-border space-y-2"
                  >
                    {driverDeliveries.map((delivery, index) => (
                      <div
                        key={delivery.id}
                        className="flex items-start gap-2 p-2 bg-muted/50 rounded-lg"
                      >
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${
                          index === 0 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                        }`}>
                          <span className="text-xs">{index + 1}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{delivery.customer_name}</p>
                          <p className="text-xs text-muted-foreground truncate">{delivery.address}</p>
                        </div>
                      </div>
                    ))}
                  </motion.div>
                )}
              </motion.button>
            ))}

            {offlineDrivers.map((driver) => (
              <div
                key={driver.driver_id}
                className="p-4 bg-muted/30 border border-border rounded-xl opacity-60"
              >
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <div className="w-10 h-10 bg-muted rounded-full flex items-center justify-center">
                      <span className="text-sm font-medium text-muted-foreground">
                        {driver.profile?.name?.charAt(0) || '?'}
                      </span>
                    </div>
                  </div>
                  <div>
                    <p className="font-medium text-muted-foreground">{driver.profile?.name || 'Livreur'}</p>
                    <p className="text-xs text-muted-foreground">
                      Dernière position: {formatLastUpdate(driver.updated_at)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default RealTimeTracking;