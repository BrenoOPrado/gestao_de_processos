import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { Redirect, router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ThemeAppearanceSettings } from '@/components/settings/ThemeAppearanceSettings';
import { FontSizeSettings } from '@/components/settings/FontSizeSettings';
import { LanguageSettings } from '@/components/settings/LanguageSettings';
import { ChangePasswordSettings } from '@/components/settings/ChangePasswordSettings';
import { useAppTheme } from '@/theme';
import { useIsManager } from '@/stores';
import { useI18n } from '@/i18n';

type SettingsSection = 'theme' | 'font-size' | 'language' | 'password';

export default function EmployeeSettingsScreen() {
  const isManager = useIsManager();
  const { colors, styles } = useAppTheme();
  const ui = styles.settingsScreenStyles;
  const { t } = useI18n();
  const [section, setSection] = useState<SettingsSection | null>(null);

  if (isManager) {
    return <Redirect href="/(app)/settings/manager" />;
  }

  const goBack = () => {
    if (section) {
      setSection(null);
      return;
    }
    router.back();
  };

  return (
    <View style={ui.screen}>
      <Pressable onPress={goBack} style={ui.back} accessibilityLabel={t('common.back')}>
        <MaterialCommunityIcons name="chevron-left" size={24} color={colors.nearBlack} />
        <Text style={ui.backLabel}>{t('common.back')}</Text>
      </Pressable>
      <Text style={ui.title}>{t('settings.title')}</Text>
      {section === 'theme' ? (
        <ScrollView contentContainerStyle={ui.scroll}>
          <ThemeAppearanceSettings />
        </ScrollView>
      ) : section === 'font-size' ? (
        <ScrollView contentContainerStyle={ui.scroll}>
          <FontSizeSettings />
        </ScrollView>
      ) : section === 'language' ? (
        <ScrollView contentContainerStyle={ui.scroll}>
          <LanguageSettings />
        </ScrollView>
      ) : section === 'password' ? (
        <ScrollView contentContainerStyle={ui.scroll}>
          <ChangePasswordSettings />
        </ScrollView>
      ) : (
        <View style={ui.list}>
          <Pressable
            onPress={() => setSection('theme')}
            style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="palette-outline" size={18} color={colors.nearBlack} />
            <Text style={ui.itemLabel}>{t('settings.theme')}</Text>
            <MaterialCommunityIcons name="chevron-right" size={18} color={colors.muted} />
          </Pressable>
          <View style={ui.itemDivider} />
          <Pressable
            onPress={() => setSection('font-size')}
            style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="format-size" size={18} color={colors.nearBlack} />
            <Text style={ui.itemLabel}>{t('settings.fontSize')}</Text>
            <MaterialCommunityIcons name="chevron-right" size={18} color={colors.muted} />
          </Pressable>
          <View style={ui.itemDivider} />
          <Pressable
            onPress={() => setSection('language')}
            style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="translate" size={18} color={colors.nearBlack} />
            <Text style={ui.itemLabel}>{t('settings.language')}</Text>
            <MaterialCommunityIcons name="chevron-right" size={18} color={colors.muted} />
          </Pressable>
          <View style={ui.itemDivider} />
          <Pressable
            onPress={() => setSection('password')}
            style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="lock-reset" size={18} color={colors.nearBlack} />
            <Text style={ui.itemLabel}>{t('settings.changePassword')}</Text>
            <MaterialCommunityIcons name="chevron-right" size={18} color={colors.muted} />
          </Pressable>
          <View style={ui.itemDivider} />
          <Pressable
            onPress={() => router.push('/privacy')}
            style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="shield-account-outline" size={18} color={colors.nearBlack} />
            <Text style={ui.itemLabel}>{t('settings.privacy')}</Text>
            <MaterialCommunityIcons name="chevron-right" size={18} color={colors.muted} />
          </Pressable>
        </View>
      )}
    </View>
  );
}
