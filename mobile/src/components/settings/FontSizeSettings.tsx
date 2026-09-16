import React, { useEffect } from 'react';
import { View, Text, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme';
import { useAuthStore } from '@/stores';
import {
  APP_FONT_SIZE_PREFERENCES,
  AppFontSizePreference,
} from '@/types';
import { useI18n } from '@/i18n';

const ICONS: Record<AppFontSizePreference, keyof typeof MaterialCommunityIcons.glyphMap> = {
  normal: 'format-size',
  medium: 'format-font',
  large: 'format-header-increase',
};

const SAMPLE_STYLE: Record<AppFontSizePreference, 'sampleNormal' | 'sampleMedium' | 'sampleLarge'> = {
  normal: 'sampleNormal',
  medium: 'sampleMedium',
  large: 'sampleLarge',
};

interface FontSizeSettingsProps {
  busy?: boolean;
}

export function FontSizeSettings({ busy = false }: FontSizeSettingsProps) {
  const { colors, styles } = useAppTheme();
  const ui = styles.settingsScreenStyles;
  const preview = styles.fontSizePreviewStyles;
  const preference = useAuthStore((state) => state.session?.profile.fontSizePreference) ?? 'normal';
  const updateFontSizePreference = useAuthStore((state) => state.updateFontSizePreference);
  const refreshUser = useAuthStore((state) => state.refreshUser);
  const { t } = useI18n();

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  return (
    <View style={ui.stackMd}>
      <Text style={ui.optionHint}>{t('settings.fontHint')}</Text>
      <View style={ui.themeGrid}>
        {APP_FONT_SIZE_PREFERENCES.map((option) => {
          const active = preference === option;
          return (
            <Pressable
              key={option}
              onPress={() => {
                if (busy) return;
                void updateFontSizePreference(option);
              }}
              style={({ pressed }) => [
                ui.themeCard,
                active && ui.themeCardActive,
                pressed && !active && ui.themeCardPressed,
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <View style={preview.sampleBox}>
                <Text style={preview[SAMPLE_STYLE[option]]}>Aa</Text>
              </View>
              <View style={ui.themeCardMeta}>
                <MaterialCommunityIcons
                  name={ICONS[option]}
                  size={16}
                  color={active ? colors.indigo : colors.nearBlack}
                />
                <Text style={ui.themeCardLabel}>{t(`fontSize.${option}`)}</Text>
                {active ? (
                  <MaterialCommunityIcons name="check-circle" size={16} color={colors.indigo} />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
