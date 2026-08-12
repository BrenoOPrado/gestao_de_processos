import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable } from 'react-native';
import { Button } from 'react-native-paper';
import { useFocusEffect } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { CategoryTag } from '@/components/ui/CategoryTag';
import { ActivityFeedbackModal } from '@/components/process/ActivityFeedbackModal';
import { colors, spacing } from '@/config/theme';
import {
  listPendingInheritedProblems,
  listProcessesPendingFeedback,
  resolveInheritedProblem,
  listInheritedProblemsForProcess,
} from '@/services/feedback.service';
import { getProcessWithSteps, listDemoTeam } from '@/services/processes.service';
import { useCurrentUser, useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';
import { computeStepDisplayLabels } from '@/domain/step-labels';
import type { InheritedProblemClaim } from '@/types';

export default function ManagerFeedbackScreen() {
  const user = useCurrentUser();
  const version = useProcessesStore((state) => state.version);
  const syncProcesses = useProcessesStore((state) => state.syncFromMock);

  useFocusEffect(
    useCallback(() => {
      syncProcesses();
    }, [syncProcesses]),
  );

  const { data: pendingClaims = [] } = useAsyncData(
    () => listPendingInheritedProblems(),
    [version],
  );
  const { data: pendingFeedback = [] } = useAsyncData(
    () => (user ? listProcessesPendingFeedback(user.id) : Promise.resolve([])),
    [user?.id, version],
  );
  const { data: team = [] } = useAsyncData(() => listDemoTeam(), [version]);
  const nameById = useMemo(
    () => Object.fromEntries(team.map((member) => [member.id, member.name])),
    [team],
  );

  const [feedbackProcessId, setFeedbackProcessId] = useState<string | null>(null);

  const { data: feedbackProcess = null } = useAsyncData(
    () => (feedbackProcessId ? getProcessWithSteps(feedbackProcessId) : Promise.resolve(null)),
    [feedbackProcessId, version],
  );

  const { data: inheritedForFeedback = [] } = useAsyncData(
    () =>
      feedbackProcessId
        ? listInheritedProblemsForProcess(feedbackProcessId).then((claims) =>
            claims
              .filter((claim) => claim.status === 'confirmed')
              .map((claim) => claim.attributedStepId),
          )
        : Promise.resolve([]),
    [feedbackProcessId, version],
  );

  const handleResolveClaim = async (claimId: string, decision: 'confirmed' | 'rejected') => {
    if (!user) return;
    await resolveInheritedProblem({
      claimId,
      managerId: user.id,
      decision,
      managerNote:
        decision === 'confirmed'
          ? 'Impedimento confirmado pelo gestor.'
          : 'Impedimento rejeitado — etapa avaliada normalmente.',
    });
    syncProcesses();
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.title}>Feedback e Validações</Text>
        <Text style={styles.subtitle}>
          Valide impedimentos reportados e avalie atividades concluídas
        </Text>
      </View>

      <Text style={styles.section}>Impedimentos pendentes ({pendingClaims.length})</Text>
      {pendingClaims.length === 0 && (
        <Card>
          <Text style={styles.empty}>Nenhum impedimento aguardando validação.</Text>
        </Card>
      )}
      {pendingClaims.map((claim) => (
        <PendingClaimCard
          key={claim.id}
          claim={claim}
          reporterName={nameById[claim.reporterId] ?? claim.reporterId}
          onResolve={handleResolveClaim}
        />
      ))}

      <Text style={styles.section}>Atividades aguardando feedback ({pendingFeedback.length})</Text>
      {pendingFeedback.length === 0 && (
        <Card>
          <Text style={styles.empty}>Nenhuma atividade concluída pendente de avaliação.</Text>
        </Card>
      )}
      {pendingFeedback.map((process) => (
        <Pressable key={process.id} onPress={() => setFeedbackProcessId(process.id)}>
          <Card style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.cardTitle}>{process.title}</Text>
              <CategoryTag category={process.category} />
            </View>
            <Text style={styles.hint}>Toque para avaliar com nota geral e atribuição de causa</Text>
          </Card>
        </Pressable>
      ))}

      {user && (
        <ActivityFeedbackModal
          process={feedbackProcess}
          managerId={user.id}
          inheritedProblemStepIds={inheritedForFeedback}
          visible={Boolean(feedbackProcessId)}
          onDismiss={() => setFeedbackProcessId(null)}
          onSubmitted={() => {
            syncProcesses();
            setFeedbackProcessId(null);
          }}
        />
      )}
    </ScrollView>
  );
}

function PendingClaimCard({
  claim,
  reporterName,
  onResolve,
}: {
  claim: InheritedProblemClaim;
  reporterName: string;
  onResolve: (claimId: string, decision: 'confirmed' | 'rejected') => void;
}) {
  const { data: process = null } = useAsyncData(
    () => getProcessWithSteps(claim.processId).catch(() => null),
    [claim.processId],
  );
  const labels = process ? computeStepDisplayLabels(process.steps) : new Map();
  const attributed = process?.steps.find((step) => step.id === claim.attributedStepId);

  return (
    <Card style={styles.card}>
      <Text style={styles.cardTitle}>{process?.title ?? claim.processId}</Text>
      <Text style={styles.meta}>Reportado por {reporterName}</Text>
      <Text style={styles.meta}>
        Etapa atual: {labels.get(claim.stepId)?.displayLabel ?? claim.stepId}
      </Text>
      <Text style={styles.meta}>
        Etapa anterior: {labels.get(claim.attributedStepId)?.displayLabel ?? claim.attributedStepId}
        {attributed ? ` — ${attributed.title}` : ''}
      </Text>
      <Text style={styles.description}>{claim.description}</Text>
      <View style={styles.actions}>
        <Button mode="outlined" onPress={() => onResolve(claim.id, 'rejected')} style={styles.btn}>
          Rejeitar
        </Button>
        <Button mode="contained" onPress={() => onResolve(claim.id, 'confirmed')} style={styles.btn}>
          Confirmar
        </Button>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  title: { fontSize: 24, fontWeight: '700', color: colors.nearBlack },
  subtitle: { fontSize: 12, color: colors.darkGray, marginTop: 2 },
  section: { fontSize: 14, fontWeight: '700', color: colors.nearBlack, marginTop: 8 },
  empty: { fontSize: 12, color: colors.muted },
  card: { gap: 6 },
  cardTitle: { fontSize: 14, fontWeight: '600', color: colors.nearBlack },
  meta: { fontSize: 11, color: colors.muted },
  description: { fontSize: 12, color: colors.darkGray, lineHeight: 18, marginVertical: 4 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  btn: { flex: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  hint: { fontSize: 10, color: colors.indigo, fontWeight: '600' },
});
