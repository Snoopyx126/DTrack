import React, { createContext, useContext, useState, ReactNode } from 'react';

type Libraries = ("places" | "geometry" | "drawing" | "visualization")[];

interface GoogleMapsContextType {
  apiKey: string;
  setApiKey: (key: string) => void;
  isLoaded: boolean;
  setIsLoaded: (loaded: boolean) => void;
  libraries: Libraries;
}

const GoogleMapsContext = createContext<GoogleMapsContextType | undefined>(undefined);

export const useGoogleMaps = () => {
  const context = useContext(GoogleMapsContext);
  if (!context) {
    throw new Error('useGoogleMaps must be used within a GoogleMapsProvider');
  }
  return context;
};

interface GoogleMapsProviderProps {
  children: ReactNode;
}

// Clé API Google Maps configurée
const GOOGLE_MAPS_API_KEY = 'AIzaSyAcVXAMDhYIpvll0n_0FMkbBFH5hs-LDSQ';
const LIBRARIES: Libraries = ['places', 'geometry'];

export const GoogleMapsProvider: React.FC<GoogleMapsProviderProps> = ({ children }) => {
  const [apiKey, setApiKeyState] = useState(GOOGLE_MAPS_API_KEY);
  const [isLoaded, setIsLoaded] = useState(false);

  const setApiKey = (key: string) => {
    setApiKeyState(key);
    localStorage.setItem('google_maps_api_key', key);
  };

  return (
    <GoogleMapsContext.Provider
      value={{
        apiKey,
        setApiKey,
        isLoaded,
        setIsLoaded,
        libraries: LIBRARIES,
      }}
    >
      {children}
    </GoogleMapsContext.Provider>
  );
};
