import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useJsApiLoader, GoogleMap, Marker, DirectionsRenderer } from '@react-google-maps/api';
import { useGoogleMaps } from '@/contexts/GoogleMapsContext';
import { MapPin, Loader2 } from 'lucide-react';
import { Driver } from '@/contexts/DeliveryContext';
// Local interface for map deliveries - doesn't need all fields from DeliveryContext
interface MapDelivery {
  id: string;
  address: string;
  lat: number;
  lng: number;
  customerName: string;
  customerPhone?: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  order: number;
  estimatedTime?: number;
  estimatedDistance?: number;
}

interface DeliveryMapProps {
  deliveries: MapDelivery[];
  activeDeliveryId?: string | null;
  showAllMarkers?: boolean;
  driverPosition?: { lat: number; lng: number } | null;
  drivers?: Driver[];
}

const mapContainerStyle = {
  width: '100%',
  height: '100%',
};

const defaultCenter = { lat: 48.8566, lng: 2.3522 }; // Paris



const DeliveryMap: React.FC<DeliveryMapProps> = ({ 
  deliveries, 
  activeDeliveryId,
  showAllMarkers = false,
  driverPosition
}) => {
  const { apiKey, setIsLoaded, libraries } = useGoogleMaps();
  const mapRef = useRef<google.maps.Map | null>(null);
  const [directions, setDirections] = useState<google.maps.DirectionsResult | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);

  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: apiKey,
    libraries,
  });

  const center = driverPosition || defaultCenter;

  const mapOptions: google.maps.MapOptions = {
    disableDefaultUI: true,
    zoomControl: true,
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: false,
    styles: [
      {
        featureType: 'poi',
        elementType: 'labels',
        stylers: [{ visibility: 'off' }],
      },
    ],
  };

  // Calculate route when deliveries change
  useEffect(() => {
    if (!isLoaded || !mapRef.current || deliveries.length === 0) return;

    const calculateRoute = async () => {
      if (!window.google) return;
      
      setIsCalculating(true);
      
      const directionsService = new google.maps.DirectionsService();
      
      const pendingDeliveries = deliveries.filter(d => d.status === 'pending');
      if (pendingDeliveries.length === 0) {
        setDirections(null);
        setIsCalculating(false);
        return;
      }

      const origin = driverPosition || defaultCenter;
      const destination = pendingDeliveries[pendingDeliveries.length - 1];
      
      const waypoints = pendingDeliveries.slice(0, -1).map(d => ({
        location: { lat: d.lat, lng: d.lng },
        stopover: true,
      }));

      try {
        const result = await directionsService.route({
          origin,
          destination: { lat: destination.lat, lng: destination.lng },
          waypoints,
          optimizeWaypoints: true,
          travelMode: google.maps.TravelMode.DRIVING,
        });

        setDirections(result);
      } catch (error) {
        console.error('Error calculating route:', error);
      } finally {
        setIsCalculating(false);
      }
    };

    calculateRoute();
  }, [isLoaded, deliveries, driverPosition]);

  const handleLoad = useCallback((map: google.maps.Map) => {
    mapRef.current = map;
    setIsLoaded(true);
  }, [setIsLoaded]);

  if (!apiKey) {
    return (
      <div className="w-full h-full bg-muted flex flex-col items-center justify-center p-6">
        <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mb-4">
          <MapPin className="w-8 h-8 text-primary" />
        </div>
        <h3 className="font-semibold text-foreground mb-2 text-center">Configurez Google Maps</h3>
        <p className="text-sm text-muted-foreground text-center max-w-sm">
          Ajoutez votre clé API dans les paramètres
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="w-full h-full bg-muted flex flex-col items-center justify-center p-6">
        <div className="w-16 h-16 bg-destructive/10 rounded-2xl flex items-center justify-center mb-4">
          <MapPin className="w-8 h-8 text-destructive" />
        </div>
        <h3 className="font-semibold text-foreground mb-2 text-center">Erreur de chargement</h3>
        <p className="text-sm text-muted-foreground text-center max-w-sm">
          Impossible de charger Google Maps. Vérifiez votre clé API.
        </p>
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="w-full h-full bg-muted flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="w-full h-full relative">
      <GoogleMap
        mapContainerStyle={mapContainerStyle}
        center={center}
        zoom={13}
        options={mapOptions}
        onLoad={handleLoad}
      >
        {/* Driver position marker */}
        {driverPosition && (
          <Marker
            position={driverPosition}
            icon={{
              path: google.maps.SymbolPath.CIRCLE,
              scale: 12,
              fillColor: '#2563eb',
              fillOpacity: 1,
              strokeColor: '#ffffff',
              strokeWeight: 3,
            }}
            zIndex={100}
          />
        )}

        {/* Delivery markers */}
        {deliveries.map((delivery, index) => (
          <Marker
            key={delivery.id}
            position={{ lat: delivery.lat, lng: delivery.lng }}
            label={{
              text: String(index + 1),
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 'bold',
            }}
            icon={{
              path: google.maps.SymbolPath.CIRCLE,
              scale: 16,
              fillColor: delivery.status === 'completed' 
                ? '#16a34a' 
                : activeDeliveryId === delivery.id || index === 0
                ? '#2563eb'
                : '#f59e0b',
              fillOpacity: 1,
              strokeColor: '#ffffff',
              strokeWeight: 2,
            }}
          />
        ))}

        {/* Route */}
        {directions && (
          <DirectionsRenderer
            directions={directions}
            options={{
              suppressMarkers: true,
              polylineOptions: {
                strokeColor: '#2563eb',
                strokeWeight: 4,
                strokeOpacity: 0.8,
              },
            }}
          />
        )}
      </GoogleMap>

      {/* Loading overlay */}
      {isCalculating && (
        <div className="absolute top-4 left-4 bg-card shadow-lg rounded-xl px-4 py-2 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          <span className="text-sm text-foreground">Calcul du trajet...</span>
        </div>
      )}

      {/* Legend */}
      <div className="absolute bottom-4 left-4 map-overlay rounded-xl p-3">
        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 bg-primary rounded-full" />
            <span className="text-muted-foreground">Livreur</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 bg-warning rounded-full" />
            <span className="text-muted-foreground">En attente</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 bg-success rounded-full" />
            <span className="text-muted-foreground">Terminé</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DeliveryMap;
