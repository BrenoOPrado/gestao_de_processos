import React from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { CapacityBar } from '@/components/ui/CapacityBar';
import { EfficiencyCharts } from '@/components/dashboard/EfficiencyCharts';
import { calculateCapacityPercentage } from '@/domain/workload-engine';
import { listDemoTeam } from '@/services/processes.service';
import { useCurrentUser, useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';
import { useAppTheme } from '@/theme';

export default function DashboardScreen() {
  const { colors, styles: __appStyles, getCapacityColor } = useAppTheme();
  const styles = __appStyles.managerDashboardStyles;
  const user = useCurrentUser();
  const version = useProcessesStore((state) => state.version);
  const { data: team = [] } = useAsyncData(() => listDemoTeam(), [version]);
  const employees = team.filter((member) => member.role === 'employee');
  const statusTeam = team.filter((member) => member.id !== user?.id);

  const capacities = employees.map((member) =>
    calculateCapacityPercentage(member.currentLoadHours, member.maxCapacityHours),
  );
  const avgCap = capacities.length
    ? Math.round(capacities.reduce((a, b) => a + b, 0) / capacities.length)
    : 0;
  const overloaded = capacities.filter((p) => p >= 95).length;
  const warning = capacities.filter((p) => p >= 75 && p < 95).length;

  const kpis = [
    { label: 'Carga Média', value: `${avgCap}%`, color: getCapacityColor(avgCap), icon: 'pulse' as const },
    { label: 'Sobrecarregados', value: String(overloaded), color: colors.red, icon: 'alert-outline' as const },
    { label: 'Em Alerta', value: String(warning), color: colors.gold, icon: 'lock-outline' as const },
    { label: 'Colaboradores', value: String(employees.length), color: colors.indigo, icon: 'account-group-outline' as const },
  ];

  return (
    <ScrollView style={__appStyles.screenFill} contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.date}>SEG, 30 JUN 2026 · 09:41</Text>
        <Text style={styles.greeting}>Bom dia, {user?.name.split(' ')[0]}</Text>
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
          <Text style={styles.sectionTitle}>STATUS DA EQUIPE</Text>
          <Pressable onPress={() => router.push('/(app)/(manager)/workload')}>
            <Text style={styles.link}>Motor de carga →</Text>
          </Pressable>
        </View>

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
