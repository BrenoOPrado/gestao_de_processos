import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { CategoryTag } from '@/components/ui/CategoryTag';
import { CapacityBar } from '@/components/ui/CapacityBar';
import { CompleteStepModal } from '@/components/process/CompleteStepModal';
import { GrantedAccessCard } from '@/components/process/GrantedAccessCard';
import { OverloadConsentModal } from '@/components/process/OverloadConsentModal';
import { ManagementReviewModal } from '@/components/process/ManagementReviewModal';
import { useAppTheme } from '@/theme';
import {
  Step,
  StepStatus,
  ProcessWithSteps,
  OverloadAssignmentConsentView,
  ManagementReviewPending,
  canCreateProcesses,
  canManageOwnProcesses,
} from '@/types';
import { calculateCapacityPercentage } from '@/domain/workload-engine';
import {
  listActiveStepsForUser,
  getUserWorkloadByProcess,
  listRelatedProcessesForUser,
  listDemoTeam,
  listOverloadConsentsForUser,
  respondOverloadConsent,
} from '@/services/processes.service';
import { listPendingManagementReviews } from '@/services/management-review.service';
import { getStepAssigneeIds } from '@/domain/step-assignees';
import { computeStepDisplayLabels } from '@/domain/step-labels';
import {
  isStepCurrentlyActionable,
  getIncompletePrerequisites,
} from '@/domain/step-completion';
import { formatDeadline } from '@/domain/date-format';
import { useCurrentUser, useProcessesStore, useAuthStore, useProcessDistributionStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';
import { useEffortUnit } from '@/hooks/useEffortUnit';

const STATUS_LABEL: Record<StepStatus, string> = {
  pending: 'Pendente',
  assigned: 'Aguardando início',
  in_progress: 'Em andamento',
  completed: 'Concluída',
  completed_with_caveat: 'Concluída com ressalva',
  blocked: 'Bloqueada',
};

export default function EmployeeTasksScreen() {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.employeeTasksStyles;
  const reviewStyles = __appStyles.managementReviewStyles;
  const user = useCurrentUser();
  const router = useRouter();
  const version = useProcessesStore((state) => state.version);
  const syncProcesses = useProcessesStore((state) => state.syncFromMock);
  const refreshUser = useAuthStore((state) => state.refreshUser);
  const requestCreateProcess = useProcessDistributionStore((state) => state.requestCreateProcess);
  const allowCreate = user ? canCreateProcesses(user) : false;
  const canManage = user ? canManageOwnProcesses(user) : false;
  const effort = useEffortUnit();

  useFocusEffect(
    useCallback(() => {
      syncProcesses();
      refreshUser();
    }, [syncProcesses, refreshUser]),
  );

  const { data: steps = [] } = useAsyncData(
    () => (user ? listActiveStepsForUser(user.id) : Promise.resolve([])),
    [user?.id, version],
  );
  const { data: processLoads = [] } = useAsyncData(
    () => (user ? getUserWorkloadByProcess(user.id) : Promise.resolve([])),
    [user?.id, version],
  );
  const { data: allProcesses = [] } = useAsyncData(
    () => (user ? listRelatedProcessesForUser(user.id) : Promise.resolve([])),
    [user?.id, version],
  );
  const { data: team = [] } = useAsyncData(() => listDemoTeam(), [version]);
  const { data: overloadConsents = [] } = useAsyncData(
    () => (user ? listOverloadConsentsForUser(user.id) : Promise.resolve([])),
    [user?.id, version],
  );
  const { data: pendingReviews = [] } = useAsyncData(
    () => listPendingManagementReviews(),
    [user?.id, version],
  );
  const teamById = Object.fromEntries(team.map((member) => [member.id, member.name]));

  const processById = useMemo(
    () => Object.fromEntries(allProcesses.map((process) => [process.id, process])),
    [allProcesses],
  );

  const { available, waiting } = useMemo(() => {
    const availableList: Array<{ step: Step; process?: ProcessWithSteps }> = [];
    const waitingList: Array<{ step: Step; process?: ProcessWithSteps }> = [];
    steps.forEach((step) => {
      const process = processById[step.processId];
      const isAvailable = process ? isStepCurrentlyActionable(step, process.steps) : true;
      (isAvailable ? availableList : waitingList).push({ step, process });
    });
    return { available: availableList, waiting: waitingList };
  }, [steps, processById]);

  const [completeStep, setCompleteStep] = useState<Step | null>(null);
  const [consentTarget, setConsentTarget] = useState<OverloadAssignmentConsentView | null>(null);
  const [consentDecision, setConsentDecision] = useState<'accepted' | 'declined' | null>(null);
  const [consentBusy, setConsentBusy] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ManagementReviewPending | null>(null);

  const capacity = user
    ? calculateCapacityPercentage(user.currentLoadHours, user.maxCapacityHours)
    : 0;

  const closeConsent = () => {
    setConsentTarget(null);
    setConsentDecision(null);
  };

  const handleOverloadRespond = async (message: string) => {
    if (!consentTarget || !consentDecision) return;
    setConsentBusy(true);
    setConsentError(null);
    try {
      await respondOverloadConsent(consentTarget.id, consentDecision, message);
      closeConsent();
      syncProcesses();
      await refreshUser();
    } catch (caught) {
      setConsentError(caught instanceof Error ? caught.message : 'Não foi possível registrar a resposta.');
    } finally {
      setConsentBusy(false);
    }
  };

  return (
    <ScrollView style={__appStyles.screenFill} contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.title}>Minhas Tarefas</Text>
        <Text style={styles.subtitle}>
          {available.length} disponível{available.length === 1 ? '' : 'is'} · {waiting.length}{' '}
          aguardando
        </Text>
      </View>

      {pendingReviews.map((review) => (
        <Card key={review.cycleId} style={reviewStyles.banner}>
          <Text style={reviewStyles.bannerTitle}>Avaliação da gestão</Text>
          <Text style={reviewStyles.bannerHint}>
            {review.topics[0]?.prompt ?? `Como avalia a gestão de '${review.managerName}'?`} Sua
            resposta é anônima.
          </Text>
          <Pressable onPress={() => setReviewTarget(review)} style={reviewStyles.bannerButton}>
            <MaterialCommunityIcons name="star-outline" size={16} color={colors.onIndigo} />
            <Text style={reviewStyles.bannerButtonText}>Responder avaliação</Text>
          </Pressable>
        </Card>
      ))}

      {canManage ? (
        <GrantedAccessCard
          title="Acessos liberados pelo gestor"
          actions={[
            ...(allowCreate
              ? [
                  {
                    key: 'create',
                    label: 'Criar processo',
                    icon: 'plus' as const,
                    variant: 'primary' as const,
                    onPress: () => {
                      requestCreateProcess();
                      router.push('/(app)/(employee)/manage');
                    },
                  },
                ]
              : []),
            {
              key: 'manage',
              label: 'Abrir gestão',
              icon: 'folder-edit-outline' as const,
              variant: 'secondary' as const,
              onPress: () => router.push('/(app)/(employee)/manage'),
            },
          ]}
        />
      ) : null}

      <Card>
        <Text style={styles.capacityLabel}>Sua capacidade semanal ({effort.weeklyCapacity()})</Text>
        <CapacityBar percentage={capacity} />
        <Text style={styles.loadSummary}>
          {capacity}% da capacidade · {processLoads.length} processo
          {processLoads.length === 1 ? '' : 's'}
        </Text>
        {processLoads.map((load) => (
          <View key={load.processId} style={styles.processLoadRow}>
            <Text style={styles.processLoadTitle} numberOfLines={1}>
              {load.processTitle}
            </Text>
            <Text style={styles.processLoadHours}>urg. {Math.round(load.urgency)}%</Text>
          </View>
        ))}
        {capacity >= 95 && (
          <Text style={styles.blockedHint}>
            Você está acima da capacidade. Novas atribuições só entram na sua lista depois que você
            aceitar, com uma mensagem.
          </Text>
        )}
      </Card>

      {overloadConsents.length > 0 ? (
        <View style={styles.overloadGroup}>
          <Text style={styles.overloadTitle}>Atribuições acima da capacidade</Text>
          <Text style={styles.overloadHint}>
            Aceite ou recuse cada etapa. A mensagem é obrigatória e chega ao gestor.
          </Text>
          {consentError ? <Text style={styles.overloadError}>{consentError}</Text> : null}
          {overloadConsents.map((consent) => (
            <Card key={consent.id} style={styles.overloadCard}>
              <Text style={styles.overloadProcess}>{consent.processTitle}</Text>
              <Text style={styles.overloadStep}>{consent.stepTitle}</Text>
              <Text style={styles.overloadPct}>
                Carga projetada em {consent.projectedPercentage}%
              </Text>
              <View style={styles.overloadActions}>
                <Pressable
                  onPress={() => {
                    setConsentTarget(consent);
                    setConsentDecision('accepted');
                  }}
                  style={styles.overloadAccept}
                >
                  <Text style={styles.overloadAcceptText}>Aceitar</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setConsentTarget(consent);
                    setConsentDecision('declined');
                  }}
                  style={styles.overloadDecline}
                >
                  <Text style={styles.overloadDeclineText}>Recusar</Text>
                </Pressable>
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      <View style={styles.group}>
        <Text style={styles.groupTitle}>Disponíveis para fazer</Text>
        {available.length === 0 ? (
          <Card>
            <Text style={styles.emptyText}>Nenhuma etapa disponível para você no momento.</Text>
          </Card>
        ) : (
          available.map(({ step, process }) => (
            <AvailableTaskCard
              key={step.id}
              step={step}
              process={process}
              onComplete={() => setCompleteStep(step)}
            />
          ))
        )}
      </View>

      {waiting.length > 0 && (
        <View style={styles.group}>
          <Text style={styles.groupTitle}>Aguardando etapas anteriores</Text>
          <Text style={styles.groupSubtitle}>
            Ainda não é possível concluir — depende de etapas que outros responsáveis precisam
            finalizar antes.
          </Text>
          {waiting.map(({ step, process }) => (
            <WaitingTaskCard key={step.id} step={step} process={process} />
          ))}
        </View>
      )}

      {user && (
        <CompleteStepModal
          step={completeStep}
          userId={user.id}
          teamById={teamById}
          visible={Boolean(completeStep)}
          onDismiss={() => setCompleteStep(null)}
          onCompleted={() => {
            syncProcesses();
            refreshUser();
            setCompleteStep(null);
          }}
        />
      )}

      <OverloadConsentModal
        consent={consentTarget}
        decision={consentDecision}
        visible={Boolean(consentTarget && consentDecision)}
        submitting={consentBusy}
        error={consentError}
        onDismiss={closeConsent}
        onConfirm={(message) => void handleOverloadRespond(message)}
      />

      <ManagementReviewModal
        review={reviewTarget}
        visible={Boolean(reviewTarget)}
        onDismiss={() => setReviewTarget(null)}
        onSubmitted={() => {
          setReviewTarget(null);
          syncProcesses();
        }}
      />
    </ScrollView>
  );
}

function TaskHeader({
  step,
  process,
  stepLabel,
}: {
  step: Step;
  process?: ProcessWithSteps;
  stepLabel?: string;
}) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.employeeTasksStyles;
  const assigneeCount = getStepAssigneeIds(step).length;
  const category = process?.category ?? 'active';
  const deadlineDisplay = formatDeadline(step.deadline ?? process?.deadline);

  return (
    <>
      <View style={styles.taskHeader}>
        <Text style={styles.taskTitle}>
          {stepLabel ? `${stepLabel} — ` : ''}
          {step.title}
        </Text>
        <CategoryTag category={category} />
      </View>
      <View style={styles.meta}>
        <Text style={styles.metaText}>
          Prazo: {deadlineDisplay === 'Sem prazo' ? '—' : deadlineDisplay}
        </Text>
      </View>
      {assigneeCount > 1 && (
        <Text style={styles.sharedHint}>
          Etapa compartilhada com {assigneeCount - 1} outro
          {assigneeCount - 1 === 1 ? '' : 's'}
        </Text>
      )}
    </>
  );
}

function AvailableTaskCard({
  step,
  process,
  onComplete,
}: {
  step: Step;
  process?: ProcessWithSteps;
  onComplete: () => void;
}) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.employeeTasksStyles;
  const [showDescription, setShowDescription] = useState(false);
  const stepLabel = process
    ? computeStepDisplayLabels(process.steps).get(step.id)?.displayLabel
    : undefined;

  return (
    <Card style={styles.taskCard}>
      <Pressable onPress={() => setShowDescription((value) => !value)}>
        <TaskHeader step={step} process={process} stepLabel={stepLabel} />
        {step.description && !showDescription && (
          <Text style={styles.descriptionHint}>Toque para ver como realizar</Text>
        )}
        {showDescription && (
          <View style={styles.descriptionBox}>
            <Text style={styles.descriptionLabel}>Como realizar</Text>
            <Text style={styles.descriptionText}>{step.description}</Text>
          </View>
        )}
      </Pressable>
      <Pressable onPress={onComplete} style={styles.completeButton}>
        <MaterialCommunityIcons name="check-circle-outline" size={16} color={colors.onGreen} />
        <Text style={styles.completeButtonText}>Concluir etapa</Text>
      </Pressable>
    </Card>
  );
}

function WaitingTaskCard({ step, process }: { step: Step; process?: ProcessWithSteps }) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.employeeTasksStyles;
  const [expanded, setExpanded] = useState(false);
  const allSteps = process?.steps ?? [];
  const labels = useMemo(() => computeStepDisplayLabels(allSteps), [allSteps]);
  const stepLabel = labels.get(step.id)?.displayLabel;

  const missing = useMemo(
    () => (process ? getIncompletePrerequisites(step, allSteps) : []),
    [process, step, allSteps],
  );
  const currentSteps = missing.filter((item) => isStepCurrentlyActionable(item, allSteps));
  const currentReference = currentSteps.length > 0 ? currentSteps : missing.slice(0, 1);
  const currentLabel = currentReference
    .map((item) => {
      const short = labels.get(item.id)?.shortLabel;
      return short ? `Etapa ${short}` : item.title;
    })
    .join(', ');

  return (
    <Card style={styles.taskCard}>
      <TaskHeader step={step} process={process} stepLabel={stepLabel} />

      <View style={styles.waitingBadge}>
        <MaterialCommunityIcons name="lock-clock" size={13} color={colors.muted} />
        <Text style={styles.waitingBadgeText}>Aguardando etapas anteriores</Text>
      </View>

      <Pressable onPress={() => setExpanded((value) => !value)} style={styles.waitingToggle}>
        <Text style={styles.currentStageText}>
          No momento: <Text style={styles.currentStageValue}>{currentLabel || '—'}</Text>
        </Text>
        <Text style={styles.expandHint}>
          {expanded ? 'Toque para ocultar' : 'Toque para ver o que falta'}
        </Text>
      </Pressable>

      {expanded && (
        <View style={styles.stepsList}>
          {missing.map((item) => {
            const isCurrent = isStepCurrentlyActionable(item, allSteps);
            const short = labels.get(item.id)?.shortLabel ?? '?';
            return (
              <View
                key={item.id}
                style={[styles.stepRow, isCurrent && styles.stepRowCurrent]}
              >
                <Text style={[styles.stepBadge, isCurrent && styles.stepBadgeCurrent]}>
                  {short}
                </Text>
                <View style={styles.stepInfo}>
                  <Text style={styles.stepRowTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={[styles.stepRowStatus, isCurrent && styles.stepRowStatusCurrent]}>
                    {isCurrent ? 'Etapa atual' : STATUS_LABEL[item.status]}
                  </Text>
                </View>
              </View>
            );
          })}
          <View style={[styles.stepRow, styles.stepRowTarget]}>
            <Text style={[styles.stepBadge, styles.stepBadgeTarget]}>
              {labels.get(step.id)?.shortLabel ?? '?'}
            </Text>
            <View style={styles.stepInfo}>
              <Text style={styles.stepRowTitle} numberOfLines={1}>
                {step.title}
              </Text>
              <Text style={styles.stepRowStatusTarget}>Sua etapa</Text>
            </View>
          </View>
        </View>
      )}
    </Card>
  );
}
