import React from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { Modal, Portal, Button } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { CapacityBar } from '@/components/ui/CapacityBar';
import { calculateCapacityPercentage } from '@/domain/workload-engine';
import { useAppTheme } from '@/theme';
import {
  getUserWorkloadDetail,
  listAvailableTeamMembers,
  listTeam,
} from '@/services/processes.service';
import { useProcessDistributionStore } from '@/stores/process-distribution.store';
import { useAsyncData } from '@/hooks/useApi';
import { useEffortUnit } from '@/hooks/useEffortUnit';
import { countLabel, statusLabel, useI18n } from '@/i18n';

interface CollaboratorWorkloadModalProps {
  userId: string | null;
  colorIndex?: number;
  visible: boolean;
  onDismiss: () => void;
}

export function CollaboratorWorkloadModal({
  userId,
  colorIndex = 0,
  visible,
  onDismiss,
}: CollaboratorWorkloadModalProps) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.collaboratorWorkloadModalStyles;
  const { t } = useI18n();
  const effort = useEffortUnit();
  const requestOpenProcess = useProcessDistributionStore((state) => state.requestOpenProcess);
  const { data: team = [] } = useAsyncData(() => listTeam(), [userId]);

  const member = team.find((item) => item.id === userId);

  const capacityPct = member
    ? calculateCapacityPercentage(member.currentLoadHours, member.maxCapacityHours)
    : 0;
  const isOverloaded = capacityPct >= 95;
  const isWarning = capacityPct >= 75 && capacityPct < 95;

  const { data: workloadByProcess = [] } = useAsyncData(
    () => (userId ? getUserWorkloadDetail(userId) : Promise.resolve([])),
    [userId],
  );

  const { data: availableHelpers = [] } = useAsyncData(
    () => (userId ? listAvailableTeamMembers(userId) : Promise.resolve([])),
    [userId],
  );

  if (!member) return null;

  const handleOpenProcess = (processId: string) => {
    onDismiss();
    requestOpenProcess(processId);
    router.navigate('/(app)/(manager)/processes');
  };

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.modal}>
        <View style={styles.header}>
          <Avatar name={member.name} colorIndex={colorIndex} />
          <View style={styles.headerInfo}>
            <Text style={styles.name}>{member.name}</Text>
            <Text style={styles.role}>{member.jobTitle}</Text>
          </View>
          {(isOverloaded || isWarning) && (
            <View style={[styles.statusBadge, isOverloaded && styles.statusBadgeCritical]}>
              <MaterialCommunityIcons
                name={isOverloaded ? 'lock-outline' : 'alert-outline'}
                size={12}
                color={isOverloaded ? colors.red : colors.gold}
              />
              <Text style={[styles.statusBadgeText, isOverloaded && styles.statusBadgeTextCritical]}>
                {isOverloaded ? t('workload.overloadBadge') : t('workload.warningBadge')}
              </Text>
            </View>
          )}
        </View>

        <CapacityBar percentage={capacityPct} />
        <Text style={styles.loadSummary}>
          {effort.format(member.currentLoadHours)} {t('effort.effective')} /{' '}
          {effort.formatCapacity(member.maxCapacityHours, member.capacityPeriod)} ·{' '}
          {countLabel(t, 'counts.processOne', 'counts.processMany', workloadByProcess.length)}
        </Text>

        <ScrollView style={styles.scrollBody} nestedScrollEnabled>
          {workloadByProcess.length === 0 ? (
            <Text style={styles.emptyText}>{t('workload.empty')}</Text>
          ) : (
            workloadByProcess.map((process) => (
              <Pressable
                key={process.processId}
                onPress={() => handleOpenProcess(process.processId)}
              >
                <Card style={styles.processCard}>
                  <View style={styles.processHeader}>
                    <Text style={styles.processTitle} numberOfLines={2}>
                      {process.processTitle}
                    </Text>
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={18}
                      color={colors.indigo}
                    />
                  </View>
                  <View style={styles.processMetaRow}>
                    <Text style={styles.processHours}>
                      {effort.format(process.totalWeightedHours)} {t('effort.effective')}
                    </Text>
                    {effort.usesTimeMetric ? (
                      <Text style={styles.processMeta}>
                        {t('processes.urgency', { pct: Math.round(process.urgency) })}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={styles.openProcessHint}>{t('workload.openProcess')}</Text>

                  {process.steps.map((step) => (
                  <View key={step.stepId} style={styles.stepRow}>
                    <View style={styles.stepInfo}>
                      <Text style={styles.stepTitle} numberOfLines={2}>
                        {step.title}
                      </Text>
                      <Text style={styles.stepMeta}>
                        {t('workload.loadLine', {
                          share: effort.format(step.hoursShare),
                          extra:
                            step.assigneeCount > 1
                              ? t('workload.collaboratorsSuffix', { count: step.assigneeCount })
                              : '',
                          weighted: effort.format(step.weightedHours),
                        })}
                      </Text>
                    </View>
                    <Text style={styles.stepStatus}>{statusLabel(t, step.status)}</Text>
                  </View>
                ))}
                </Card>
              </Pressable>
            ))
          )}

          {(isOverloaded || isWarning) && availableHelpers.length > 0 && (
            <Card style={styles.helpersCard}>
              <Text style={styles.helpersTitle}>{t('workload.helpers')}</Text>
              {availableHelpers.map((helper, index) => {
                const helperPct = calculateCapacityPercentage(
                  helper.currentLoadHours,
                  helper.maxCapacityHours,
                );
                return (
                  <View key={helper.id} style={styles.helperRow}>
                    <Avatar name={helper.name} colorIndex={index} size="sm" />
                    <View style={styles.helperInfo}>
                      <Text style={styles.helperName}>{helper.name}</Text>
                      <Text style={styles.helperRole}>{helper.jobTitle}</Text>
                    </View>
                    <Text style={styles.helperPct}>{helperPct}%</Text>
                  </View>
                );
              })}
            </Card>
          )}
        </ScrollView>

        <Button mode="contained" onPress={onDismiss} style={styles.closeButton}>
          {t('common.close')}
        </Button>
      </Modal>
    </Portal>
  );
}