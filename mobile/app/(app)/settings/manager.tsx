import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Button, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { ThemeAppearanceSettings } from '@/components/settings/ThemeAppearanceSettings';
import { OrganizationThemeSettings } from '@/components/settings/OrganizationThemeSettings';
import { FontSizeSettings } from '@/components/settings/FontSizeSettings';
import { useAppTheme } from '@/theme';
import { useAuthStore, useCurrentUser, useCurrentOrganization, useIsManager } from '@/stores';
import { api } from '@/services/api';
import { canEditOrganizationEffortUnit, canEditOrganizationTheme, normalizeEffortUnitLabel } from '@/types';

type SettingsSection = 'theme' | 'org-theme' | 'font-size' | 'effort-unit';

export default function ManagerSettingsScreen() {
  const isManager = useIsManager();
  const { colors, styles } = useAppTheme();
  const ui = styles.settingsScreenStyles;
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
      <Pressable onPress={goBack} style={ui.back} accessibilityLabel="Voltar">
        <MaterialCommunityIcons name="chevron-left" size={24} color={colors.nearBlack} />
        <Text style={ui.backLabel}>Voltar</Text>
      </Pressable>
      <Text style={ui.title}>Configurações</Text>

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
      ) : section === 'effort-unit' && organization ? (
        <ScrollView contentContainerStyle={ui.scroll}>
          <EffortUnitSettings
            canEdit={canEditOrganizationEffortUnit(user, organization)}
            currentLabel={normalizeEffortUnitLabel(organization.effortUnitLabel)}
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
          {canEditTheme ? (
            <>
              <View style={ui.itemDivider} />
              <Pressable
                onPress={() => setSection('org-theme')}
                style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
                accessibilityRole="button"
              >
                <MaterialCommunityIcons name="domain" size={18} color={colors.nearBlack} />
                <Text style={ui.itemLabel}>Tema da organização</Text>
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
            <Text style={ui.itemLabel}>Unidade de eficiência</Text>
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
  onSaved,
}: {
  canEdit: boolean;
  currentLabel: string;
  onSaved: () => Promise<void>;
}) {
  const { styles } = useAppTheme();
  const profileStyles = styles.profileScreenStyles;
  const [label, setLabel] = useState(currentLabel);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLabel(currentLabel);
  }, [currentLabel]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.organizations.update({ effortUnitLabel: label });
      await onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card style={profileStyles.effortCard}>
      <Text style={profileStyles.effortTitle}>Unidade de eficiência</Text>
      {canEdit ? (
        <>
          <Text style={profileStyles.effortHint}>
            Os números das etapas (estimativa, realizado e carga) usam este texto ao lado.
            Exemplos: h, min, cliques, atendimentos.
          </Text>
          <TextInput
            label="Unidade"
            value={label}
            onChangeText={setLabel}
            mode="outlined"
            dense
            maxLength={24}
            placeholder="h, min, cliques..."
          />
          {error ? <Text style={profileStyles.effortError}>{error}</Text> : null}
          <Button mode="contained" onPress={handleSave} loading={saving} disabled={saving}>
            Confirmar
          </Button>
        </>
      ) : (
        <Text style={profileStyles.effortReadonly}>
          Esta organização mede em <Text style={profileStyles.effortReadonlyValue}>{currentLabel}</Text>.
          Só o gestor que criou a organização pode alterar.
        </Text>
      )}
    </Card>
  );
}
