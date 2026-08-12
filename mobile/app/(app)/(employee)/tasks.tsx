import React, { useState, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { CategoryTag } from '@/components/ui/CategoryTag';
import { CapacityBar } from '@/components/ui/CapacityBar';
import { ActivateReactiveModal } from '@/components/process/ActivateReactiveModal';
import { CompleteStepModal } from '@/components/process/CompleteStepModal';
import { colors, spacing } from '@/config/theme';
import { WEEKLY_WORK_HOURS, Step } from '@/types';
import { calculateCapacityPercentage } from '@/domain/workload-engine';
import {
  listActiveStepsForUser,
  getUserWorkloadByProcess,
  getProcessById,
  listReactiveTemplatesForUser,
  listDemoTeam,
} from '@/services/processes.service';
import { getStepAssigneeIds, getStepHoursPerAssignee } from '@/domain/step-assignees';
import { computeStepDisplayLabels } from '@/domain/step-labels';
import { formatDeadline } from '@/domain/date-format';
import { useCurrentUser, useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';

export default function EmployeeTasksScreen() {
  const user = useCurrentUser();
  const version = useProcessesStore((state) => state.version);
  const syncProcesses = useProcessesStore((state) => state.syncFromMock);

  useFocusEffect(
    useCallback(() => {
      syncProcesses();
    }, [syncProcesses]),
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
  const { data: team = [] } = useAsyncData(() => listDemoTeam(), [version]);
  const teamById = Object.fromEntries(team.map((member) => [member.id, member.name]));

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
        <Text style={styles.subtitle}>{steps.length} etapas atribuídas</Text>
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

      {steps.map((step) => (
        <TaskCard
          key={step.id}
          step={step}
          teamById={teamById}
          onComplete={() => setCompleteStep(step)}
        />
      ))}

      {user && (
        <CompleteStepModal
          step={completeStep}
          userId={user.id}
          teamById={teamById}
          visible={Boolean(completeStep)}
          onDismiss={() => setCompleteStep(null)}
          onCompleted={() => {
            syncProcesses();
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
            setActivateTemplateId(null);
          }}
        />
      )}
    </ScrollView>
  );
}

function TaskCard({
  step,
  teamById,
  onComplete,
}: {
  step: Step;
  teamById: Record<string, string>;
  onComplete: () => void;
}) {
  const [showDescription, setShowDescription] = useState(false);
  const assigneeCount = getStepAssigneeIds(step).length;
  const hoursEach = getStepHoursPerAssignee(step);
  const { data: process } = useAsyncData(
    () => getProcessById(step.processId),
    [step.processId],
  );
  const category = process?.category ?? 'active';
  const stepLabel = process
    ? computeStepDisplayLabels(process.steps).get(step.id)?.displayLabel
    : undefined;

  const deadlineDisplay = formatDeadline(step.deadline ?? process?.deadline);
  const canComplete =
    step.status !== 'completed' && step.status !== 'completed_with_caveat';

  return (
    <Card style={styles.taskCard}>
      <Pressable onPress={() => setShowDescription((value) => !value)}>
        <View style={styles.taskHeader}>
          <Text style={styles.taskTitle}>
            {stepLabel ? `${stepLabel} — ` : ''}
            {step.title}
          </Text>
          <CategoryTag category={category} />
        </View>
        <View style={styles.meta}>
          <Text style={styles.metaText}>
            {assigneeCount > 1
              ? `${hoursEach}h sua parte (${step.estimatedHours}h total)`
              : `${step.estimatedHours}h estimadas`}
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
        <Text style={styles.status}>Status: {step.status}</Text>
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
      {canComplete && (
        <Pressable onPress={onComplete} style={styles.completeButton}>
          <MaterialCommunityIcons name="check-circle-outline" size={16} color={colors.white} />
          <Text style={styles.completeButtonText}>Concluir etapa</Text>
        </Pressable>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  title: { fontSize: 24, fontWeight: '700', color: colors.nearBlack },
  subtitle: { fontSize: 12, color: colors.darkGray, marginTop: 2 },
  reactiveSection: { gap: spacing.sm },
  reactiveTitle: { fontSize: 14, fontWeight: '700', color: colors.nearBlack },
  reactiveSubtitle: { fontSize: 11, color: colors.muted, marginBottom: 4 },
  reactiveCard: { gap: 8 },
  reactiveHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' },
  reactiveName: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.nearBlack },
  reactiveDesc: { fontSize: 11, color: colors.muted, lineHeight: 16 },
  activateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.indigo,
  },
  activateButtonText: { fontSize: 12, fontWeight: '700', color: colors.white },
  capacityLabel: { fontSize: 12, color: colors.darkGray, marginBottom: 8 },
  loadSummary: { fontSize: 11, color: colors.muted, marginTop: 8 },
  processLoadRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 4 },
  processLoadTitle: { flex: 1, fontSize: 11, color: colors.darkGray },
  processLoadHours: { fontSize: 11, fontWeight: '600', color: colors.indigo },
  blockedHint: { marginTop: 8, fontSize: 11, color: colors.red },
  taskCard: { gap: 8 },
  taskHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  taskTitle: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.nearBlack },
  meta: { flexDirection: 'row', gap: 16 },
  metaText: { fontSize: 11, color: colors.muted },
  status: { fontSize: 11, color: colors.darkGray, textTransform: 'capitalize' },
  sharedHint: { fontSize: 10, color: colors.indigo },
  descriptionHint: { fontSize: 10, color: colors.indigo, fontStyle: 'italic' },
  descriptionBox: {
    marginTop: 4,
    padding: 10,
    borderRadius: 8,
    backgroundColor: `${colors.indigo}10`,
    gap: 4,
  },
  descriptionLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.indigo,
    textTransform: 'uppercase',
  },
  descriptionText: { fontSize: 12, lineHeight: 18, color: colors.darkGray },
  completeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.green,
    marginTop: 4,
  },
  completeButtonText: { fontSize: 12, fontWeight: '700', color: colors.white },
});
