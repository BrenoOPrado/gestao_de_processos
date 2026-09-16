import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { Platform, View } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAuthStore } from '@/stores';
import { createAppStyles, type AppStyles } from '@/config/styles';
import { fontSizeScale } from '@/types';
import {
  ColorPalette,
  createPaperTheme,
  getAvatarColors,
  getCapacityColor,
  getCategoryColors,
  isDarkPalette,
  lightPalette,
  resolvePalette,
} from '@/config/theme';

interface AppThemeValue {
  colors: ColorPalette;
  styles: AppStyles;
  categoryColors: Record<string, string>;
  avatarColors: string[];
  isDark: boolean;
  fontScale: number;
  getCapacityColor: (percentage: number) => string;
}

const ThemeContext = createContext<AppThemeValue>({
  colors: lightPalette,
  styles: createAppStyles(lightPalette),
  categoryColors: getCategoryColors(lightPalette),
  avatarColors: getAvatarColors(lightPalette),
  isDark: false,
  fontScale: 1,
  getCapacityColor: (percentage) => getCapacityColor(percentage, lightPalette),
});

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const preference = useAuthStore((state) => state.session?.profile.themePreference);
  const fontSizePreference = useAuthStore((state) => state.session?.profile.fontSizePreference);
  const brandPrimary = useAuthStore((state) => state.session?.organization?.brandColors?.primary);
  const brandSecondary = useAuthStore((state) => state.session?.organization?.brandColors?.secondary);
  const brandAccent = useAuthStore((state) => state.session?.organization?.brandColors?.accent);

  const value = useMemo(() => {
    const brandColors =
      brandPrimary && brandSecondary && brandAccent
        ? { primary: brandPrimary, secondary: brandSecondary, accent: brandAccent }
        : undefined;
    const colors = resolvePalette(preference, brandColors ? { brandColors } : null);
    const fontScale = fontSizeScale(fontSizePreference);
    return {
      colors,
      styles: createAppStyles(colors, fontScale),
      categoryColors: getCategoryColors(colors),
      avatarColors: getAvatarColors(colors),
      isDark: isDarkPalette(colors),
      fontScale,
      getCapacityColor: (percentage: number) => getCapacityColor(percentage, colors),
    };
  }, [preference, fontSizePreference, brandPrimary, brandSecondary, brandAccent]);

  const navigationTheme = useMemo(() => {
    const base = value.isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      dark: value.isDark,
      colors: {
        ...base.colors,
        primary: value.colors.indigo,
        background: value.colors.canvas,
        card: value.colors.surfaceRaised,
        text: value.colors.nearBlack,
        border: value.colors.border,
        notification: value.colors.red,
      },
    };
  }, [value.colors, value.isDark]);

  const paperTheme = useMemo(
    () => createPaperTheme(value.colors, value.fontScale),
    [value.colors, value.fontScale],
  );

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const root = document.documentElement;
    const { body } = document;
    const previousRoot = root.style.backgroundColor;
    const previousBody = body.style.backgroundColor;
    root.style.backgroundColor = value.colors.canvas;
    body.style.backgroundColor = value.colors.canvas;
    return () => {
      root.style.backgroundColor = previousRoot;
      body.style.backgroundColor = previousBody;
    };
  }, [value.colors.canvas]);

  return (
    <ThemeContext.Provider value={value}>
      <NavigationThemeProvider value={navigationTheme}>
        <PaperProvider theme={paperTheme}>
          <StatusBar style={value.isDark ? 'light' : 'dark'} />
          <View style={value.styles.screenFill}>{children}</View>
        </PaperProvider>
      </NavigationThemeProvider>
    </ThemeContext.Provider>
  );
}

export function useAppTheme(): AppThemeValue {
  return useContext(ThemeContext);
}

export function useColors(): ColorPalette {
  return useAppTheme().colors;
}

export function useAppStyles(): AppStyles {
  return useAppTheme().styles;
}
