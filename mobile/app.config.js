const isProduction =
  process.env.EAS_BUILD_PROFILE === 'production' || process.env.APP_ENV === 'production';

const apiUrl = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/$/, '');

if (isProduction && !apiUrl.startsWith('https://')) {
  throw new Error(
    'Build de produção exige EXPO_PUBLIC_API_URL com HTTPS (ex.: https://api.seudominio.com/api). Defina o secret no EAS: eas secret:create --name EXPO_PUBLIC_API_URL --value https://...',
  );
}

const privacyPolicyUrl =
  (process.env.EXPO_PUBLIC_PRIVACY_URL ?? '').trim() ||
  (apiUrl ? `${apiUrl.replace(/\/api$/, '')}/privacy` : undefined);

/** @type {import('expo/config').ExpoConfig} */
const config = {
  name: 'Ascendra',
  slug: 'ascendra',
  owner: 'brenooprado',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'ascendra',
  userInterfaceStyle: 'automatic',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.ascendra.app',
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: 'com.ascendra.app',
    versionCode: 1,
    adaptiveIcon: {
      foregroundImage: './assets/images/icon.png',
      backgroundColor: '#171A21',
    },
    softwareKeyboardLayoutMode: 'resize',
    permissions: ['INTERNET', 'VIBRATE'],
    blockedPermissions: ['android.permission.POST_NOTIFICATIONS'],
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: false,
        data: [{ scheme: 'ascendra', pathPrefix: '/register' }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
  web: {
    bundler: 'metro',
    favicon: './assets/images/icon.png',
  },
  plugins: [
    'expo-router',
    'expo-font',
    'expo-secure-store',
    [
      'expo-splash-screen',
      {
        image: './assets/images/icon.png',
        resizeMode: 'contain',
        backgroundColor: '#171A21',
      },
    ],
    'expo-sharing',
    '@react-native-community/datetimepicker',
    [
      'expo-localization',
      {
        supportedLocales: {
          ios: ['pt', 'en'],
          android: ['pt-BR', 'en'],
        },
        supportsRTL: false,
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          usesCleartextTraffic: !isProduction,
        },
      },
    ],
  ],
  extra: {
    apiUrl: apiUrl || undefined,
    privacyPolicyUrl,
    eas: {
      projectId: process.env.EAS_PROJECT_ID || 'e01c8e69-b461-4ebb-a08a-89ed516d6cf6',
    },
  },
  experiments: {
    typedRoutes: true,
  },
};

module.exports = { expo: config };
