import { useState, useEffect, useCallback, useRef } from 'react';

interface GeolocationState {
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  heading: number | null;
  speed: number | null;
  timestamp: number | null;
  error: string | null;
  isLoading: boolean;
  isWatching: boolean;
}

export const useGeolocation = (watchPosition: boolean = false) => {
  const [state, setState] = useState<GeolocationState>({
    latitude: null,
    longitude: null,
    accuracy: null,
    heading: null,
    speed: null,
    timestamp: null,
    error: null,
    isLoading: true,
    isWatching: false,
  });

  const watchIdRef = useRef<number | null>(null);

  const updatePosition = useCallback((position: GeolocationPosition) => {
    console.log('Position updated:', position.coords.latitude, position.coords.longitude);
    setState({
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy,
      heading: position.coords.heading,
      speed: position.coords.speed,
      timestamp: position.timestamp,
      error: null,
      isLoading: false,
      isWatching: watchPosition,
    });
  }, [watchPosition]);

  const handleError = useCallback((error: GeolocationPositionError) => {
    console.error('Geolocation error:', error.code, error.message);
    let errorMessage = 'Erreur de localisation';
    
    switch (error.code) {
      case error.PERMISSION_DENIED:
        errorMessage = 'Permission de localisation refusée. Veuillez l\'activer dans les paramètres de votre navigateur.';
        break;
      case error.POSITION_UNAVAILABLE:
        errorMessage = 'Position non disponible';
        break;
      case error.TIMEOUT:
        errorMessage = 'Délai d\'attente dépassé';
        break;
    }
    
    setState(prev => ({
      ...prev,
      error: errorMessage,
      isLoading: false,
    }));
  }, []);

  const getCurrentPosition = useCallback(() => {
    setState(prev => ({ ...prev, isLoading: true }));
    
    if (!navigator.geolocation) {
      setState(prev => ({
        ...prev,
        error: 'La géolocalisation n\'est pas supportée par votre navigateur',
        isLoading: false,
      }));
      return;
    }

    console.log('Requesting current position...');
    navigator.geolocation.getCurrentPosition(
      updatePosition,
      handleError,
      { 
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0
      }
    );
  }, [updatePosition, handleError]);

  const startWatching = useCallback(() => {
    if (watchIdRef.current !== null) return;
    
    if (!navigator.geolocation) {
      setState(prev => ({
        ...prev,
        error: 'La géolocalisation n\'est pas supportée par votre navigateur',
        isLoading: false,
      }));
      return;
    }

    console.log('Starting position watch...');
    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        updatePosition(position);
        setState(prev => ({ ...prev, isWatching: true }));
      },
      handleError,
      { 
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 5000
      }
    );
  }, [updatePosition, handleError]);

  const stopWatching = useCallback(() => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
      setState(prev => ({ ...prev, isWatching: false }));
    }
  }, []);

  const centerOnLocation = useCallback(() => {
    getCurrentPosition();
  }, [getCurrentPosition]);

  useEffect(() => {
    getCurrentPosition();

    if (watchPosition) {
      startWatching();
    }

    return () => {
      if (watchIdRef && watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  return {
    ...state,
    getCurrentPosition,
    startWatching,
    stopWatching,
    centerOnLocation,
  };
};
