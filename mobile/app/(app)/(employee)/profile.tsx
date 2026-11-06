import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, Alert, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Button } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { BackButton } from '@/components/layout/BackButton';
import { employeeHomeHref } from '@/navigation/safe-back';
import { Avatar } from '@/components/ui/Avatar';
import { exportEfficiencyProfilePdf } from '@/services/profile-export.service';
import { listUserFeedbackAudit } from '@/services/feedback.service';
import { getTeamEfficiency, listRelatedProcessesForUser } from '@/services/processes.service';
import { useCurrentUser, useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';
import { useAppTheme } from '@/theme';
import {
  countLabel,
  translateKnownError,
  useI18n,
} from '@/i18n';
import {
  EfficiencyProfile,
  EMPTY_CATEGORY_EFFICIENCY,
  IndividualProcessRecord,
  ProcessWithSteps,
  TaskCategory,
  averageCategoryEfficiency,
  getEfficiencyPresentation,
} from '@/types';

const IMPACT_KEYS = {
  neutral: 'profile.impactNeutral',
  positive: 'profile.impactPositive',
  negative: 'profile.impactNegative',
} as const;

function impactLabel(t: (key: string) => string, impact: keyof typeof IMPACT_KEYS): string {
  return t(IMPACT_KEYS[impact]);
}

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

function buildMotive(records: IndividualProcessRecord[], t: (key: string) => string): string {
  const comments = records
    .map((record) => record.feedbackComment?.trim())
    .filter((comment): comment is string => Boolean(comment));
  if (comments.length > 0) {
    return [...new Set(comments)].join(' · ');
  }

  const impacts = records
    .map((record) => record.feedbackImpact)
    .filter((impact): impact is NonNullable<typeof impact> => Boolean(impact));
  if (impacts.length === 0) return t('profile.noJustification');

  const unique = [...new Set(impacts)];
  return unique.map((impact) => impactLabel(t, impact)).join(' · ');
}

function buildProcessHistory(
  records: IndividualProcessRecord[],
  processes: ProcessWithSteps[],
  t: (key: string) => string,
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
        motive: buildMotive(items, t),
        completedAt: items.reduce(
          (latest, item) => (item.completedAt > latest ? item.completedAt : latest),
          items[0].completedAt,
        ),
      };
    })
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
}

export default function ProfileScreen() {
  const { colors, styles: __appStyles, categoryColors } = useAppTheme();
  const styles = __appStyles.profileScreenStyles;
  const { t, language } = useI18n();
  const user = useCurrentUser();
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
    () => (user ? listRelatedProcessesForUser(user.id) : Promise.resolve([])),
    [user?.id, version],
  );

  const historyByCategory = useMemo(() => {
    const items = buildProcessHistory(auditRecords, allProcesses, t);
    return {
      active: items.filter((item) => item.category === 'active'),
      reactive: items.filter((item) => item.category === 'reactive'),
      preventive: items.filter((item) => item.category === 'preventive'),
    };
  }, [auditRecords, allProcesses, t]);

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

  const categories: Array<{ key: TaskCategory; value: number }> = [
    { key: 'active', value: profile.activeEfficiency },
    { key: 'reactive', value: profile.reactiveEfficiency },
    { key: 'preventive', value: profile.preventiveEfficiency },
  ];

  const toggleHistory = (key: TaskCategory) => {
    setOpenHistory((current) => ({ ...current, [key]: !current[key] }));
  };

  return (
    <ScrollView style={__appStyles.screenFill} contentContainerStyle={styles.content}>
      <BackButton onPress={() => router.navigate(employeeHomeHref())} />
      <Card style={styles.headerCard}>
        <Avatar name={user.name} size="lg" />
        <View>
          <Text style={styles.name}>{user.name}</Text>
          <Text style={styles.role}>{user.jobTitle}</Text>
        </View>
      </Card>

      <Card style={[styles.scoreCard, { borderColor: `${avgBand.color}55` }]}>
        <Text style={styles.scoreLabel}>{t('profile.globalLabel')}</Text>
        <Text style={[styles.scoreValue, { color: avgBand.color }]}>{t(`domain.efficiency.${avgBand.band}`)}</Text>
        <Text style={styles.scoreHint}>
          {t('profile.basedOn', { count: profile.totalCompletedTasks })}
        </Text>
      </Card>

      <Text style={styles.sectionTitle}>{t('profile.byCategory')}</Text>
      {categories.map(({ key, value }) => {
        const band = getEfficiencyPresentation(value);
        return (
          <Card key={key} style={[styles.catCard, { borderColor: `${band.color}44` }]}>
            <View style={styles.catHeader}>
              <Text style={styles.catName}>{t(`domain.category.${key}`)}</Text>
              <Text style={[styles.catValue, { color: band.color }]}>{t(`domain.efficiency.${band.band}`)}</Text>
            </View>
          </Card>
        );
      })}

      <Text style={styles.sectionTitle}>{t('profile.history')}</Text>
      {HISTORY_CATEGORIES.map((key) => {
        const items = historyByCategory[key];
        const open = openHistory[key];
        const color = categoryColors[key];
        return (
          <View key={key} style={styles.historyGroup}>
            <Pressable onPress={() => toggleHistory(key)} style={styles.historyToggle}>
              <View style={[styles.historyDot, { backgroundColor: color }]} />
              <View style={styles.historyToggleCopy}>
                <Text style={styles.historyToggleTitle}>{t(`domain.category.${key}`)}</Text>
                <Text style={styles.historyToggleHint}>
                  {countLabel(t, 'counts.processOne', 'counts.processMany', items.length)}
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
                    {t('profile.emptyCategory')}
                  </Text>
                </Card>
              ) : (
                items.map((item) => (
                  <Card key={item.processId} style={styles.historyCard}>
                    <Text style={styles.historyProcessTitle}>{item.title}</Text>
                    <Text style={styles.historyProcessMeta}>
                      {t('profile.stepsRatio', { acted: item.actedSteps, total: item.totalSteps })}
                    </Text>
                    <Text style={[styles.historyProcessScore, { color }]}>
                      {t('profile.score', { score: item.score.toFixed(1) })}
                    </Text>
                    <Text style={styles.historyProcessMotive}>{t('profile.motive', { text: item.motive })}</Text>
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
            <Text style={styles.exportTitle}>{t('export.title')}</Text>
            <Text style={styles.exportSubtitle}>{t('profile.exportSubtitle')}</Text>
          </View>
        </View>
        <Button mode="contained" onPress={handleExport} loading={exporting} icon="download">
          {t('profile.generatePdf')}
        </Button>
      </Card>

      <View style={styles.securityBanner}>
        <MaterialCommunityIcons name="shield-check-outline" size={14} color={colors.green} />
        <Text style={styles.securityText}>
          {t('profile.exportSecurity')}
        </Text>
      </View>
    </ScrollView>
  );
}
