import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme';
import { useI18n } from '@/i18n';
import {
  APP_LANGUAGE_PREFERENCES,
  AppLanguagePreference,
} from '@/types';

const ICONS: Record<AppLanguagePreference, keyof typeof MaterialCommunityIcons.glyphMap> = {
  system: 'cellphone',
  pt: 'translate',
  en: 'web',
};

const LABELS: Record<AppLanguagePreference, 'language.system' | 'language.pt' | 'language.en'> = {
  system: 'language.system',
  pt: 'language.pt',
  en: 'language.en',
};

interface LanguageSettingsProps {
  busy?: boolean;
}

export function LanguageSettings({ busy = false }: LanguageSettingsProps) {
  const { colors, styles } = useAppTheme();
  const ui = styles.settingsScreenStyles;
  const { t, preference, setPreference } = useI18n();

  return (
    <View style={ui.stackMd}>
      <Text style={ui.optionHint}>{t('language.hint')}</Text>
      <View style={ui.themeGrid}>
        {APP_LANGUAGE_PREFERENCES.map((option) => {
          const active = preference === option;
          return (
            <Pressable
              key={option}
              onPress={() => {
                if (busy || active) return;
                void setPreference(option);
              }}
              style={({ pressed }) => [
                ui.themeCard,
                active && ui.themeCardActive,
                pressed && !active && ui.themeCardPressed,
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${t('language.accessibility')}: ${t(LABELS[option])}`}
            >
              <View style={styles.fontSizePreviewStyles.sampleBox}>
                <MaterialCommunityIcons
                  name={ICONS[option]}
                  size={22}
                  color={active ? colors.indigo : colors.nearBlack}
                />
              </View>
              <View style={ui.themeCardMeta}>
                <Text style={ui.themeCardLabel}>{t(LABELS[option])}</Text>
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
