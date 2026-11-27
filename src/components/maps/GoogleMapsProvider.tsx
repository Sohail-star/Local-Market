import React, { createContext, useContext, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';

interface GoogleMapsContextValue {
  apiKey: string;
  mapId: string;
  hasApiKey: boolean;
  mapsAvailable: boolean;
  quotaExceeded: boolean;
}

const GoogleMapsContext = createContext<GoogleMapsContextValue>({
  apiKey: '',
  mapId: 'DEMO_MAP_ID',
  hasApiKey: false,
  mapsAvailable: false,
  quotaExceeded: false,
});

export function useGoogleMapsConfig(): GoogleMapsContextValue {
  return useContext(GoogleMapsContext);
}

const RAW_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const RAW_MAP_ID = (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID').trim() || 'DEMO_MAP_ID';

export const GoogleMapsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [sdkLoaded, setSdkLoaded] = useState(false);

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const hasApiKey =
    RAW_API_KEY.length > 10 &&
    !RAW_API_KEY.includes('MY_') &&
    !RAW_API_KEY.includes('CHANGE_ME');

  const value: GoogleMapsContextValue = {
    apiKey: RAW_API_KEY,
    mapId: RAW_MAP_ID,
    hasApiKey,
    mapsAvailable: hasApiKey && !quotaExceeded && sdkLoaded,
    quotaExceeded,
  };

  if (!hasApiKey) {
    return <GoogleMapsContext.Provider value={value}>{children}</GoogleMapsContext.Provider>;
  }

  return (
    <GoogleMapsContext.Provider value={value}>
      <APIProvider
        apiKey={RAW_API_KEY}
        language="en"
        region="PK"
        libraries={['places', 'marker']}
        onLoad={() => setSdkLoaded(true)}
        onError={() => setQuotaExceeded(true)}
      >
        {children}
      </APIProvider>
    </GoogleMapsContext.Provider>
  );
};
