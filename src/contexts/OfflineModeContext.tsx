import React, { createContext, useState, useContext, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Dynamically import NetInfo only on native platforms
let NetInfo: any = null;
if (Platform.OS !== 'web') {
  NetInfo = require('@react-native-community/netinfo').default;
}

interface OfflineModeContextType {
  isOfflineMode: boolean;
  isConnected: boolean;
  setOfflineMode: (mode: boolean) => Promise<void>;
  toggleOfflineMode: () => Promise<void>;
}

const OfflineModeContext = createContext<OfflineModeContextType | undefined>(undefined);

export const useOfflineMode = () => {
  const context = useContext(OfflineModeContext);
  if (!context) {
    throw new Error('useOfflineMode must be used within OfflineModeProvider');
  }
  return context;
};

interface OfflineModeProviderProps {
  children: ReactNode;
}

export const OfflineModeProvider: React.FC<OfflineModeProviderProps> = ({ children }) => {
  const [isOfflineMode, setIsOfflineMode] = useState(false);
  const [isConnected, setIsConnected] = useState(true);

  useEffect(() => {
    // Load saved offline mode preference
    loadOfflineMode();

    // Subscribe to network state changes (only on native)
    if (Platform.OS !== 'web' && NetInfo) {
      const unsubscribe = NetInfo.addEventListener((state: any) => {
        setIsConnected(state.isConnected ?? false);
        console.log('Network connection status:', state.isConnected);
      });

      return () => {
        unsubscribe();
      };
    } else {
      // On web, assume always connected
      setIsConnected(navigator.onLine);
      
      const handleOnline = () => setIsConnected(true);
      const handleOffline = () => setIsConnected(false);
      
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      
      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }
  }, []);

  const loadOfflineMode = async () => {
    try {
      const savedMode = await AsyncStorage.getItem('offlineMode');
      if (savedMode !== null) {
        setIsOfflineMode(savedMode === 'true');
      }
    } catch (error) {
      console.error('Error loading offline mode:', error);
    }
  };

  const setOfflineMode = async (mode: boolean) => {
    try {
      await AsyncStorage.setItem('offlineMode', mode.toString());
      setIsOfflineMode(mode);
      console.log('Offline mode set to:', mode);
    } catch (error) {
      console.error('Error setting offline mode:', error);
    }
  };

  const toggleOfflineMode = async () => {
    await setOfflineMode(!isOfflineMode);
  };

  const value: OfflineModeContextType = {
    isOfflineMode,
    isConnected,
    setOfflineMode,
    toggleOfflineMode,
  };

  return (
    <OfflineModeContext.Provider value={value}>
      {children}
    </OfflineModeContext.Provider>
  );
};

export default OfflineModeContext;
