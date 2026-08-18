import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { CategoryTag } from '@/components/ui/CategoryTag';
import { CapacityBar } from '@/components/ui/CapacityBar';
import { ActivateReactiveModal } from '@/components/process/ActivateReactiveModal';
import { CompleteStepModal } from '@/components/process/CompleteStepModal';
import { colors } from '@/config/theme';
import { employeeTasksStyles as styles } from '@/config/styles';
import { WEEKLY_WORK_HOURS, Step, StepStatus, ProcessWithSteps } from '@/types';
import { calculateCapacityPercentage } from '@/domain/workload-engine';
import {
  listActiveStepsForUser,
  getUserWorkloadByProcess,
  listProcessesWithProgress,
  listReactiveTemplatesForUser,
  listDemoTeam,
} from '@/services/processes.service';
import { getStepAssigneeIds, getStepHoursPerAssignee, hasStepTimeEstimate } from '@/domain/step-assignees';
import { computeStepDisplayLabels } from '@/domain/step-labels';
import {
  isStepCurrentlyActionable,
  getIncompletePrerequisites,
} from '@/domain/step-completion';
import { formatDeadline } from '@/domain/date-format';
import { useCurrentUser, useProcessesStore, useAuthStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';

const STATUS_LABEL: Record<StepStatus, string> = {
  pending: 'Pendente',
  assigned: 'Aguardando início',
  in_progress: 'Em andamento',
  completed: 'Concluída',
  completed_with_caveat: 'Concluída com ressalva',
  blocked: 'Bloqueada',
};

export default function EmployeeTasksScreen() {
  const user = useCurrentUser();
  const version = useProcessesStore((state) => state.version);
  const syncProcesses = useProcessesStore((state) => state.syncFromMock);
  const refreshUser = useAuthStore((state) => state.refreshUser);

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
  const { data: reactiveTemplates = [] } = useAsyncData(
    () => (user ? listReactiveTemplatesForUser(user.id) : Promise.resolve([])),
    [user?.id, version],
  );
  const { data: allProcesses = [] } = useAsyncData(
    () => listProcessesWithProgress(),
    [version],
  );
  const { data: team = [] } = useAsyncData(() => listDemoTeam(), [version]);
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

  const [activateTemplateId, setActivateTemplateId] = useState<string | null>(null);
  const [completeStep, setCompleteStep] = useState<Step | null>(null);
  const activateTemplate = reactiveTemplates.find((process) => process.id === activateTemplateId);

  const capacity = user
    ? calculateCapacityPercentage(user.currentLoadHours, user.maxCapacityHours)
    : 0;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.title}>Minhas Tarefas</Text>
        <Text style={styles.subtitle}>
          {available.length} disponível{available.length === 1 ? '' : 'is'} · {waiting.length}{' '}
          aguardando
        </Text>
      </View>

      {reactiveTemplates.length > 0 && (
        <View style={styles.reactiveSection}>
          <Text style={styles.reactiveTitle}>Processos reativos</Text>
          <Text style={styles.reactiveSubtitle}>
            Ative quando uma ocorrência exigir este fluxo
          </Text>
          {reactiveTemplates.map((template) => (
            <Card key={template.id} style={styles.reactiveCard}>
              <View style={styles.reactiveHeader}>
                <Text style={styles.reactiveName}>{template.title}</Text>
                <CategoryTag category="reactive" />
              </View>
              <Text style={styles.reactiveDesc} numberOfLines={2}>
                {template.description}
              </Text>
              <Pressable
                onPress={() => setActivateTemplateId(template.id)}
                style={styles.activateButton}
              >
                <MaterialCommunityIcons name="flash" size={14} color={colors.white} />
                <Text style={styles.activateButtonText}>Ativar processo</Text>
              </Pressable>
            </Card>
          ))}
        </View>
      )}

      <Card>
        <Text style={styles.capacityLabel}>Sua capacidade semanal ({WEEKLY_WORK_HOURS}h)</Text>
        <CapacityBar percentage={capacity} />
        <Text style={styles.loadSummary}>
          {user?.currentLoadHours ?? 0}h efetivas (com urgência) em {processLoads.length} processo
          {processLoads.length === 1 ? '' : 's'}
        </Text>
        {processLoads.map((load) => (
          <View key={load.processId} style={styles.processLoadRow}>
            <Text style={styles.processLoadTitle} numberOfLines={1}>
              {load.processTitle}
            </Text>
            <Text style={styles.processLoadHours}>
              {load.weightedHours}h · urg. {Math.round(load.urgency)}%
            </Text>
          </View>
        ))}
        {capacity >= 95 && (
          <Text style={styles.blockedHint}>
            Você atingiu o limite de carga. Novas atribuições estão bloqueadas.
          </Text>
        )}
      </Card>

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

      {activateTemplate && user && (
        <ActivateReactiveModal
          template={activateTemplate}
          team={team}
          userId={user.id}
          visible={Boolean(activateTemplateId)}
          onDismiss={() => setActivateTemplateId(null)}
          onActivated={() => {
            syncProcesses();
            refreshUser();
            setActivateTemplateId(null);
          }}
        />
      )}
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
  const assigneeCount = getStepAssigneeIds(step).length;
  const hoursEach = getStepHoursPerAssignee(step);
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
          {hasStepTimeEstimate(step)
            ? assigneeCount > 1
              ? `${hoursEach}h sua parte (${step.estimatedHours}h total)`
              : `${step.estimatedHours}h estimadas`
            : 'Sem estimativa de tempo'}
        </Text>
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
        <MaterialCommunityIcons name="check-circle-outline" size={16} color={colors.white} />
        <Text style={styles.completeButtonText}>Concluir etapa</Text>
      </Pressable>
    </Card>
  );
}

function WaitingTaskCard({ step, process }: { step: Step; process?: ProcessWithSteps }) {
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
