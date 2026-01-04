import { useState, useEffect } from 'react';
import { Geolocation } from '@capacitor/geolocation';
import { toast } from 'sonner';

interface Position {
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  speed: number | null;
  heading: number | null;
}

export const useGeolocation = (enableHighAccuracy = true) => {
  const [position, setPosition] = useState<Position>({
    latitude: null,
    longitude: null,
    accuracy: null,
    speed: null,
    heading: null,
  });
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isWatching, setIsWatching] = useState(false);

  // Fonction pour demander la permission et obtenir la position
  const getLocation = async () => {
    try {
      setIsLoading(true);
      
      // 1. Vérifier/Demander les permissions
      const permissionStatus = await Geolocation.checkPermissions();
      
      if (permissionStatus.location !== 'granted') {
        const request = await Geolocation.requestPermissions();
        if (request.location !== 'granted') {
          throw new Error('Permission de localisation refusée');
        }
      }

      // 2. Obtenir la position actuelle
      const coordinates = await Geolocation.getCurrentPosition({
        enableHighAccuracy,
        timeout: 10000,
      });

      setPosition({
        latitude: coordinates.coords.latitude,
        longitude: coordinates.coords.longitude,
        accuracy: coordinates.coords.accuracy,
        speed: coordinates.coords.speed,
        heading: coordinates.coords.heading,
      });
      setError(null);
    } catch (err: any) {
      console.error('Erreur GPS:', err);
      setError(err.message || 'Impossible de récupérer la position');
      // Fallback : Essayer l'API Web standard si Capacitor échoue
      if (navigator.geolocation) {
         navigator.geolocation.getCurrentPosition(
            (pos) => {
               setPosition({
                  latitude: pos.coords.latitude,
                  longitude: pos.coords.longitude,
                  accuracy: pos.coords.accuracy,
                  speed: pos.coords.speed,
                  heading: pos.coords.heading
               });
            },
            () => toast.error("Veuillez activer le GPS dans les réglages de votre téléphone.")
         );
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Surveillance en temps réel (Watch)
  useEffect(() => {
    let watchId: string | null = null;

    const startWatch = async () => {
      try {
        // S'assurer qu'on a la permission avant de lancer le watch
        const perm = await Geolocation.checkPermissions();
        if (perm.location !== 'granted') return;

        watchId = await Geolocation.watchPosition(
          { enableHighAccuracy, timeout: 5000 },
          (coords, err) => {
            if (err) {
              console.error('Watch error:', err);
              return;
            }
            if (coords) {
              setPosition({
                latitude: coords.coords.latitude,
                longitude: coords.coords.longitude,
                accuracy: coords.coords.accuracy,
                speed: coords.coords.speed,
                heading: coords.coords.heading,
              });
              setIsWatching(true);
            }
          }
        );
      } catch (err) {
        console.error('Watch setup error:', err);
      }
    };

    getLocation().then(() => startWatch());

    return () => {
      if (watchId) Geolocation.clearWatch({ id: watchId });
    };
  }, [enableHighAccuracy]);

  const centerOnLocation = () => {
    getLocation();
  };

  return { ...position, isLoading, error, isWatching, centerOnLocation };
};