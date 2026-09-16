import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Step } from '@/types';
import { StepLabelInfo } from '@/domain/step-labels';
import { getStepAssigneeIds, hasStepTimeEstimate } from '@/domain/step-assignees';
import { isStepCurrentlyActionable } from '@/domain/step-completion';
import { useEffortUnit } from '@/hooks/useEffortUnit';
import { useAppTheme } from '@/theme';
import {
  formatAssigneeNamesI18n,
  formatDeadlineLabel,
  formatStepDependencyHintI18n,
  formatStepLabel,
  statusLabel,
  useI18n,
} from '@/i18n';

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
  const { t } = useI18n();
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
        const assignees = formatAssigneeNamesI18n(t, getStepAssigneeIds(step), teamById);
        const depHint = label ? formatStepDependencyHintI18n(t, label) : null;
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
              <Text style={styles.label}>{label ? formatStepLabel(t, label.shortLabel) : step.title}</Text>
              <View style={[styles.statusBadge, { backgroundColor: `${statusColors[step.status]}18` }]}>
                <Text style={[styles.statusText, { color: statusColors[step.status] }]}>
                  {statusLabel(t, step.status)}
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
                    : t('timeline.noEstimate')}
                </Text>
              ) : step.actualHours ? (
                <Text style={styles.meta}>
                  <MaterialCommunityIcons name="clock-outline" size={11} /> {effort.formatActual(step.actualHours)}
                </Text>
              ) : null}
            </View>
            {step.deadline ? (
              <Text style={styles.meta}>{t('timeline.deadline', { date: formatDeadlineLabel(t, step.deadline) })}</Text>
            ) : null}

            {canComplete ? (
              <Pressable onPress={() => onCompleteStep?.(step.id)} style={styles.completeButton}>
                <MaterialCommunityIcons name="check-circle-outline" size={16} color={colors.onGreen} />
                <Text style={styles.completeButtonText}>{t('timeline.complete')}</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}