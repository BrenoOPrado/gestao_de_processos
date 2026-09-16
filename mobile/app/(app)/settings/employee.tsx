import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { Redirect, router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ThemeAppearanceSettings } from '@/components/settings/ThemeAppearanceSettings';
import { FontSizeSettings } from '@/components/settings/FontSizeSettings';
import { useAppTheme } from '@/theme';
import { useIsManager } from '@/stores';

type SettingsSection = 'theme' | 'font-size';

export default function EmployeeSettingsScreen() {
  const isManager = useIsManager();
  const { colors, styles } = useAppTheme();
  const ui = styles.settingsScreenStyles;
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
      <Pressable onPress={goBack} style={ui.back} accessibilityLabel="Voltar">
        <MaterialCommunityIcons name="chevron-left" size={24} color={colors.nearBlack} />
        <Text style={ui.backLabel}>Voltar</Text>
      </Pressable>
      <Text style={ui.title}>Configurações</Text>
      {section === 'theme' ? (
        <ScrollView contentContainerStyle={ui.scroll}>
          <ThemeAppearanceSettings />
        </ScrollView>
      ) : section === 'font-size' ? (
        <ScrollView contentContainerStyle={ui.scroll}>
          <FontSizeSettings />
        </ScrollView>
      ) : (
        <View style={ui.list}>
          <Pressable
            onPress={() => setSection('theme')}
            style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="palette-outline" size={18} color={colors.nearBlack} />
            <Text style={ui.itemLabel}>Tema</Text>
            <MaterialCommunityIcons name="chevron-right" size={18} color={colors.muted} />
          </Pressable>
          <View style={ui.itemDivider} />
          <Pressable
            onPress={() => setSection('font-size')}
            style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="format-size" size={18} color={colors.nearBlack} />
            <Text style={ui.itemLabel}>Tamanho da letra</Text>
            <MaterialCommunityIcons name="chevron-right" size={18} color={colors.muted} />
          </Pressable>
        </View>
      )}
    </View>
  );
}
