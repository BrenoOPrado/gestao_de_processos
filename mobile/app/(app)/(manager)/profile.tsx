import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { Button } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { CategoryTag } from '@/components/ui/CategoryTag';
import { colors, categoryColors, getEfficiencyColor, spacing } from '@/config/theme';
import { exportEfficiencyProfilePdf } from '@/services/profile-export.service';
import { listUserFeedbackAudit } from '@/services/feedback.service';
import { getTeamEfficiency } from '@/services/processes.service';
import { useAuthStore, useCurrentUser, useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';
import { CATEGORY_LABELS, EfficiencyProfile, TaskCategory } from '@/types';

const IMPACT_LABELS = {
  neutral: 'Neutra (condizente com a nota geral)',
  positive: 'Impacto positivo',
  negative: 'Impacto negativo',
} as const;

const EMPTY_EFFICIENCY: Record<TaskCategory, number> = { active: 0, reactive: 0, preventive: 0 };

export default function ProfileScreen() {
  const user = useCurrentUser();
  const logout = useAuthStore((s) => s.logout);
  const version = useProcessesStore((state) => state.version);
  const [exporting, setExporting] = useState(false);

  const { data: efficiency = EMPTY_EFFICIENCY } = useAsyncData(
    () => (user ? getTeamEfficiency(user.id) : Promise.resolve(EMPTY_EFFICIENCY)),
    [user?.id, version],
  );
  const { data: auditRecords = [] } = useAsyncData(
    () => (user ? listUserFeedbackAudit(user.id) : Promise.resolve([])),
    [user?.id, version],
  );

  const profile: EfficiencyProfile | null = useMemo(() => {
    if (!user) return null;
    const auditCount = auditRecords.length;
    return {
      userId: user.id,
      activeEfficiency: efficiency.active,
      reactiveEfficiency: efficiency.reactive,
      preventiveEfficiency: efficiency.preventive,
      totalCompletedTasks: auditCount,
      isAvailable: auditCount >= 10,
      tasksRemaining: Math.max(0, 10 - auditCount),
      periodStart: 'Jan/2026',
      periodEnd: 'Jun/2026',
      updatedAt: new Date().toISOString(),
    };
  }, [user, efficiency, auditRecords]);

  if (!user || !profile) return null;

  const avg = Math.round(
    (profile.activeEfficiency + profile.reactiveEfficiency + profile.preventiveEfficiency) / 3,
  );
  const avgColor = getEfficiencyColor(avg);

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportEfficiencyProfilePdf({ user, profile });
    } finally {
      setExporting(false);
    }
  };

  const categories: Array<{ key: TaskCategory; value: number }> = [
    { key: 'active', value: profile.activeEfficiency },
    { key: 'reactive', value: profile.reactiveEfficiency },
    { key: 'preventive', value: profile.preventiveEfficiency },
  ];

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Card style={styles.headerCard}>
        <Avatar name={user.name} size="lg" />
        <View>
          <Text style={styles.name}>{user.name}</Text>
          <Text style={styles.role}>{user.jobTitle}</Text>
        </View>
      </Card>

      <Card style={{ ...styles.scoreCard, borderColor: `${avgColor}55` }}>
        <Text style={styles.scoreLabel}>EFICIÊNCIA GLOBAL</Text>
        <Text style={[styles.scoreValue, { color: avgColor }]}>{avg}%</Text>
        <Text style={styles.scoreHint}>
          Baseado em {profile.totalCompletedTasks} etapas avaliadas
        </Text>
      </Card>

      <Text style={styles.sectionTitle}>EFICIÊNCIA POR CATEGORIA</Text>
      {categories.map(({ key, value }) => (
        <Card key={key} style={styles.catCard}>
          <View style={styles.catHeader}>
            <Text style={styles.catName}>{CATEGORY_LABELS[key]}</Text>
            <Text style={[styles.catValue, { color: getEfficiencyColor(value) }]}>{value}%</Text>
          </View>
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                { width: `${Math.min(value, 100)}%`, backgroundColor: categoryColors[key] },
              ]}
            />
          </View>
        </Card>
      ))}

      {auditRecords.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>NOTAS DERIVADAS (AUDITORIA)</Text>
          {auditRecords.map((record) => (
            <Card key={record.id} style={styles.auditCard}>
              <View style={styles.auditHeader}>
                <Text style={styles.auditTitle}>{record.title}</Text>
                <CategoryTag category={record.category} />
              </View>
              <Text style={styles.auditScore}>Nota: {record.evaluationScore.toFixed(1)}/10</Text>
              {record.feedbackImpact && (
                <Text style={styles.auditMeta}>
                  Motivo: {IMPACT_LABELS[record.feedbackImpact]}
                </Text>
              )}
              {record.feedbackTimeFactor !== undefined && record.feedbackTimeFactor !== 0 && (
                <Text style={styles.auditMeta}>
                  Ajuste por tempo: {record.feedbackTimeFactor > 0 ? '+' : ''}
                  {record.feedbackTimeFactor.toFixed(2)} pts
                </Text>
              )}
              {record.feedbackComment && (
                <Text style={styles.auditComment}>{record.feedbackComment}</Text>
              )}
            </Card>
          ))}
        </>
      )}

      <Card>
        <View style={styles.exportHeader}>
          <MaterialCommunityIcons name="file-document-outline" size={20} color={colors.indigo} />
          <View>
            <Text style={styles.exportTitle}>Exportar Perfil de Eficiência</Text>
            <Text style={styles.exportSubtitle}>PDF portátil · Dados não sensíveis</Text>
          </View>
        </View>
        <Button mode="contained" onPress={handleExport} loading={exporting} icon="download">
          Gerar PDF Portátil
        </Button>
      </Card>

      <View style={styles.securityBanner}>
        <MaterialCommunityIcons name="shield-check-outline" size={14} color={colors.green} />
        <Text style={styles.securityText}>
          Exportação exclusiva do usuário · Sem avaliações internas do gestor
        </Text>
      </View>

      <Button mode="outlined" onPress={logout} textColor={colors.red}>
        Sair da conta
      </Button>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  headerCard: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  name: { fontSize: 20, fontWeight: '700', color: colors.nearBlack },
  role: { fontSize: 12, color: colors.darkGray, marginTop: 2 },
  scoreCard: { alignItems: 'center', borderWidth: 1.5 },
  scoreLabel: { fontSize: 10, color: colors.muted, letterSpacing: 1 },
  scoreValue: { fontSize: 56, fontWeight: '700', lineHeight: 60 },
  scoreHint: { fontSize: 12, color: colors.darkGray, marginTop: 4 },
  sectionTitle: { fontSize: 11, fontWeight: '700', color: colors.muted, letterSpacing: 1 },
  catCard: { gap: 8 },
  catHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  catName: { fontSize: 14, fontWeight: '600', color: colors.nearBlack },
  catValue: { fontSize: 22, fontWeight: '700' },
  track: { height: 8, borderRadius: 999, backgroundColor: colors.lightGray, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999 },
  auditCard: { gap: 4 },
  auditHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  auditTitle: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.nearBlack },
  auditScore: { fontSize: 12, fontWeight: '700', color: colors.indigo },
  auditMeta: { fontSize: 11, color: colors.darkGray },
  auditComment: { fontSize: 11, color: colors.muted, fontStyle: 'italic', marginTop: 4 },
  exportHeader: { flexDirection: 'row', gap: 12, marginBottom: 12, alignItems: 'center' },
  exportTitle: { fontSize: 14, fontWeight: '600', color: colors.nearBlack },
  exportSubtitle: { fontSize: 11, color: colors.darkGray },
  securityBanner: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: `${colors.green}12`,
    borderWidth: 1,
    borderColor: `${colors.green}30`,
    alignItems: 'center',
  },
  securityText: { flex: 1, fontSize: 10, color: colors.green, lineHeight: 14 },
});
