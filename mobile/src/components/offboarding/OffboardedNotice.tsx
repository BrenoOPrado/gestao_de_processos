import React, { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { Button } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { formatDate } from '@/domain/date-format';
import { offboardingRemovalDate, remainingOffboardingDays } from '@/domain/offboarding';
import { useEfficiencyProfile } from '@/hooks/useEfficiencyProfile';
import { useI18n, translateKnownError } from '@/i18n';
import { exportEfficiencyProfilePdf } from '@/services/profile-export.service';
import { useAuthStore, useCurrentUser } from '@/stores';
import { useAppTheme } from '@/theme';

/**
 * Tela exibida ao colaborador desligado: aviso do desligamento, prazo para o
 * PDF e saída. Nenhuma outra tela da organização é acessível nesse estado.
 */
export function OffboardedNotice() {
  const user = useCurrentUser();
  const organization = useAuthStore((state) => state.session?.organization);
  const logout = useAuthStore((state) => state.logout);
  const { colors } = useAppTheme();
  const { t, language } = useI18n();
  const { profile } = useEfficiencyProfile(user, undefined);
  const [exporting, setExporting] = useState(false);

  if (!user?.offboardedAt) return null;

  const removal = formatDate(new Date(offboardingRemovalDate(user.offboardedAt)));
  const days = remainingOffboardingDays(user);

  const handleExport = async () => {
    if (!profile) return;
    setExporting(true);
    try {
      await exportEfficiencyProfilePdf({ user, profile, language });
    } catch (error) {
      Alert.alert(
        t('errors.pdf'),
        error instanceof Error ? translateKnownError(t, error.message) : t('errors.pdfRetry'),
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 48, flexGrow: 1, backgroundColor: colors.canvas }}>
      <Card>
        <View style={{ alignItems: 'center', marginBottom: 12 }}>
          <MaterialCommunityIcons name="account-off-outline" size={44} color={colors.gold} />
        </View>
        <Text style={{ fontSize: 20, fontWeight: '700', color: colors.nearBlack, textAlign: 'center' }}>
          {t('offboarding.title', { organization: organization?.name ?? '' })}
        </Text>
        <Text style={{ marginTop: 12, fontSize: 15, color: colors.muted, lineHeight: 22 }}>
          {t('offboarding.body', { removal })}
        </Text>
        <Text style={{ marginTop: 12, fontSize: 15, fontWeight: '600', color: colors.nearBlack }}>
          {t('offboarding.daysLeft', { days })}
        </Text>
        <Text style={{ marginTop: 6, fontSize: 13, color: colors.muted }}>{t('offboarding.removedNote')}</Text>
        <View style={{ marginTop: 20, gap: 10 }}>
          <Button mode="contained" icon="download" onPress={handleExport} loading={exporting} disabled={!profile || exporting}>
            {t('offboarding.exportPdf')}
          </Button>
          <Button mode="outlined" icon="logout" onPress={() => void logout()}>
            {t('offboarding.logout')}
          </Button>
        </View>
      </Card>
    </ScrollView>
  );
}
