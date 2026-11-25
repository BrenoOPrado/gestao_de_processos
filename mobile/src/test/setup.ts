/**
 * Ambiente dos testes do app: módulos nativos (React Native e Expo) são
 * simulados. Os testes cobrem a lógica (serviços, stores, idioma, configuração),
 * não a renderização de telas.
 */
import { vi } from 'vitest';

const memory = new Map<string, string>();

// Constante global do React Native usada em modo de desenvolvimento.
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

// URL da API para os testes (o build exige EXPO_PUBLIC_API_URL).
process.env.EXPO_PUBLIC_API_URL ??= 'http://api.teste.local/api';

vi.mock('react-native', () => ({
  Platform: { OS: 'android', select: (options: Record<string, unknown>) => options.android ?? options.default },
  Alert: { alert: vi.fn() },
  AppState: { currentState: 'active', addEventListener: vi.fn(() => ({ remove: vi.fn() })) },
  StyleSheet: { create: <T,>(styles: T) => styles, flatten: (style: unknown) => style, hairlineWidth: 1 },
  Dimensions: { get: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }) },
  PixelRatio: { get: () => 2, getFontScale: () => 1 },
  Share: { share: vi.fn(async () => ({ action: 'sharedAction' })) },
  Linking: { openURL: vi.fn(async () => undefined), canOpenURL: vi.fn(async () => true) },
  NativeModules: {},
  Pressable: 'Pressable',
  View: 'View',
  Text: 'Text',
  ScrollView: 'ScrollView',
}));

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async (key: string) => memory.get(key) ?? null),
  setItemAsync: vi.fn(async (key: string, value: string) => {
    memory.set(key, value);
  }),
  deleteItemAsync: vi.fn(async (key: string) => {
    memory.delete(key);
  }),
}));

vi.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    default: {
      getItem: vi.fn(async (key: string) => store.get(key) ?? null),
      setItem: vi.fn(async (key: string, value: string) => {
        store.set(key, value);
      }),
      removeItem: vi.fn(async (key: string) => {
        store.delete(key);
      }),
    },
  };
});

vi.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'pt', languageTag: 'pt-BR', regionCode: 'BR' }],
}));

vi.mock('expo-network', () => ({
  getNetworkStateAsync: vi.fn(async () => ({ isConnected: true, isInternetReachable: true })),
}));

vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: {} }, manifest: {} },
}));

vi.mock('expo-clipboard', () => ({
  setStringAsync: vi.fn(async () => true),
}));

vi.mock('expo-print', () => ({
  printToFileAsync: vi.fn(async () => ({ uri: 'file:///tmp/perfil.pdf' })),
  printAsync: vi.fn(async () => undefined),
}));

vi.mock('expo-sharing', () => ({
  isAvailableAsync: vi.fn(async () => true),
  shareAsync: vi.fn(async () => undefined),
}));

vi.mock('expo-router', () => ({
  router: { push: vi.fn(), replace: vi.fn(), back: vi.fn(), canGoBack: vi.fn(() => false) },
  Redirect: 'Redirect',
  Stack: 'Stack',
  Tabs: 'Tabs',
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

vi.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView',
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

vi.mock('react-native-paper', () => {
  const theme = { colors: {}, roundness: 8, fonts: {} };
  return {
    Button: 'Button',
    Card: 'Card',
    Modal: 'Modal',
    Portal: 'Portal',
    MD3LightTheme: theme,
    MD3DarkTheme: theme,
    configureFonts: () => ({}),
  };
});
