/**
 * Design tokens alinhados ao protótipo Figma SIGPTA / Ascendra.
 */
export const colors = {
  indigo: '#3F51B5',
  purple: '#6C4CE8',
  gold: '#F6B93B',
  green: '#1FBF75',
  nearBlack: '#171A21',
  darkGray: '#3A3F52',
  midGray: '#D9DCE3',
  lightGray: '#F7F8FA',
  white: '#FFFFFF',
  red: '#E53935',
  muted: '#8A90A2',
  gradientStart: '#2C3E8C',
  gradientEnd: '#3F0E90',
} as const;

export const categoryColors: Record<string, string> = {
  active: colors.indigo,
  reactive: colors.purple,
  preventive: colors.green,
  Ativa: colors.indigo,
  Reativa: colors.purple,
  Preventiva: colors.green,
};

export const avatarColors = [
  colors.indigo,
  colors.purple,
  '#16A085',
  colors.green,
  '#8E44AD',
];

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 999,
} as const;

export const fonts = {
  regular: 'System',
  heading: 'System',
  mono: 'System',
} as const;

export const paperTheme = {
  colors: {
    primary: colors.indigo,
    secondary: colors.purple,
    tertiary: colors.green,
    error: colors.red,
    background: colors.lightGray,
    surface: colors.white,
    surfaceVariant: colors.lightGray,
    onSurface: colors.nearBlack,
    onSurfaceVariant: colors.darkGray,
    outline: colors.midGray,
    elevation: {
      level0: 'transparent',
      level1: colors.white,
      level2: colors.white,
      level3: colors.white,
      level4: colors.white,
      level5: colors.white,
    },
  },
  roundness: radius.md,
};

export function getCapacityColor(percentage: number): string {
  if (percentage >= 95) return colors.red;
  if (percentage >= 75) return colors.gold;
  return colors.green;
}

export function hexToRgba(hex: string, opacity: number): string {
  const value = hex.replace('#', '');
  const r = parseInt(value.substring(0, 2), 16);
  const g = parseInt(value.substring(2, 4), 16);
  const b = parseInt(value.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}
