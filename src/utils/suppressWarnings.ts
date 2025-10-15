// Suppress React Native Web warnings
import { Platform } from 'react-native';

if (Platform.OS === 'web') {
  // Suppress the pointerEvents warning
  const originalWarn = console.warn;
  console.warn = (...args) => {
    if (
      args[0] &&
      typeof args[0] === 'string' &&
      args[0].includes('props.pointerEvents is deprecated')
    ) {
      return;
    }
    originalWarn.apply(console, args);
  };
}

export {};