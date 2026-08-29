import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, Alert, Pressable } from 'react-native';
import { Button, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { colors, categoryColors } from '@/config/theme';
import { profileScreenStyles as styles } from '@/config/styles';
import { exportEfficiencyProfilePdf } from '@/services/profile-export.service';
import { listUserFeedbackAudit } from '@/services/feedback.service';
import { getTeamEfficiency, listProcessesWithProgress, listRelatedProcessesForUser } from '@/services/processes.service';
import { useAuthStore, useCurrentUser, useCurrentOrganization, useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';
import { api } from '@/services/api';
import {
  CATEGORY_LABELS,
  EfficiencyProfile,
  EMPTY_CATEGORY_EFFICIENCY,
  IndividualProcessRecord,
  ProcessWithSteps,
  TaskCategory,
  averageCategoryEfficiency,
  canEditOrganizationEffortUnit,
  getEfficiencyPresentation,
  normalizeEffortUnitLabel,
} from '@/types';

const IMPACT_LABELS = {
  neutral: 'Condizente com a nota geral',
  positive: 'Impacto positivo',
  negative: 'Impacto negativo',
} as const;

const HISTORY_CATEGORIES: TaskCategory[] = ['active', 'reactive', 'preventive'];

interface ProcessHistoryItem {
  processId: string;
  category: TaskCategory;
  title: string;
  actedSteps: number;
  totalSteps: number;
  score: number;
  motive: string;
  completedAt: string;
}

function averageScore(records: IndividualProcessRecord[]): number {
  const weighted = records.filter((record) => record.estimatedHours > 0);
  const source = weighted.length > 0 ? weighted : records;
  const totalWeight = source.reduce(
    (sum, record) => sum + (weighted.length > 0 ? record.estimatedHours : 1),
    0,
  );
  if (totalWeight <= 0) return 0;
  const total = source.reduce(
    (sum, record) =>
      sum + record.evaluationScore * (weighted.length > 0 ? record.estimatedHours : 1),
    0,
  );
  return total / totalWeight;
}

function buildMotive(records: IndividualProcessRecord[]): string {
  const comments = records
    .map((record) => record.feedbackComment?.trim())
    .filter((comment): comment is string => Boolean(comment));
  if (comments.length > 0) {
    return [...new Set(comments)].join(' · ');
  }

  const impacts = records
    .map((record) => record.feedbackImpact)
    .filter((impact): impact is NonNullable<typeof impact> => Boolean(impact));
  if (impacts.length === 0) return 'Sem justificativa registrada';

  const unique = [...new Set(impacts)];
  return unique.map((impact) => IMPACT_LABELS[impact]).join(' · ');
}

function buildProcessHistory(
  records: IndividualProcessRecord[],
  processes: ProcessWithSteps[],
): ProcessHistoryItem[] {
  const processById = Object.fromEntries(processes.map((process) => [process.id, process]));
  const grouped = new Map<string, IndividualProcessRecord[]>();

  records.forEach((record) => {
    const current = grouped.get(record.processId) ?? [];
    current.push(record);
    grouped.set(record.processId, current);
  });

  return [...grouped.entries()]
    .map(([processId, items]) => {
      const process = processById[processId];
      const actedSteps = new Set(items.map((item) => item.stepId)).size;
      return {
        processId,
        category: items[0].category,
        title: process?.title ?? items[0].title,
        actedSteps,
        totalSteps: process?.steps.length ?? actedSteps,
        score: averageScore(items),
        motive: buildMotive(items),
        completedAt: items.reduce(
          (latest, item) => (item.completedAt > latest ? item.completedAt : latest),
          items[0].completedAt,
        ),
      };
    })
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
}

export default function ProfileScreen() {
  const user = useCurrentUser();
  const organization = useCurrentOrganization();
  const logout = useAuthStore((s) => s.logout);
  const refreshUser = useAuthStore((s) => s.refreshUser);
  const version = useProcessesStore((state) => state.version);
  const [exporting, setExporting] = useState(false);
  const [openHistory, setOpenHistory] = useState<Record<TaskCategory, boolean>>({
    active: false,
    reactive: false,
    preventive: false,
  });

  const { data: efficiency = EMPTY_CATEGORY_EFFICIENCY } = useAsyncData(
    () => (user ? getTeamEfficiency(user.id) : Promise.resolve(EMPTY_CATEGORY_EFFICIENCY)),
    [user?.id, version],
  );
  const { data: auditRecords = [] } = useAsyncData(
    () => (user ? listUserFeedbackAudit(user.id) : Promise.resolve([])),
    [user?.id, version],
  );
  const { data: allProcesses = [] } = useAsyncData(
    () => {
      if (!user) return Promise.resolve([]);
      return user.role === 'manager'
        ? listProcessesWithProgress()
        : listRelatedProcessesForUser(user.id);
    },
    [user?.id, user?.role, version],
  );

  const historyByCategory = useMemo(() => {
    const items = buildProcessHistory(auditRecords, allProcesses);
    return {
      active: items.filter((item) => item.category === 'active'),
      reactive: items.filter((item) => item.category === 'reactive'),
      preventive: items.filter((item) => item.category === 'preventive'),
    };
  }, [auditRecords, allProcesses]);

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

  const avg = averageCategoryEfficiency({
    active: profile.activeEfficiency,
    reactive: profile.reactiveEfficiency,
    preventive: profile.preventiveEfficiency,
  });
  const avgBand = getEfficiencyPresentation(avg);

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportEfficiencyProfilePdf({ user, profile });
    } catch (error) {
      Alert.alert(
        'Não foi possível gerar o PDF',
        error instanceof Error ? error.message : 'Tente novamente em instantes.',
      );
    } finally {
      setExporting(false);
    }
  };

  const categories: Array<{ key: TaskCategory; value: number }> = [
    { key: 'active', value: profile.activeEfficiency },
    { key: 'reactive', value: profile.reactiveEfficiency },
    { key: 'preventive', value: profile.preventiveEfficiency },
  ];

  const toggleHistory = (key: TaskCategory) => {
    setOpenHistory((current) => ({ ...current, [key]: !current[key] }));
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Card style={styles.headerCard}>
        <Avatar name={user.name} size="lg" />
        <View>
          <Text style={styles.name}>{user.name}</Text>
          <Text style={styles.role}>{user.jobTitle}</Text>
        </View>
      </Card>

      {organization ? (
        <EffortUnitSettings
          canEdit={canEditOrganizationEffortUnit(user, organization)}
          currentLabel={normalizeEffortUnitLabel(organization.effortUnitLabel)}
          onSaved={refreshUser}
        />
      ) : null}

      <Card style={[styles.scoreCard, { borderColor: `${avgBand.color}55` }]}>
        <Text style={styles.scoreLabel}>EFICIÊNCIA GLOBAL</Text>
        <Text style={[styles.scoreValue, { color: avgBand.color }]}>{avgBand.label}</Text>
        <Text style={styles.scoreHint}>
          Baseado em {profile.totalCompletedTasks} etapas avaliadas
        </Text>
      </Card>

      <Text style={styles.sectionTitle}>EFICIÊNCIA POR CATEGORIA</Text>
      {categories.map(({ key, value }) => {
        const band = getEfficiencyPresentation(value);
        return (
          <Card key={key} style={[styles.catCard, { borderColor: `${band.color}44` }]}>
            <View style={styles.catHeader}>
              <Text style={styles.catName}>{CATEGORY_LABELS[key]}</Text>
              <Text style={[styles.catValue, { color: band.color }]}>{band.label}</Text>
            </View>
          </Card>
        );
      })}

      <Text style={styles.sectionTitle}>HISTÓRICO</Text>
      {HISTORY_CATEGORIES.map((key) => {
        const items = historyByCategory[key];
        const open = openHistory[key];
        const color = categoryColors[key];
        return (
          <View key={key} style={styles.historyGroup}>
            <Pressable onPress={() => toggleHistory(key)} style={styles.historyToggle}>
              <View style={[styles.historyDot, { backgroundColor: color }]} />
              <View style={styles.historyToggleCopy}>
                <Text style={styles.historyToggleTitle}>{CATEGORY_LABELS[key]}</Text>
                <Text style={styles.historyToggleHint}>
                  {items.length} processo{items.length === 1 ? '' : 's'}
                </Text>
              </View>
              <MaterialCommunityIcons
                name={open ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={colors.muted}
              />
            </Pressable>

            {open &&
              (items.length === 0 ? (
                <Card style={styles.historyEmptyCard}>
                  <Text style={styles.historyEmptyText}>
                    Nenhum processo avaliado nesta categoria.
                  </Text>
                </Card>
              ) : (
                items.map((item) => (
                  <Card key={item.processId} style={styles.historyCard}>
                    <Text style={styles.historyProcessTitle}>{item.title}</Text>
                    <Text style={styles.historyProcessMeta}>
                      {item.actedSteps}/{item.totalSteps} etapas
                    </Text>
                    <Text style={[styles.historyProcessScore, { color }]}>
                      Nota: {item.score.toFixed(1)}/10
                    </Text>
                    <Text style={styles.historyProcessMotive}>Motivo: {item.motive}</Text>
                  </Card>
                ))
              ))}
          </View>
        );
      })}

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

function EffortUnitSettings({
  canEdit,
  currentLabel,
  onSaved,
}: {
  canEdit: boolean;
  currentLabel: string;
  onSaved: () => Promise<void>;
}) {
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
    <Card style={styles.effortCard}>
      <Text style={styles.effortTitle}>Unidade de esforço</Text>
      <Text style={styles.effortHint}>
        Os números das etapas (estimativa, realizado e carga) usam este texto ao lado. Exemplos: h,
        min, cliques, atendimentos.
      </Text>
      {canEdit ? (
        <>
          <TextInput
            label="Como chamar o número"
            value={label}
            onChangeText={setLabel}
            mode="outlined"
            dense
            maxLength={24}
            placeholder="h, min, cliques..."
          />
          {error ? <Text style={styles.effortError}>{error}</Text> : null}
          <Button mode="contained" onPress={handleSave} loading={saving} disabled={saving}>
            Confirmar
          </Button>
        </>
      ) : (
        <Text style={styles.effortReadonly}>
          Esta organização mede em <Text style={styles.effortReadonlyValue}>{currentLabel}</Text>.
          Só o gestor que criou a organização pode alterar.
        </Text>
      )}
    </Card>
  );
}
