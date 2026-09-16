import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Step } from '@/types';
import { StepLabelInfo, formatStepDependencyHint } from '@/domain/step-labels';
import { getStepAssigneeIds, formatAssigneeNames, hasStepTimeEstimate } from '@/domain/step-assignees';
import { isStepCurrentlyActionable } from '@/domain/step-completion';
import { formatDeadline } from '@/domain/date-format';
import { useEffortUnit } from '@/hooks/useEffortUnit';
import { useAppTheme } from '@/theme';

interface ProcessStepsTimelineProps {
  steps: Step[];
  labels: Map<string, StepLabelInfo>;
  teamById: Record<string, string>;
  highlightStepIds?: string[];
  onCompleteStep?: (stepId: string) => void;
  readOnly?: boolean;
  /** Tempo estimado das etapas. O colaborador não vê; o gestor vê. */
  showEstimates?: boolean;
}

const STATUS_LABELS: Record<Step['status'], string> = {
  pending: 'Pendente',
  assigned: 'Atribuída',
  in_progress: 'Em andamento',
  completed: 'Concluída',
  completed_with_caveat: 'Concluída com ressalva',
  blocked: 'Bloqueada',
};

export function ProcessStepsTimeline({
  steps,
  labels,
  teamById,
  highlightStepIds = [],
  onCompleteStep,
  readOnly = true,
  showEstimates = true,
}: ProcessStepsTimelineProps) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.processStepsTimelineStyles;
  const effort = useEffortUnit();
  const statusColors: Record<Step['status'], string> = {
    pending: colors.muted,
    assigned: colors.indigo,
    in_progress: colors.gold,
    completed: colors.green,
    completed_with_caveat: colors.gold,
    blocked: colors.red,
  };
  const sorted = [...steps].sort((a, b) => {
    const la = labels.get(a.id)?.shortLabel ?? '';
    const lb = labels.get(b.id)?.shortLabel ?? '';
    return la.localeCompare(lb, undefined, { numeric: true });
  });

  return (
    <View style={styles.container}>
      {sorted.map((step) => {
        const label = labels.get(step.id);
        const highlighted = highlightStepIds.includes(step.id);
        const assignees = formatAssigneeNames(getStepAssigneeIds(step), teamById);
        const depHint = label ? formatStepDependencyHint(label) : null;
        const canComplete =
          !readOnly &&
          Boolean(onCompleteStep) &&
          highlighted &&
          isStepCurrentlyActionable(step, steps);

        return (
          <View
            key={step.id}
            style={[
              styles.card,
              highlighted && styles.cardHighlighted,
              step.status === 'completed_with_caveat' && styles.cardCaveat,
            ]}
          >
            <View style={styles.header}>
              <Text style={styles.label}>{label?.displayLabel ?? step.title}</Text>
              <View style={[styles.statusBadge, { backgroundColor: `${statusColors[step.status]}18` }]}>
                <Text style={[styles.statusText, { color: statusColors[step.status] }]}>
                  {STATUS_LABELS[step.status]}
                </Text>
              </View>
            </View>

            <Text style={styles.stepTitle}>{step.title}</Text>
            {depHint ? <Text style={styles.depHint}>{depHint}</Text> : null}

            <View style={styles.metaRow}>
              <Text style={styles.meta}>
                <MaterialCommunityIcons name="account-outline" size={11} /> {assignees}
              </Text>
              {showEstimates ? (
                <Text style={styles.meta}>
                  <MaterialCommunityIcons name="clock-outline" size={11} />{' '}
                  {hasStepTimeEstimate(step)
                    ? `${effort.formatEstimate(step.estimatedHours)}${step.actualHours ? ` · ${effort.formatActual(step.actualHours)}` : ''}`
                    : 'Sem estimativa'}
                </Text>
              ) : step.actualHours ? (
                <Text style={styles.meta}>
                  <MaterialCommunityIcons name="clock-outline" size={11} /> {effort.formatActual(step.actualHours)}
                </Text>
              ) : null}
            </View>
            {step.deadline ? (
              <Text style={styles.meta}>Prazo: {formatDeadline(step.deadline)}</Text>
            ) : null}

            {canComplete ? (
              <Pressable onPress={() => onCompleteStep?.(step.id)} style={styles.completeButton}>
                <MaterialCommunityIcons name="check-circle-outline" size={16} color={colors.onGreen} />
                <Text style={styles.completeButtonText}>Concluir etapa</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}