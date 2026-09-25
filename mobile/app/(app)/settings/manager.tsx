import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Button, SegmentedButtons, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { ThemeAppearanceSettings } from '@/components/settings/ThemeAppearanceSettings';
import { OrganizationThemeSettings } from '@/components/settings/OrganizationThemeSettings';
import { FontSizeSettings } from '@/components/settings/FontSizeSettings';
import { LanguageSettings } from '@/components/settings/LanguageSettings';
import { ChangePasswordSettings } from '@/components/settings/ChangePasswordSettings';
import { useAppTheme } from '@/theme';
import { translateKnownError, useI18n } from '@/i18n';
import { useAuthStore, useCurrentUser, useCurrentOrganization, useIsManager } from '@/stores';
import { api } from '@/services/api';
import {
  canEditOrganizationEffortUnit,
  canEditOrganizationTheme,
  normalizeEffortMetricKind,
  normalizeEffortUnitLabel,
} from '@/types';

type SettingsSection = 'theme' | 'org-theme' | 'font-size' | 'language' | 'effort-unit' | 'password';

export default function ManagerSettingsScreen() {
  const isManager = useIsManager();
  const { colors, styles } = useAppTheme();
  const ui = styles.settingsScreenStyles;
  const { t } = useI18n();
  const user = useCurrentUser();
  const organization = useCurrentOrganization();
  const refreshUser = useAuthStore((s) => s.refreshUser);
  const [section, setSection] = useState<SettingsSection | null>(null);

  if (!isManager) {
    return <Redirect href="/(app)/settings/employee" />;
  }

  if (!user) return null;

  const goBack = () => {
    if (section) {
      setSection(null);
      return;
    }
    router.back();
  };

  const canEditTheme = organization ? canEditOrganizationTheme(user, organization) : false;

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
      ) : section === 'org-theme' ? (
        <ScrollView contentContainerStyle={ui.scroll}>
          <OrganizationThemeSettings />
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
      ) : section === 'effort-unit' && organization ? (
        <ScrollView contentContainerStyle={ui.scroll}>
          <EffortUnitSettings
            canEdit={canEditOrganizationEffortUnit(user, organization)}
            currentLabel={normalizeEffortUnitLabel(organization.effortUnitLabel)}
            currentKind={normalizeEffortMetricKind(organization.effortMetricKind)}
            onSaved={refreshUser}
          />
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
          {canEditTheme ? (
            <>
              <View style={ui.itemDivider} />
              <Pressable
                onPress={() => setSection('org-theme')}
                style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
                accessibilityRole="button"
              >
                <MaterialCommunityIcons name="domain" size={18} color={colors.nearBlack} />
                <Text style={ui.itemLabel}>{t('settings.orgTheme')}</Text>
                <MaterialCommunityIcons name="chevron-right" size={18} color={colors.muted} />
              </Pressable>
            </>
          ) : null}
          <View style={ui.itemDivider} />
          <Pressable
            onPress={() => setSection('effort-unit')}
            style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="clock-outline" size={18} color={colors.nearBlack} />
            <Text style={ui.itemLabel}>{t('settings.effortUnit')}</Text>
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

function EffortUnitSettings({
  canEdit,
  currentLabel,
  currentKind,
  onSaved,
}: {
  canEdit: boolean;
  currentLabel: string;
  currentKind: 'time' | 'other';
  onSaved: () => Promise<void>;
}) {
  const { styles } = useAppTheme();
  const { t } = useI18n();
  const profileStyles = styles.profileScreenStyles;
  const [label, setLabel] = useState(currentLabel);
  const [kind, setKind] = useState<'time' | 'other'>(currentKind);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLabel(currentLabel);
    setKind(currentKind);
  }, [currentLabel, currentKind]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.organizations.update({ effortUnitLabel: label, effortMetricKind: kind });
      await onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('settings.saveError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card style={profileStyles.effortCard}>
      <Text style={profileStyles.effortTitle}>{t('settings.effortUnit')}</Text>
      {canEdit ? (
        <>
          <Text style={profileStyles.effortHint}>
            {kind === 'time' ? t('settings.effortHintTime') : t('settings.effortHintOther')}
          </Text>
          <SegmentedButtons
            value={kind}
            onValueChange={(value) => setKind(value as 'time' | 'other')}
            buttons={[
              { value: 'time', label: t('settings.effortKindTime') },
              { value: 'other', label: t('settings.effortKindOther') },
            ]}
          />
          <TextInput
            label={t('settings.effortUnitLabel')}
            value={label}
            onChangeText={setLabel}
            mode="outlined"
            dense
            maxLength={24}
            placeholder={kind === 'time' ? t('settings.effortPlaceholderTime') : t('settings.effortPlaceholderOther')}
          />
          {error ? <Text style={profileStyles.effortError}>{translateKnownError(t, error)}</Text> : null}
          <Button mode="contained" onPress={handleSave} loading={saving} disabled={saving}>
            {t('common.confirm')}
          </Button>
        </>
      ) : (
        <Text style={profileStyles.effortReadonly}>
          {t('settings.effortReadonly', { unit: currentLabel })}
        </Text>
      )}
    </Card>
  );
}
</Card>
  );
}
