import { AppFontSizePreference } from '../types';

export const APP_FONT_SIZE_PREFERENCES: AppFontSizePreference[] = ['normal', 'medium', 'large'];

export const APP_FONT_SIZE_PREFERENCE_LABELS: Record<AppFontSizePreference, string> = {
  normal: 'Normal',
  medium: 'Médio',
  large: 'Grande',
};

export const DEFAULT_FONT_SIZE_PREFERENCE: AppFontSizePreference = 'normal';

/** Normal = tamanho atual. Médio e grande aumentam a leitura sem estourar o layout. */
export const APP_FONT_SIZE_SCALE: Record<AppFontSizePreference, number> = {
  normal: 1,
  medium: 1.18,
  large: 1.34,
};

export function normalizeFontSizePreference(raw?: string | null): AppFontSizePreference {
  return APP_FONT_SIZE_PREFERENCES.includes(raw as AppFontSizePreference)
    ? (raw as AppFontSizePreference)
    : DEFAULT_FONT_SIZE_PREFERENCE;
}

export function fontSizeScale(preference?: string | null): number {
  return APP_FONT_SIZE_SCALE[normalizeFontSizePreference(preference)];
}
