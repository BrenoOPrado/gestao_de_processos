import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { useNetworkState } from 'expo-network';
import { setApiOffline } from '@/services/api';

interface OfflineContextValue {
  offline: boolean;
}

const OfflineContext = createContext<OfflineContextValue>({ offline: false });

export function OfflineProvider({ children }: { children: React.ReactNode }) {
  const network = useNetworkState();
  const offline =
    network.isConnected === false || network.isInternetReachable === false;

  useEffect(() => {
    setApiOffline(offline);
    return () => setApiOffline(false);
  }, [offline]);

  const value = useMemo(() => ({ offline }), [offline]);
  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
}

export function useOffline(): OfflineContextValue {
  return useContext(OfflineContext);
}
