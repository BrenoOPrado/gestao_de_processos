/**
 * Design tokens e paletas do Ascendra.
 * Os nomes (indigo, white, nearBlack...) seguem o uso no app, não a cor literal.
 */
import { MD3LightTheme, MD3DarkTheme } from 'react-native-paper';
import type { OrganizationBrandColors } from '@/types';
import { hasOrganizationBrandColors, normalizeThemePreference, type AppThemePreference, type Organization } from '@/types';
import { radius } from './tokens';

export { spacing, radius, fonts } from './tokens';

export type ColorPalette = {
  indigo: string;
  purple: string;
  gold: string;
  green: string;
  nearBlack: string;
  darkGray: string;
  muted: string;
  disabled: string;
  /** @deprecated use `border` — mantido para estilos existentes. */
  midGray: string;
  /** @deprecated use `canvas` — mantido para estilos de tela. */
  lightGray: string;
  white: string;
  canvas: string;
  surface: string;
  surfaceRaised: string;
  surfaceOverlay: string;
  surfaceInput: string;
  surfaceHover: string;
  border: string;
  borderStrong: string;
  track: string;
  scrim: string;
  red: string;
  gradientStart: string;
  gradientEnd: string;
  onIndigo: string;
  onGreen: string;
  onRed: string;
};

type PaletteCore = Omit<ColorPalette, 'onIndigo' | 'onGreen' | 'onRed' | 'lightGray' | 'midGray'>;

function withOnColors(core: PaletteCore): ColorPalette {
  return {
    ...core,
    lightGray: core.canvas,
    midGray: core.border,
    onIndigo: contrastText(core.indigo),
    onGreen: contrastText(core.green),
    onRed: contrastText(core.red),
  };
}

export const lightPalette: ColorPalette = withOnColors({
  indigo: '#3F51B5',
  purple: '#5B4BC7',
  gold: '#C9992A',
  green: '#1A9E64',
  nearBlack: '#1A1D26',
  darkGray: '#4A5163',
  muted: '#6D7484',
  disabled: '#9AA1B2',
  white: '#FFFFFF',
  canvas: '#F4F5F8',
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  surfaceOverlay: '#FFFFFF',
  surfaceInput: '#F4F5F8',
  surfaceHover: '#ECEEF4',
  border: '#E2E5EE',
  borderStrong: '#C5CAD6',
  track: '#E4E7EE',
  scrim: 'rgba(24, 28, 38, 0.4)',
  red: '#C62828',
  gradientStart: '#2C3E8C',
  gradientEnd: '#3F0E90',
});

export const darkPalette: ColorPalette = withOnColors({
  indigo: '#8B97D4',
  purple: '#A898D0',
  gold: '#C9AE6A',
  green: '#6FBF9C',
  nearBlack: '#E6E8EE',
  darkGray: '#A8B0C0',
  muted: '#8A92A3',
  disabled: '#5E6676',
  white: '#FFFFFF',
  canvas: '#14161C',
  surface: '#1C1F28',
  surfaceRaised: '#232733',
  surfaceOverlay: '#2A2E3A',
  surfaceInput: '#181B23',
  surfaceHover: '#2E3340',
  border: '#2C313D',
  borderStrong: '#3A4150',
  track: '#2A2F3A',
  scrim: 'rgba(8, 10, 14, 0.62)',
  red: '#D17A7A',
  gradientStart: '#4E5BA8',
  gradientEnd: '#6B5BA8',
});

/** Compatível com imports existentes — tema claro. */
export const colors = lightPalette;

export function getCategoryColors(palette: ColorPalette): Record<string, string> {
  return {
    active: palette.indigo,
    reactive: palette.purple,
    preventive: palette.green,
    Ativa: palette.indigo,
    Reativa: palette.purple,
    Preventiva: palette.green,
  };
}

export const categoryColors = getCategoryColors(lightPalette);

export function getAvatarColors(palette: ColorPalette): string[] {
  return [palette.indigo, palette.purple, palette.green, mix(palette.indigo, palette.green, 0.5), palette.purple];
}

export const avatarColors = getAvatarColors(lightPalette);

export function getCapacityColor(percentage: number, palette: ColorPalette = lightPalette): string {
  if (percentage >= 95) return palette.red;
  if (percentage >= 75) return palette.gold;
  return palette.green;
}

export function hexToRgba(hex: string, opacity: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

/** Alpha hexadecimal (ex.: 18) vira lavagem visível também no tema escuro. */
export function washColor(hex: string, alphaHex: string, dark: boolean): string {
  const light = parseInt(alphaHex, 16) / 255;
  const amount = dark
    ? Math.min(0.28, light < 0.16 ? light * 2.1 + 0.08 : light * 1.15 + 0.05)
    : light;
  return hexToRgba(hex, amount);
}

export function parseHexRgb(raw: string): { r: number; g: number; b: number } | null {
  try {
    const hex = raw.trim().replace(/^#/, '').toUpperCase();
    if (!/^[0-9A-F]{6}$/.test(hex)) return null;
    return hexToRgb(`#${hex}`);
  } catch {
    return null;
  }
}

export function isDarkPalette(palette: ColorPalette): boolean {
  return relativeLuminance(palette.canvas) < 0.45;
}

function paperThemeCacheKey(palette: ColorPalette, fontScale: number): string {
  return `${fontScale}|${palette.canvas}|${palette.indigo}|${palette.purple}|${palette.green}|${palette.red}|${palette.surface}|${palette.surfaceRaised}|${palette.surfaceOverlay}|${palette.surfaceInput}|${palette.surfaceHover}|${palette.nearBlack}|${palette.darkGray}|${palette.muted}|${palette.disabled}|${palette.border}|${palette.borderStrong}|${palette.scrim}|${palette.onIndigo}`;
}

let cachedPaperTheme: { key: string; value: ReturnType<typeof buildPaperTheme> } | null = null;

function buildPaperTheme(palette: ColorPalette, fontScale = 1) {
  const dark = isDarkPalette(palette);
  const base = dark ? MD3DarkTheme : MD3LightTheme;
  return {
    ...base,
    roundness: radius.md,
    fonts: scalePaperFonts(base.fonts, fontScale),
    colors: {
      ...base.colors,
      primary: palette.indigo,
      secondary: palette.purple,
      tertiary: palette.green,
      error: palette.red,
      background: palette.canvas,
      surface: palette.surface,
      surfaceVariant: palette.surfaceInput,
      backdrop: palette.scrim,
      onBackground: palette.nearBlack,
      onSurface: palette.nearBlack,
      onSurfaceVariant: palette.darkGray,
      outline: palette.borderStrong,
      outlineVariant: palette.border,
      onPrimary: palette.onIndigo,
      placeholder: palette.muted,
      disabled: palette.disabled,
      onSurfaceDisabled: palette.disabled,
      surfaceDisabled: hexToRgba(palette.nearBlack, 0.08),
      inverseSurface: palette.surfaceOverlay,
      inverseOnSurface: palette.nearBlack,
      elevation: {
        ...base.colors.elevation,
        level0: 'transparent',
        level1: palette.surface,
        level2: palette.surfaceRaised,
        level3: palette.surfaceOverlay,
        level4: palette.surfaceOverlay,
        level5: palette.surfaceHover,
      },
    },
  };
}

function scalePaperFonts(fonts: typeof MD3LightTheme.fonts, scale: number): typeof MD3LightTheme.fonts {
  if (scale === 1) return fonts;
  const next: Record<string, unknown> = { ...fonts };
  for (const [key, value] of Object.entries(fonts)) {
    if (!value || typeof value !== 'object' || !('fontSize' in value)) continue;
    const item = value as { fontSize: number; lineHeight?: number };
    next[key] = {
      ...item,
      fontSize: Math.round(item.fontSize * scale * 10) / 10,
      lineHeight:
        typeof item.lineHeight === 'number'
          ? Math.round(item.lineHeight * scale * 10) / 10
          : item.lineHeight,
    };
  }
  return next as typeof fonts;
}

export function createPaperTheme(palette: ColorPalette, fontScale = 1) {
  const key = paperThemeCacheKey(palette, fontScale);
  if (cachedPaperTheme?.key === key) return cachedPaperTheme.value;
  const value = buildPaperTheme(palette, fontScale);
  cachedPaperTheme = { key, value };
  return value;
}

export const paperTheme = createPaperTheme(lightPalette);

export function resolveThemePreference(
  preference: AppThemePreference | undefined,
  organization?: Pick<Organization, 'brandColors'> | null,
): 'light' | 'dark' | 'organization' {
  const normalized = normalizeThemePreference(preference);
  if (normalized === 'organization' && !hasOrganizationBrandColors(organization)) {
    return 'light';
  }
  return normalized;
}

export function resolvePalette(
  preference: AppThemePreference | undefined,
  organization?: Pick<Organization, 'brandColors'> | null,
): ColorPalette {
  const resolved = resolveThemePreference(preference, organization);
  if (resolved === 'dark') return darkPalette;
  if (resolved === 'organization' && organization?.brandColors) {
    return deriveOrgPalette(organization.brandColors);
  }
  return lightPalette;
}

export function deriveOrgPalette(brand: OrganizationBrandColors): ColorPalette {
  const darkUi = relativeLuminance(brand.primary) > 0.62;

  if (darkUi) {
    const canvas = mix('#14161C', brand.primary, 0.08);
    const surface = mix('#1C1F28', brand.primary, 0.1);
    const surfaceRaised = mix('#232733', brand.primary, 0.1);
    const surfaceOverlay = mix('#2A2E3A', brand.primary, 0.1);
    const surfaceInput = mix('#181B23', brand.primary, 0.08);
    const surfaceHover = mix('#2E3340', brand.primary, 0.1);
    const border = mix('#2C313D', brand.primary, 0.1);
    const text = ensureContrastOn('#E6E8EE', surface, 7, '#FFFFFF');
    const secondaryText = ensureContrastOn('#A8B0C0', surface, 4.5, '#FFFFFF');
    const accent = softenAccent(brand.primary, canvas);
    return withOnColors({
      indigo: accent,
      purple: softenAccent(brand.secondary, canvas),
      gold: '#C9AE6A',
      green: softenAccent(brand.accent, canvas),
      nearBlack: text,
      darkGray: secondaryText,
      muted: ensureContrastOn('#8A92A3', canvas, 4.5, '#FFFFFF'),
      disabled: mix(secondaryText, canvas, 0.45),
      white: '#FFFFFF',
      canvas,
      surface,
      surfaceRaised,
      surfaceOverlay,
      surfaceInput,
      surfaceHover,
      border,
      borderStrong: mix(border, '#FFFFFF', 0.12),
      track: surfaceHover,
      scrim: 'rgba(8, 10, 14, 0.62)',
      red: '#D17A7A',
      gradientStart: mix(accent, '#000000', 0.28),
      gradientEnd: mix(brand.secondary, '#000000', 0.22),
    });
  }

  const canvas = mix('#F4F5F8', brand.primary, 0.06);
  const surface = mix('#FFFFFF', brand.primary, 0.03);
  const surfaceInput = mix('#F4F5F8', brand.primary, 0.05);
  const text = ensureContrastOn('#1A1D26', surface, 7, '#000000');
  const secondaryText = ensureContrastOn('#4A5163', surface, 4.5, '#000000');
  return withOnColors({
    indigo: ensureContrastOn(mix(brand.primary, '#4A5163', 0.18), surface, 4.5, '#000000'),
    purple: ensureContrastOn(mix(brand.secondary, '#4A5163', 0.18), surface, 4.5, '#000000'),
    gold: ensureContrastOn('#C9992A', surface, 4.5, '#000000'),
    green: ensureContrastOn(mix(brand.accent, '#4A5163', 0.12), surface, 4.5, '#000000'),
    nearBlack: text,
    darkGray: secondaryText,
    muted: ensureContrastOn('#6D7484', canvas, 4.5, '#000000'),
    disabled: '#9AA1B2',
    white: '#FFFFFF',
    canvas,
    surface,
    surfaceRaised: surface,
    surfaceOverlay: surface,
    surfaceInput,
    surfaceHover: mix('#ECEEF4', brand.primary, 0.05),
    border: mix('#E2E5EE', brand.primary, 0.08),
    borderStrong: mix('#C5CAD6', brand.primary, 0.08),
    track: mix('#E4E7EE', brand.primary, 0.06),
    scrim: 'rgba(24, 28, 38, 0.4)',
    red: ensureContrastOn('#C62828', surface, 4.5, '#000000'),
    gradientStart: mix(brand.primary, '#000000', 0.22),
    gradientEnd: mix(brand.secondary, '#000000', 0.18),
  });
}

function softenAccent(hex: string, background: string): string {
  return lightenToContrast(mix(hex, '#8B93A3', 0.32), background, 4.5);
}

export function contrastText(background: string): string {
  const dark = '#0B0D12';
  const light = '#FFFFFF';
  return contrastRatio(light, background) >= contrastRatio(dark, background) ? light : dark;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const value = hex.replace('#', '');
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const channel = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${channel(r)}${channel(g)}${channel(b)}`.toUpperCase();
}

function mix(a: string, b: string, amount: number): string {
  const left = hexToRgb(a);
  const right = hexToRgb(b);
  return rgbToHex(
    left.r + (right.r - left.r) * amount,
    left.g + (right.g - left.g) * amount,
    left.b + (right.b - left.b) * amount,
  );
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (channel: number) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(a: string, b: string): number {
  const left = relativeLuminance(a);
  const right = relativeLuminance(b);
  const [hi, lo] = left > right ? [left, right] : [right, left];
  return (hi + 0.05) / (lo + 0.05);
}

function ensureContrastOn(foreground: string, background: string, minimum: number, toward: string): string {
  if (contrastRatio(foreground, background) >= minimum) return foreground;
  let amount = 0.08;
  let current = foreground;
  while (amount <= 1 && contrastRatio(current, background) < minimum) {
    current = mix(foreground, toward, amount);
    amount += 0.08;
  }
  return contrastRatio(current, background) >= minimum ? current : toward;
}

function lightenToContrast(foreground: string, background: string, minimum: number): string {
  if (contrastRatio(foreground, background) >= minimum) return foreground;
  return ensureContrastOn(foreground, background, minimum, '#FFFFFF');
}
