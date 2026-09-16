import React, { useEffect, useMemo, useState } from 'react';
import { View, Text } from 'react-native';
import { Button } from 'react-native-paper';
import { Card } from '@/components/ui/Card';
import { ColorSwatchField } from '@/components/settings/ColorSwatchField';
import { useAppTheme } from '@/theme';
import { useAuthStore, useCurrentOrganization, useCurrentUser } from '@/stores';
import { api } from '@/services/api';
import { canEditOrganizationTheme, hasOrganizationBrandColors, validateBrandColors } from '@/types';
import { deriveOrgPalette, lightPalette, contrastText } from '@/config/theme';

const DEFAULTS = {
  primary: lightPalette.indigo,
  secondary: lightPalette.purple,
  accent: lightPalette.green,
};

export function OrganizationThemeSettings() {
  const { styles } = useAppTheme();
  const ui = styles.settingsScreenStyles;
  const profileStyles = styles.profileScreenStyles;
  const user = useCurrentUser();
  const organization = useCurrentOrganization();
  const refreshUser = useAuthStore((state) => state.refreshUser);
  const canEdit = user && organization ? canEditOrganizationTheme(user, organization) : false;
  const current = organization?.brandColors ?? DEFAULTS;
  const [primary, setPrimary] = useState(current.primary);
  const [secondary, setSecondary] = useState(current.secondary);
  const [accent, setAccent] = useState(current.accent);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPrimary(current.primary);
    setSecondary(current.secondary);
    setAccent(current.accent);
  }, [current.primary, current.secondary, current.accent]);

  const preview = useMemo(() => {
    try {
      return deriveOrgPalette(validateBrandColors({ primary, secondary, accent }));
    } catch {
      return null;
    }
  }, [primary, secondary, accent]);

  if (!user || !organization) return null;

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const brandColors = validateBrandColors({ primary, secondary, accent });
      await api.organizations.update({ brandColors });
      await refreshUser();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível salvar o tema.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={ui.stackLg}>
      <Text style={profileStyles.effortTitle}>Tema da organização</Text>
      {canEdit ? (
        <>
          <Text style={ui.optionHint}>
            Puxe as barras R, G e B de cada cor. O espectro muda conforme você ajusta os canais.
          </Text>
          <ColorSwatchField label="Cor principal" value={primary} onChange={setPrimary} />
          <ColorSwatchField label="Cor secundária" value={secondary} onChange={setSecondary} />
          <ColorSwatchField label="Cor de destaque" value={accent} onChange={setAccent} />
          {preview ? (
            <View style={ui.stack}>
              <View
                style={[
                  ui.themePreviewShell,
                  { backgroundColor: preview.canvas, borderColor: preview.border, height: 96 },
                ]}
              >
                <View style={[ui.themePreviewRaised, { backgroundColor: preview.surfaceRaised }]} />
                <View style={[ui.themePreviewCard, { backgroundColor: preview.surface }]}>
                  <View style={[ui.themePreviewBar, { backgroundColor: preview.indigo }]} />
                  <View style={[ui.themePreviewLine, { backgroundColor: preview.nearBlack }]} />
                  <View style={[ui.themePreviewLineMuted, { backgroundColor: preview.muted }]} />
                </View>
              </View>
              <View style={ui.previewRow}>
                <View style={[ui.previewChip, { backgroundColor: preview.indigo }]}>
                  <Text style={[ui.previewChipText, { color: contrastText(preview.indigo) }]}>Principal</Text>
                </View>
                <View style={[ui.previewChip, { backgroundColor: preview.purple }]}>
                  <Text style={[ui.previewChipText, { color: contrastText(preview.purple) }]}>Secundária</Text>
                </View>
                <View style={[ui.previewChip, { backgroundColor: preview.green }]}>
                  <Text style={[ui.previewChipText, { color: contrastText(preview.green) }]}>Destaque</Text>
                </View>
              </View>
            </View>
          ) : null}
          {error ? <Text style={profileStyles.effortError}>{error}</Text> : null}
          <Button mode="contained" onPress={() => void handleSave()} loading={saving} disabled={saving || !preview}>
            Confirmar
          </Button>
        </>
      ) : (
        <Card>
          <Text style={profileStyles.effortReadonly}>
            {hasOrganizationBrandColors(organization)
              ? 'O tema da organização já foi definido pelo gestor que criou a conta.'
              : 'Somente o gestor que criou a organização pode definir as cores.'}
          </Text>
        </Card>
      )}
    </View>
  );
}
