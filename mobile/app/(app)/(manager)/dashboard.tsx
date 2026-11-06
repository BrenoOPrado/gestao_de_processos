import React, { useMemo } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Avatar } from '@/components/ui/Avatar';
import { CapacityBar } from '@/components/ui/CapacityBar';
import { EfficiencyCharts } from '@/components/dashboard/EfficiencyCharts';
import { calculateCapacityPercentage } from '@/domain/workload-engine';
import { listTeam } from '@/services/processes.service';
import { useCurrentUser, useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';
import { useAppTheme } from '@/theme';
import { formatDashboardStamp, greetingKey, useI18n } from '@/i18n';

export default function DashboardScreen() {
  const { colors, styles: __appStyles, getCapacityColor } = useAppTheme();
  const styles = __appStyles.managerDashboardStyles;
  const { t } = useI18n();
  const user = useCurrentUser();
  const version = useProcessesStore((state) => state.version);
  const { data: team = [] } = useAsyncData(() => listTeam(), [version]);
  const employees = useMemo(() => team.filter((member) => member.role === 'employee'), [team]);
  const statusTeam = useMemo(() => team.filter((member) => member.id !== user?.id), [team, user?.id]);
  const stamp = useMemo(() => formatDashboardStamp(t), [t]);
  const greeting = t(greetingKey(), { name: user?.name.split(' ')[0] ?? '' });

  const { avgCap, overloaded, warning } = useMemo(() => {
    const capacities = employees.map((member) =>
      calculateCapacityPercentage(member.currentLoadHours, member.maxCapacityHours),
    );
    return {
      avgCap: capacities.length
        ? Math.round(capacities.reduce((a, b) => a + b, 0) / capacities.length)
        : 0,
      overloaded: capacities.filter((p) => p >= 95).length,
      warning: capacities.filter((p) => p >= 75 && p < 95).length,
    };
  }, [employees]);

  const kpis = useMemo(
    () => [
      { label: t('dashboard.avgLoad'), value: `${avgCap}%`, color: getCapacityColor(avgCap), icon: 'pulse' as const },
      { label: t('dashboard.overloaded'), value: String(overloaded), color: colors.red, icon: 'alert-outline' as const },
      { label: t('dashboard.warning'), value: String(warning), color: colors.gold, icon: 'lock-outline' as const },
      { label: t('dashboard.collaborators'), value: String(employees.length), color: colors.indigo, icon: 'account-group-outline' as const },
    ],
    [t, avgCap, overloaded, warning, employees.length, getCapacityColor, colors.red, colors.gold, colors.indigo],
  );

  return (
    <ScrollView style={__appStyles.screenFill} contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.date}>{stamp}</Text>
        <Text style={styles.greeting}>{greeting}</Text>
        <Text style={styles.role}>{user?.jobTitle}</Text>
      </View>

      <View style={styles.kpiGrid}>
        {kpis.map((kpi) => (
          <Card key={kpi.label} style={styles.kpiCard}>
            <View style={styles.kpiHeader}>
              <MaterialCommunityIcons name={kpi.icon} size={12} color={kpi.color} />
              <Text style={[styles.kpiLabel, { color: kpi.color }]}>{kpi.label}</Text>
            </View>
            <Text style={[styles.kpiValue, { color: kpi.color }]}>{kpi.value}</Text>
          </Card>
        ))}
      </View>

      <View>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{t('dashboard.teamStatus')}</Text>
          <Pressable onPress={() => router.navigate('/(app)/(manager)/workload')}>
            <Text style={styles.link}>{t('dashboard.loadEngine')}</Text>
          </Pressable>
        </View>

        {statusTeam.length === 0 ? (
          <EmptyState
            icon="account-group-outline"
            title={t('dashboard.emptyTitle')}
            text={t('dashboard.emptyHint')}
          >
            <Pressable onPress={() => router.navigate('/(app)/(manager)/team')} style={styles.link}>
              <Text style={styles.link}>{t('dashboard.inviteNow')}</Text>
            </Pressable>
          </EmptyState>
        ) : null}
        {statusTeam.map((member, index) => {
          const pct = calculateCapacityPercentage(member.currentLoadHours, member.maxCapacityHours);
          return (
            <Card key={member.id} style={styles.memberCard}>
              <View style={styles.memberRow}>
                <Avatar name={member.name} colorIndex={index} size="sm" />
                <View style={styles.memberInfo}>
                  <View style={styles.memberTop}>
                    <Text style={styles.memberName}>{member.name}</Text>
                    {pct >= 95 && <MaterialCommunityIcons name="lock-outline" size={12} color={colors.red} />}
                  </View>
                  <CapacityBar percentage={pct} compact />
                </View>
              </View>
            </Card>
          );
        })}
      </View>

      <EfficiencyCharts />
    </ScrollView>
  );
}
