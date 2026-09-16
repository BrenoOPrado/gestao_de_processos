import { Organization, User, AppThemePreference, OrganizationBrandColors } from '../types';
import { canEditOrganizationEffortUnit } from './effort-unit';

export const APP_THEME_PREFERENCES: AppThemePreference[] = ['light', 'dark', 'organization'];

export const APP_THEME_PREFERENCE_LABELS: Record<AppThemePreference, string> = {
  light: 'Claro',
  dark: 'Escuro',
  organization: 'Organização',
};

export const DEFAULT_THEME_PREFERENCE: AppThemePreference = 'light';

const HEX_COLOR = /^#([0-9A-F]{6})$/;

export function normalizeHexColor(raw: string): string {
  const trimmed = raw.trim().replace(/^#/, '').toUpperCase();
  return `#${trimmed}`;
}

export function isHexColor(raw: string): boolean {
  try {
    return HEX_COLOR.test(normalizeHexColor(raw));
  } catch {
    return false;
  }
}

export function validateHexColor(raw: string, label: string): string {
  const hex = normalizeHexColor(raw);
  if (!HEX_COLOR.test(hex)) {
    throw new Error(`Informe a cor ${label} em hexadecimal, por exemplo #3F51B5.`);
  }
  return hex;
}

export function validateBrandColors(input: {
  primary?: string;
  secondary?: string;
  accent?: string;
}): OrganizationBrandColors {
  const primary = validateHexColor(input.primary ?? '', 'principal');
  const secondary = validateHexColor(input.secondary ?? '', 'secundária');
  const accent = validateHexColor(input.accent ?? '', 'de destaque');
  return { primary, secondary, accent };
}

export function hasOrganizationBrandColors(
  organization?: Pick<Organization, 'brandColors'> | null,
): boolean {
  const colors = organization?.brandColors;
  if (!colors) return false;
  return isHexColor(colors.primary) && isHexColor(colors.secondary) && isHexColor(colors.accent);
}

export function normalizeThemePreference(raw?: string | null): AppThemePreference {
  return APP_THEME_PREFERENCES.includes(raw as AppThemePreference)
    ? (raw as AppThemePreference)
    : DEFAULT_THEME_PREFERENCE;
}

export function canEditOrganizationTheme(
  user: Pick<User, 'id' | 'role'>,
  organization: Pick<Organization, 'createdBy'>,
): boolean {
  return canEditOrganizationEffortUnit(user, organization);
}
