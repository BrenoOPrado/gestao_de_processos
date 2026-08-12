import React from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable } from 'react-native';
import { Modal, Portal, Button } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { CapacityBar } from '@/components/ui/CapacityBar';
import { colors } from '@/config/theme';
import { calculateCapacityPercentage } from '@/domain/workload-engine';
import {
  getUserWorkloadDetail,
  listAvailableTeamMembers,
  listDemoTeam,
} from '@/services/processes.service';
import { useProcessDistributionStore } from '@/stores/process-distribution.store';
import { useAsyncData } from '@/hooks/useApi';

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
  const requestOpenProcess = useProcessDistributionStore((state) => state.requestOpenProcess);
  const { data: team = [] } = useAsyncData(() => listDemoTeam(), [userId]);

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
    router.push('/(app)/(manager)/processes');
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
                {isOverloaded ? 'Sobrecarga' : 'Alerta'}
              </Text>
            </View>
          )}
        </View>

        <CapacityBar percentage={capacityPct} />
        <Text style={styles.loadSummary}>
          {member.currentLoadHours}h efetivas / {member.maxCapacityHours}h semanais ·{' '}
          {workloadByProcess.length} processo{workloadByProcess.length === 1 ? '' : 's'}
        </Text>

        <ScrollView style={styles.scrollBody} nestedScrollEnabled>
          {workloadByProcess.length === 0 ? (
            <Text style={styles.emptyText}>Nenhuma etapa ativa atribuída no momento.</Text>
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
                      {process.totalWeightedHours}h efetivas
                    </Text>
                    <Text style={styles.processMeta}>
                      Urgência {Math.round(process.urgency)}%
                    </Text>
                  </View>
                  <Text style={styles.openProcessHint}>Abrir processo</Text>

                  {process.steps.map((step) => (
                  <View key={step.stepId} style={styles.stepRow}>
                    <View style={styles.stepInfo}>
                      <Text style={styles.stepTitle} numberOfLines={2}>
                        {step.title}
                      </Text>
                      <Text style={styles.stepMeta}>
                        {step.hoursShare}h sua parte
                        {step.assigneeCount > 1
                          ? ` · ${step.assigneeCount} colaboradores`
                          : ''}{' '}
                        · {step.weightedHours}h efetivas
                      </Text>
                    </View>
                    <Text style={styles.stepStatus}>{formatStepStatus(step.status)}</Text>
                  </View>
                ))}
                </Card>
              </Pressable>
            ))
          )}

          {(isOverloaded || isWarning) && availableHelpers.length > 0 && (
            <Card style={styles.helpersCard}>
              <Text style={styles.helpersTitle}>Podem auxiliar (capacidade disponível)</Text>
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
          Fechar
        </Button>
      </Modal>
    </Portal>
  );
}

function formatStepStatus(status: string): string {
  const labels: Record<string, string> = {
    pending: 'Pendente',
    assigned: 'Atribuída',
    in_progress: 'Em andamento',
    blocked: 'Bloqueada',
  };
  return labels[status] ?? status;
}

const styles = StyleSheet.create({
  modal: {
    margin: 16,
    maxHeight: '85%',
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 20,
    gap: 10,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerInfo: { flex: 1, gap: 2 },
  name: { fontSize: 18, fontWeight: '700', color: colors.nearBlack },
  role: { fontSize: 12, color: colors.darkGray },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: `${colors.gold}18`,
    borderWidth: 1,
    borderColor: `${colors.gold}44`,
  },
  statusBadgeCritical: {
    backgroundColor: `${colors.red}12`,
    borderColor: `${colors.red}44`,
  },
  statusBadgeText: { fontSize: 9, fontWeight: '700', color: colors.gold },
  statusBadgeTextCritical: { color: colors.red },
  loadSummary: { fontSize: 11, color: colors.muted },
  scrollBody: { maxHeight: 360 },
  emptyText: { fontSize: 12, color: colors.muted, textAlign: 'center', paddingVertical: 16 },
  processCard: { gap: 8, marginBottom: 8, borderColor: `${colors.indigo}33` },
  processHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  processTitle: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.nearBlack },
  processMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  processHours: { fontSize: 11, fontWeight: '700', color: colors.indigo },
  processMeta: { fontSize: 10, color: colors.muted },
  openProcessHint: { fontSize: 10, color: colors.indigo, fontWeight: '600' },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.midGray,
  },
  stepInfo: { flex: 1, gap: 2 },
  stepTitle: { fontSize: 12, fontWeight: '600', color: colors.nearBlack },
  stepMeta: { fontSize: 10, color: colors.muted },
  stepStatus: { fontSize: 9, fontWeight: '600', color: colors.darkGray, textTransform: 'capitalize' },
  helpersCard: { gap: 8, backgroundColor: `${colors.green}08`, borderColor: `${colors.green}33` },
  helpersTitle: { fontSize: 12, fontWeight: '600', color: colors.green },
  helperRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  helperInfo: { flex: 1 },
  helperName: { fontSize: 12, fontWeight: '600', color: colors.nearBlack },
  helperRole: { fontSize: 10, color: colors.muted },
  helperPct: { fontSize: 11, fontWeight: '700', color: colors.green },
  closeButton: { marginTop: 4 },
});
