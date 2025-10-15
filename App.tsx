import React, { useEffect } from 'react';
import { StatusBar } from 'react-native';
import AppNavigator from './src/navigation/AppNavigator';
import './src/utils/suppressWarnings';
import { OfflineModeProvider } from './src/contexts/OfflineModeContext';
import { initDatabase } from './src/services/database';

export default function App() {
  useEffect(() => {
    // Initialize database on app start
    const initDB = async () => {
      try {
        await initDatabase();
        console.log('Database initialized successfully');
      } catch (error) {
        console.error('Failed to initialize database:', error);
      }
    };

    initDB();
  }, []);

  return (
    <OfflineModeProvider>
      <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
      <AppNavigator />
    </OfflineModeProvider>
  );
}