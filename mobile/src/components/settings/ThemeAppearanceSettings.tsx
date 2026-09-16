import React, { useEffect } from 'react';
import { View, Text, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme';
import { useAuthStore, useCurrentOrganization } from '@/stores';
import {
  APP_THEME_PREFERENCE_LABELS,
  APP_THEME_PREFERENCES,
  AppThemePreference,
  hasOrganizationBrandColors,
} from '@/types';
import { ColorPalette, darkPalette, deriveOrgPalette, lightPalette } from '@/config/theme';

const ICONS: Record<AppThemePreference, keyof typeof MaterialCommunityIcons.glyphMap> = {
  light: 'white-balance-sunny',
  dark: 'moon-waning-crescent',
  organization: 'palette-outline',
};

interface ThemeAppearanceSettingsProps {
  busy?: boolean;
}

export function ThemeAppearanceSettings({ busy = false }: ThemeAppearanceSettingsProps) {
  const { colors, styles } = useAppTheme();
  const ui = styles.settingsScreenStyles;
  const preference = useAuthStore((state) => state.session?.profile.themePreference) ?? 'light';
  const updateThemePreference = useAuthStore((state) => state.updateThemePreference);
  const refreshUser = useAuthStore((state) => state.refreshUser);
  const organization = useCurrentOrganization();
  const orgReady = hasOrganizationBrandColors(organization);
  const orgPalette = orgReady && organization?.brandColors ? deriveOrgPalette(organization.brandColors) : null;

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const palettes: Record<AppThemePreference, ColorPalette> = {
    light: lightPalette,
    dark: darkPalette,
    organization: orgPalette ?? lightPalette,
  };

  return (
    <View style={ui.stackMd}>
      <Text style={ui.optionHint}>
        Toque no cartão para aplicar. Claro e escuro valem só para você; organização usa as cores da empresa.
      </Text>
      <View style={ui.themeGrid}>
        {APP_THEME_PREFERENCES.map((option) => {
          const disabled = option === 'organization' && !orgReady;
          const active = preference === option;
          const palette = palettes[option];
          return (
            <Pressable
              key={option}
              onPress={() => {
                if (disabled || busy) return;
                void updateThemePreference(option);
              }}
              style={({ pressed }) => [
                ui.themeCard,
                active && ui.themeCardActive,
                disabled && ui.themeCardDisabled,
                pressed && !disabled && !active && ui.themeCardPressed,
              ]}
              accessibilityRole="button"
              accessibilityState={{ disabled, selected: active }}
            >
              <View
                style={[
                  ui.themePreviewShell,
                  { backgroundColor: palette.canvas, borderColor: palette.border },
                ]}
              >
                <View style={[ui.themePreviewRaised, { backgroundColor: palette.surfaceRaised }]} />
                <View style={[ui.themePreviewCard, { backgroundColor: palette.surface }]}>
                  <View style={[ui.themePreviewBar, { backgroundColor: palette.indigo }]} />
                  <View style={[ui.themePreviewLine, { backgroundColor: palette.nearBlack }]} />
                  <View style={[ui.themePreviewLineMuted, { backgroundColor: palette.muted }]} />
                </View>
              </View>
              <View style={ui.themeCardMeta}>
                <MaterialCommunityIcons
                  name={ICONS[option]}
                  size={16}
                  color={active ? colors.indigo : colors.nearBlack}
                />
                <Text style={ui.themeCardLabel}>{APP_THEME_PREFERENCE_LABELS[option]}</Text>
                {active ? (
                  <MaterialCommunityIcons name="check-circle" size={16} color={colors.indigo} />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      {!orgReady ? (
        <Text style={ui.optionHint}>
          O tema da organização aparece quando o gestor definir as 3 cores principais.
        </Text>
      ) : null}
    </View>
  );
}
