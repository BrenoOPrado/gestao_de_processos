import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { Button } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { CategoryTag } from '@/components/ui/CategoryTag';
import { ActivityFeedbackModal } from '@/components/process/ActivityFeedbackModal';
import { spacing } from '@/config/theme';
import { useAppTheme } from '@/theme';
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
import { stepsEligibleForDeletionEvaluation, isDisregardCancellation } from '@/domain/process-deletion';
import type { InheritedProblemClaim } from '@/types';

export default function ManagerFeedbackScreen() {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.managerFeedbackStyles;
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

  const evaluableProcess = useMemo(() => {
    if (!feedbackProcess) return null;
    if (
      feedbackProcess.status === 'cancelled' &&
      (feedbackProcess.deletionMode === 'evaluate' || feedbackProcess.deletionMode === 'disregard')
    ) {
      return {
        ...feedbackProcess,
        steps: stepsEligibleForDeletionEvaluation(feedbackProcess.steps),
      };
    }
    return feedbackProcess;
  }, [feedbackProcess]);

  const sortedPendingFeedback = useMemo(() => {
    return [...pendingFeedback].sort((a, b) => {
      const requestedA = isDisregardCancellation(a) ? 1 : 0;
      const requestedB = isDisregardCancellation(b) ? 1 : 0;
      return requestedB - requestedA;
    });
  }, [pendingFeedback]);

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
    <ScrollView style={__appStyles.screenFill} contentContainerStyle={styles.content}>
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
      {sortedPendingFeedback.map((process) => {
        const requestedAfterCancel = isDisregardCancellation(process);
        return (
          <Card key={process.id} style={requestedAfterCancel ? styles.requestedCard : styles.card}>
            {requestedAfterCancel && (
              <View style={styles.requestedBanner}>
                <MaterialCommunityIcons name="alert-circle-outline" size={14} color={colors.red} />
                <Text style={styles.requestedBannerText}>
                  Avaliação solicitada após cancelamento
                </Text>
              </View>
            )}
            <View style={styles.row}>
              <Text style={styles.cardTitle}>{process.title}</Text>
              <CategoryTag category={process.category} />
            </View>
            <Text style={requestedAfterCancel ? styles.requestedHint : styles.hint}>
              {requestedAfterCancel
                ? 'Avalie apenas as etapas já iniciadas'
                : process.status === 'cancelled'
                  ? 'Processo encerrado — avalie apenas as etapas já iniciadas'
                  : 'Nota geral e atribuição de causa por etapa'}
            </Text>
            <Pressable onPress={() => setFeedbackProcessId(process.id)} style={styles.evaluateButton}>
              <MaterialCommunityIcons name="clipboard-check-outline" size={14} color={colors.onIndigo} />
              <Text style={styles.evaluateButtonText}>Avaliar</Text>
            </Pressable>
          </Card>
        );
      })}

      {user && (
        <ActivityFeedbackModal
          process={evaluableProcess}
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
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.managerFeedbackStyles;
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
