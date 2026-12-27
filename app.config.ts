import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Teresia',
  slug: 'teresia',
  scheme: 'teresia',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  newArchEnabled: true,
  ios: {
    supportsTablet: true,
    infoPlist: {
      NSLocationWhenInUseUsageDescription:
        'Teresia usa la posizione per trovare i supermercati vicini e confrontare i prezzi dei prodotti.',
    },
  },
  android: {
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'],
    config: {
      googleMaps: {
        apiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY ?? '',
      },
    },
  },
  plugins: [
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Teresia usa la posizione per trovare i supermercati vicini e confrontare i prezzi dei prodotti.',
      },
    ],
    [
      'react-native-maps',
      {
        googleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY ?? '',
      },
    ],
  ],
  extra: {
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? '',
  },
};

export default config;
