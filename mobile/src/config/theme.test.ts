import { describe, expect, it } from 'vitest';
import {
  avatarColors,
  categoryColors,
  contrastText,
  createPaperTheme,
  darkPalette,
  deriveOrgPalette,
  getAvatarColors,
  getCapacityColor,
  getCategoryColors,
  hexToRgb,
  hexToRgba,
  isDarkPalette,
  lightPalette,
  parseHexRgb,
  resolvePalette,
  resolveThemePreference,
  rgbToHex,
  washColor,
} from './theme';

const brand = { primary: '#3F51B5', secondary: '#6C4CE8', accent: '#C9992A' };

describe('paletas e cores', () => {
  it('identifica o tema escuro e mantém cores de categoria e avatar', () => {
    expect(isDarkPalette(darkPalette)).toBe(true);
    expect(isDarkPalette(lightPalette)).toBe(false);
    expect(Object.keys(getCategoryColors(lightPalette)).length).toBeGreaterThan(0);
    expect(categoryColors).toBeDefined();
    expect(getAvatarColors(darkPalette).length).toBeGreaterThan(0);
    expect(avatarColors.length).toBeGreaterThan(0);
  });

  it('colore a capacidade pela faixa de carga', () => {
    expect(getCapacityColor(10)).toBeTruthy();
    expect(getCapacityColor(80)).toBeTruthy();
    expect(getCapacityColor(100)).toBeTruthy();
    expect(getCapacityColor(100, darkPalette)).toBeTruthy();
  });

  it('converte, mistura e lê cores hexadecimais', () => {
    expect(hexToRgba('#3F51B5', 0.5)).toBe('rgba(63, 81, 181, 0.5)');
    expect(washColor('#3F51B5', '22', false)).toMatch(/^#|rgba/);
    expect(washColor('#3F51B5', '22', true)).toBeTruthy();
    expect(parseHexRgb('#3F51B5')).toEqual({ r: 63, g: 81, b: 181 });
    expect(parseHexRgb('nao-e-cor')).toBeNull();
    expect(hexToRgb('#000000')).toEqual({ r: 0, g: 0, b: 0 });
    expect(rgbToHex(255, 255, 255)).toBe('#FFFFFF');
    // Texto escuro sobre fundo claro e claro sobre fundo escuro, sempre com contraste suficiente.
    expect(contrastText('#FFFFFF')).toBe('#0B0D12');
    expect(contrastText('#1E2030')).toBe('#FFFFFF');
  });

  it('cria o tema do React Native Paper com escala de fonte', () => {
    const theme = createPaperTheme(lightPalette, 1.2);
    expect(theme).toBeDefined();
    expect(createPaperTheme(darkPalette).colors).toBeDefined();
  });
});

describe('preferência de tema', () => {
  it('usa a cor da organização apenas quando ela está definida', () => {
    expect(resolveThemePreference('organization', null)).toBe('light');
    expect(resolveThemePreference('organization', { brandColors: brand })).toBe('organization');
    expect(resolveThemePreference('dark', null)).toBe('dark');
    expect(resolvePalette('dark', null)).toBe(darkPalette);
    expect(resolvePalette('light', null)).toBe(lightPalette);
  });

  it('deriva a paleta da organização a partir das três cores', () => {
    const palette = resolvePalette('organization', { brandColors: brand });
    expect(palette.indigo).toBeTruthy();
    expect(deriveOrgPalette(brand).canvas).toBeTruthy();
    expect(deriveOrgPalette({ primary: '#000000', secondary: '#111111', accent: '#222222' }).canvas).toBeTruthy();
  });
});
