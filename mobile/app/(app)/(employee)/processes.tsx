import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable } from 'react-native';
import { Portal, Modal } from 'react-native-paper';
import { useFocusEffect } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { CategoryTag } from '@/components/ui/CategoryTag';
import { ProcessStepsTimeline } from '@/components/process/ProcessStepsTimeline';
import { CompleteStepModal } from '@/components/process/CompleteStepModal';
import { colors, spacing } from '@/config/theme';
import {
  listRelatedProcessesForUser,
  listDemoTeam,
  getProcessDetailForUser,
} from '@/services/processes.service';
import { computeStepDisplayLabels } from '@/domain/step-labels';
import { useCurrentUser, useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';
import { formatDeadline } from '@/domain/date-format';

export default function EmployeeProcessesScreen() {
  const user = useCurrentUser();
  const version = useProcessesStore((state) => state.version);
  const syncProcesses = useProcessesStore((state) => state.syncFromMock);

  useFocusEffect(
    useCallback(() => {
      syncProcesses();
    }, [syncProcesses]),
  );

  const { data: processes = [] } = useAsyncData(
    () => (user ? listRelatedProcessesForUser(user.id) : Promise.resolve([])),
    [user?.id, version],
  );

  const { data: team = [] } = useAsyncData(() => listDemoTeam(), [version]);
  const teamById = useMemo(
    () => Object.fromEntries(team.map((member) => [member.id, member.name])),
    [team],
  );

  const [selectedProcessId, setSelectedProcessId] = useState<string | null>(null);
  const [completeStepId, setCompleteStepId] = useState<string | null>(null);

  const { data: detail } = useAsyncData(
    () =>
      user && selectedProcessId
        ? getProcessDetailForUser(selectedProcessId, user.id)
        : Promise.resolve(null),
    [user?.id, selectedProcessId, version],
  );

  const labels = useMemo(
    () => (detail ? computeStepDisplayLabels(detail.process.steps) : new Map()),
    [detail],
  );

  const completeStep = detail?.process.steps.find((step) => step.id === completeStepId) ?? null;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.title}>Meus Processos</Text>
        <Text style={styles.subtitle}>
          Acompanhe o andamento das atividades em que você participa (somente leitura)
        </Text>
      </View>

      {processes.length === 0 && (
        <Card style={styles.empty}>
          <Text style={styles.emptyText}>Nenhum processo ativo atribuído a você.</Text>
        </Card>
      )}

      {processes.map((process) => (
        <Pressable key={process.id} onPress={() => setSelectedProcessId(process.id)}>
          <Card style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>{process.title}</Text>
              <CategoryTag category={process.category} />
            </View>
            <Text style={styles.meta}>
              {process.progressPercentage}% concluído · {process.steps.length} etapas
            </Text>
            <Text style={styles.meta}>Prazo: {formatDeadline(process.deadline)}</Text>
            <Text style={styles.hint}>Toque para ver etapas e responsáveis</Text>
          </Card>
        </Pressable>
      ))}

      <Portal>
        <Modal
          visible={Boolean(detail)}
          onDismiss={() => setSelectedProcessId(null)}
          contentContainerStyle={styles.modal}
        >
          {detail && (
            <>
              <Text style={styles.modalTitle}>{detail.process.title}</Text>
              <Text style={styles.modalSubtitle}>
                Visualização somente leitura — suas etapas podem ser concluídas abaixo
              </Text>
              <ScrollView nestedScrollEnabled style={styles.modalScroll}>
                <ProcessStepsTimeline
                  steps={detail.process.steps}
                  labels={labels}
                  teamById={teamById}
                  highlightStepIds={detail.userStepIds}
                  readOnly={false}
                  onCompleteStep={setCompleteStepId}
                />
              </ScrollView>
            </>
          )}
        </Modal>
      </Portal>

      {user && (
        <CompleteStepModal
          step={completeStep}
          userId={user.id}
          teamById={teamById}
          visible={Boolean(completeStepId)}
          onDismiss={() => setCompleteStepId(null)}
          onCompleted={() => {
            syncProcesses();
            setCompleteStepId(null);
          }}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  title: { fontSize: 24, fontWeight: '700', color: colors.nearBlack },
  subtitle: { fontSize: 12, color: colors.darkGray, marginTop: 2, lineHeight: 18 },
  empty: { padding: 20, alignItems: 'center' },
  emptyText: { fontSize: 12, color: colors.muted },
  card: { gap: 6 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  cardTitle: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.nearBlack },
  meta: { fontSize: 11, color: colors.muted },
  hint: { fontSize: 10, color: colors.indigo, fontWeight: '600', marginTop: 4 },
  modal: {
    margin: 16,
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    maxHeight: '90%',
  },
  modalTitle: { fontSize: 16, fontWeight: '700', color: colors.nearBlack },
  modalSubtitle: { fontSize: 11, color: colors.muted, marginBottom: 12 },
  modalScroll: { maxHeight: 520 },
});
