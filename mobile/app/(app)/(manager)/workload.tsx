import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { CapacityBar } from '@/components/ui/CapacityBar';
import { CollaboratorWorkloadModal } from '@/components/process/CollaboratorWorkloadModal';
import { colors, spacing } from '@/config/theme';
import { calculateCapacityPercentage } from '@/domain/workload-engine';
import { listDemoTeam, getUserWorkloadByProcess } from '@/services/processes.service';
import { useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';
import type { User } from '@/types';

export default function WorkloadScreen() {
  const version = useProcessesStore((state) => state.version);
  const { data: team = [] } = useAsyncData(() => listDemoTeam(), [version]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedColorIndex, setSelectedColorIndex] = useState(0);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.title}>Motor de Sobrecarga</Text>
        <Text style={styles.subtitle}>
          Capacidade semanal de 40h · toque no colaborador para ver processos e etapas
        </Text>
      </View>

      <View style={styles.legend}>
        {[
          [colors.green, 'Disponível (<75%)'],
          [colors.gold, 'Alerta (75–94%)'],
          [colors.red, 'Bloqueado (≥95%)'],
        ].map(([color, label]) => (
          <View key={label} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: color as string }]} />
            <Text style={styles.legendText}>{label}</Text>
          </View>
        ))}
      </View>

      {team.map((member, index) => (
        <WorkloadMemberCard
          key={member.id}
          member={member}
          index={index}
          version={version}
          onPress={() => {
            setSelectedId(member.id);
            setSelectedColorIndex(index);
          }}
        />
      ))}

      <CollaboratorWorkloadModal
        userId={selectedId}
        colorIndex={selectedColorIndex}
        visible={Boolean(selectedId)}
        onDismiss={() => setSelectedId(null)}
      />
    </ScrollView>
  );
}

function WorkloadMemberCard({
  member,
  index,
  version,
  onPress,
}: {
  member: User;
  index: number;
  version: number;
  onPress: () => void;
}) {
  const pct = calculateCapacityPercentage(member.currentLoadHours, member.maxCapacityHours);
  const blocked = pct >= 95;
  const warning = pct >= 75 && pct < 95;
  const { data: processLoads = [] } = useAsyncData(
    () => getUserWorkloadByProcess(member.id),
    [member.id, version],
  );
  const totalSteps = processLoads.reduce((s, p) => s + p.stepCount, 0);

  return (
    <Pressable onPress={onPress}>
      <Card
        style={[
          styles.memberCard,
          blocked && styles.memberCardBlocked,
          warning && styles.memberCardWarning,
        ]}
      >
        <View style={styles.memberHeader}>
          <Avatar name={member.name} colorIndex={index} />
          <View style={styles.memberInfo}>
            <View style={styles.memberTop}>
              <Text style={styles.memberName}>{member.name}</Text>
              {blocked && (
                <View style={styles.blockedBadge}>
                  <MaterialCommunityIcons name="lock-outline" size={10} color={colors.red} />
                  <Text style={styles.blockedText}>BLOQUEADO</Text>
                </View>
              )}
              {warning && !blocked && (
                <View style={styles.warningBadge}>
                  <MaterialCommunityIcons name="alert-outline" size={10} color={colors.gold} />
                  <Text style={styles.warningText}>ALERTA</Text>
                </View>
              )}
            </View>
            <Text style={styles.role}>{member.jobTitle}</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={20} color={colors.muted} />
        </View>

        <CapacityBar percentage={pct} />
        <Text style={styles.loadSummary}>
          {member.currentLoadHours}h efetivas / 40h semanais · {processLoads.length} processo
          {processLoads.length === 1 ? '' : 's'} · {totalSteps} etapa{totalSteps === 1 ? '' : 's'}
        </Text>
        {processLoads.length > 0 && (
          <View style={styles.processLoads}>
            {processLoads.slice(0, 3).map((load) => (
              <View key={load.processId} style={styles.processLoadRow}>
                <Text style={styles.processLoadTitle} numberOfLines={1}>
                  {load.processTitle}
                </Text>
                <Text style={styles.processLoadHours}>
                  {load.stepCount} etapa{load.stepCount === 1 ? '' : 's'} · {load.weightedHours}h
                </Text>
              </View>
            ))}
            {processLoads.length > 3 && (
              <Text style={styles.moreProcesses}>+{processLoads.length - 3} processo(s)</Text>
            )}
          </View>
        )}

        <Text style={styles.viewHint}>Ver processos e etapas atribuídas</Text>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  title: { fontSize: 24, fontWeight: '700', color: colors.nearBlack },
  subtitle: { fontSize: 12, color: colors.darkGray, marginTop: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 10, color: colors.darkGray },
  memberCard: { gap: 12 },
  memberCardBlocked: { borderColor: `${colors.red}88`, borderWidth: 1.5 },
  memberCardWarning: { borderColor: `${colors.gold}88`, borderWidth: 1.5 },
  memberHeader: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  memberInfo: { flex: 1 },
  memberTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  memberName: { fontSize: 15, fontWeight: '600', color: colors.nearBlack, flex: 1 },
  role: { fontSize: 11, color: colors.darkGray, marginTop: 2 },
  loadSummary: { fontSize: 11, color: colors.muted },
  processLoads: { gap: 4 },
  processLoadRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  processLoadTitle: { flex: 1, fontSize: 11, color: colors.darkGray },
  processLoadHours: { fontSize: 11, fontWeight: '600', color: colors.indigo },
  moreProcesses: { fontSize: 10, color: colors.muted, fontStyle: 'italic' },
  blockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: `${colors.red}18`,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: `${colors.red}44`,
  },
  blockedText: { fontSize: 9, color: colors.red, fontWeight: '700' },
  warningBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: `${colors.gold}18`,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: `${colors.gold}44`,
  },
  warningText: { fontSize: 9, color: colors.gold, fontWeight: '700' },
  viewHint: { fontSize: 11, color: colors.indigo, fontWeight: '600' },
});
