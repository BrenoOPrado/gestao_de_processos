import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AppLanguagePreference,
  DEFAULT_LANGUAGE_PREFERENCE,
  normalizeLanguagePreference,
} from '@/types';

const STORAGE_KEY = 'ascendra.languagePreference';

let memoryPreference: AppLanguagePreference = DEFAULT_LANGUAGE_PREFERENCE;
let hydrated = false;

export function getCachedLanguagePreference(): AppLanguagePreference {
  return memoryPreference;
}

export function isLanguagePreferenceHydrated(): boolean {
  return hydrated;
}

export async function loadLanguagePreference(): Promise<AppLanguagePreference> {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    memoryPreference = normalizeLanguagePreference(stored);
  } catch {
    memoryPreference = DEFAULT_LANGUAGE_PREFERENCE;
  }
  hydrated = true;
  return memoryPreference;
}

export async function persistLanguagePreference(
  preference: AppLanguagePreference,
): Promise<AppLanguagePreference> {
  const safe = normalizeLanguagePreference(preference);
  memoryPreference = safe;
  hydrated = true;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, safe);
  } catch {
    // sem armazenamento o idioma ainda vale nesta sessão
  }
  return safe;
}
