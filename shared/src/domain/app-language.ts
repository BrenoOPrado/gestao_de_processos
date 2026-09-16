import { AppLanguageCode, AppLanguagePreference } from '../types';

export const APP_LANGUAGE_PREFERENCES: AppLanguagePreference[] = ['system', 'pt', 'en'];

export const APP_LANGUAGE_CODES: AppLanguageCode[] = ['pt', 'en'];

export const DEFAULT_LANGUAGE_PREFERENCE: AppLanguagePreference = 'system';

export const FALLBACK_LANGUAGE: AppLanguageCode = 'pt';

export function normalizeLanguagePreference(raw?: string | null): AppLanguagePreference {
  return APP_LANGUAGE_PREFERENCES.includes(raw as AppLanguagePreference)
    ? (raw as AppLanguagePreference)
    : DEFAULT_LANGUAGE_PREFERENCE;
}

function normalizeTag(raw?: string | null): string {
  return (raw ?? '').trim().toLowerCase().replace('_', '-');
}

/** Mapeia locale do SO (`pt-BR`, `en-US`, `por`) para um idioma suportado. */
export function languageCodeFromDevice(
  languageCode?: string | null,
  languageTag?: string | null,
): AppLanguageCode {
  const candidates = [normalizeTag(languageCode), normalizeTag(languageTag)].filter(Boolean);
  for (const value of candidates) {
    if (value === 'en' || value.startsWith('en-')) return 'en';
    if (value === 'pt' || value === 'por' || value.startsWith('pt-')) return 'pt';
  }
  return FALLBACK_LANGUAGE;
}

export function resolveLanguageCode(
  preference?: string | null,
  languageCode?: string | null,
  languageTag?: string | null,
): AppLanguageCode {
  const normalized = normalizeLanguagePreference(preference);
  if (normalized === 'pt' || normalized === 'en') return normalized;
  return languageCodeFromDevice(languageCode, languageTag);
}
