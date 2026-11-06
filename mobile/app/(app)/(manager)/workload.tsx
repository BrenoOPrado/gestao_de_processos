import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Avatar } from '@/components/ui/Avatar';
import { CapacityBar } from '@/components/ui/CapacityBar';
import { CollaboratorWorkloadModal } from '@/components/process/CollaboratorWorkloadModal';
import { spacing } from '@/config/theme';
import { calculateCapacityPercentage } from '@/domain/workload-engine';
import { listTeam, getUserWorkloadByProcess } from '@/services/processes.service';
import { useCurrentUser, useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';
import { useEffortUnit } from '@/hooks/useEffortUnit';
import type { User } from '@/types';
import { useAppTheme } from '@/theme';
import { countLabel, useI18n } from '@/i18n';

export default function WorkloadScreen() {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.managerWorkloadStyles;
  const { t } = useI18n();
  const user = useCurrentUser();
  const version = useProcessesStore((state) => state.version);
  const effort = useEffortUnit();
  const { data: team = [] } = useAsyncData(() => listTeam(), [version]);
  const visibleTeam = team.filter((member) => member.id !== user?.id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedColorIndex, setSelectedColorIndex] = useState(0);

  return (
    <ScrollView style={__appStyles.screenFill} contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.title}>{t('workload.title')}</Text>
        <Text style={styles.subtitle}>
          {t('workload.subtitle')}
        </Text>
      </View>

      <View style={styles.legend}>
        {[
          [colors.green, t('workload.available')],
          [colors.gold, t('workload.warning')],
          [colors.red, t('workload.overload')],
        ].map(([color, label]) => (
          <View key={label} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: color as string }]} />
            <Text style={styles.legendText}>{label}</Text>
          </View>
        ))}
      </View>

      {visibleTeam.length === 0 ? (
        <EmptyState
          icon="account-group-outline"
          title={t('workload.emptyTeamTitle')}
          text={t('workload.emptyTeamHint')}
        />
      ) : null}
      {visibleTeam.map((member, index) => (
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
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.managerWorkloadStyles;
  const { t } = useI18n();
  const effort = useEffortUnit();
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
                  <Text style={styles.blockedText}>{t('workload.overloadBadge')}</Text>
                </View>
              )}
              {warning && !blocked && (
                <View style={styles.warningBadge}>
                  <MaterialCommunityIcons name="alert-outline" size={10} color={colors.gold} />
                  <Text style={styles.warningText}>{t('workload.warningBadge')}</Text>
                </View>
              )}
            </View>
            <Text style={styles.role}>{member.jobTitle}</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={20} color={colors.muted} />
        </View>

        <CapacityBar percentage={pct} />
        <Text style={styles.loadSummary}>
          {t('workload.summary', {
            load: effort.format(member.currentLoadHours),
            capacity: effort.formatCapacity(member.maxCapacityHours, member.capacityPeriod),
            processes: countLabel(t, 'counts.processOne', 'counts.processMany', processLoads.length),
            steps: countLabel(t, 'counts.stepOne', 'counts.stepMany', totalSteps),
          })}
        </Text>
        {processLoads.length > 0 && (
          <View style={styles.processLoads}>
            {processLoads.slice(0, 3).map((load) => (
              <View key={load.processId} style={styles.processLoadRow}>
                <Text style={styles.processLoadTitle} numberOfLines={1}>
                  {load.processTitle}
                </Text>
                <Text style={styles.processLoadHours}>
                  {countLabel(t, 'counts.stepOne', 'counts.stepMany', load.stepCount)} · {effort.format(load.weightedHours)}
                </Text>
              </View>
            ))}
            {processLoads.length > 3 && (
              <Text style={styles.moreProcesses}>{t('counts.processExtra', { count: processLoads.length - 3 })}</Text>
            )}
          </View>
        )}

        <Text style={styles.viewHint}>{t('workload.viewHint')}</Text>
      </Card>
    </Pressable>
  );
}
