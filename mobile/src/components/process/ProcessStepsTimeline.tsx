import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Step } from '@/types';
import { StepLabelInfo } from '@/domain/step-labels';
import { getStepAssigneeIds, hasStepTimeEstimate } from '@/domain/step-assignees';
import {
  hasAssigneeCompletedStep,
  isStepCurrentlyActionable,
  remainingAssigneesForStep,
} from '@/domain/step-completion';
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
import { useOffline } from '@/offline/OfflineProvider';

interface ProcessStepsTimelineProps {
  steps: Step[];
  labels: Map<string, StepLabelInfo>;
  teamById: Record<string, string>;
  highlightStepIds?: string[];
  currentUserId?: string;
  onCompleteStep?: (stepId: string) => void;
  onCompleteOnBehalf?: (stepId: string, userId: string) => void;
  onComments?: (stepId: string) => void;
  readOnly?: boolean;
  /** Tempo estimado das etapas. O colaborador não vê; o gestor vê. */
  showEstimates?: boolean;
}

export function ProcessStepsTimeline({
  steps,
  labels,
  teamById,
  highlightStepIds = [],
  currentUserId,
  onCompleteStep,
  onCompleteOnBehalf,
  onComments,
  readOnly = true,
  showEstimates = true,
}: ProcessStepsTimelineProps) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.processStepsTimelineStyles;
  const { t } = useI18n();
  const effort = useEffortUnit();
  const { offline } = useOffline();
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
        const assignedToMe = Boolean(currentUserId && getStepAssigneeIds(step).includes(currentUserId));
        const iCompleted = Boolean(currentUserId && hasAssigneeCompletedStep(step, currentUserId));
        const remaining = remainingAssigneesForStep(step);
        const actionable = isStepCurrentlyActionable(step, steps);
        const canComplete =
          !readOnly &&
          !offline &&
          Boolean(onCompleteStep) &&
          assignedToMe &&
          !iCompleted &&
          actionable;
        const proxyTargets =
          !readOnly && !offline && onCompleteOnBehalf && actionable
            ? remaining.filter((id) => id !== currentUserId)
            : [];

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
            {getStepAssigneeIds(step).length > 1 ? (
              <Text style={styles.meta}>
                {t('timeline.sharedProgress', {
                  done: getStepAssigneeIds(step).length - remaining.length,
                  total: getStepAssigneeIds(step).length,
                })}
              </Text>
            ) : null}
            {step.deadline ? (
              <Text style={styles.meta}>{t('timeline.deadline', { date: formatDeadlineLabel(t, step.deadline) })}</Text>
            ) : null}

            <View style={styles.actionsRow}>
              {onComments ? (
                <Pressable onPress={() => onComments(step.id)} style={styles.commentsButton}>
                  <MaterialCommunityIcons name="comment-outline" size={16} color={colors.indigo} />
                  <Text style={styles.commentsButtonText}>{t('timeline.comments')}</Text>
                </Pressable>
              ) : null}

              {canComplete ? (
                <Pressable onPress={() => onCompleteStep?.(step.id)} style={styles.completeButton}>
                  <MaterialCommunityIcons name="check-circle-outline" size={16} color={colors.onGreen} />
                  <Text style={styles.completeButtonText}>{t('timeline.complete')}</Text>
                </Pressable>
              ) : null}
            </View>

            {proxyTargets.map((userId) => (
              <Pressable
                key={`${step.id}-${userId}`}
                onPress={() => onCompleteOnBehalf?.(step.id, userId)}
                style={styles.proxyButton}
              >
                <MaterialCommunityIcons name="account-check-outline" size={16} color={colors.indigo} />
                <Text style={styles.proxyButtonText}>
                  {t('timeline.completeOnBehalf', { name: teamById[userId] ?? userId })}
                </Text>
              </Pressable>
            ))}
          </View>
        );
      })}
    </View>
  );
}
