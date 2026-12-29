import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Teresia',
  slug: 'teresia',
  scheme: 'teresia',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  ios: {
    bundleIdentifier: 'it.teresia.app',
    supportsTablet: true,
    infoPlist: {
      NSLocationWhenInUseUsageDescription:
        'Teresia usa la posizione per trovare i supermercati vicini e confrontare i prezzi dei prodotti.',
    },
  },
  android: {
    package: 'it.teresia.app',
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'],
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#061943',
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
    '@maplibre/maplibre-react-native',
  ],
  extra: {
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? '',
  },
};

export default config;
