import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Step } from '@/types';
import { StepLabelInfo, formatStepDependencyHint } from '@/domain/step-labels';
import { getStepAssigneeIds, formatAssigneeNames } from '@/domain/step-assignees';
import { colors, categoryColors } from '@/config/theme';
import { formatDeadline } from '@/domain/date-format';

interface ProcessStepsTimelineProps {
  steps: Step[];
  labels: Map<string, StepLabelInfo>;
  teamById: Record<string, string>;
  highlightStepIds?: string[];
  onCompleteStep?: (stepId: string) => void;
  readOnly?: boolean;
}

const STATUS_LABELS: Record<Step['status'], string> = {
  pending: 'Pendente',
  assigned: 'Atribuída',
  in_progress: 'Em andamento',
  completed: 'Concluída',
  completed_with_caveat: 'Concluída com ressalva',
  blocked: 'Bloqueada',
};

const STATUS_COLORS: Record<Step['status'], string> = {
  pending: colors.muted,
  assigned: colors.indigo,
  in_progress: '#D97706',
  completed: '#16A34A',
  completed_with_caveat: '#D97706',
  blocked: colors.red,
};

export function ProcessStepsTimeline({
  steps,
  labels,
  teamById,
  highlightStepIds = [],
  onCompleteStep,
  readOnly = true,
}: ProcessStepsTimelineProps) {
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
          onCompleteStep &&
          highlighted &&
          step.status !== 'completed' &&
          step.status !== 'completed_with_caveat';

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
              <View style={[styles.statusBadge, { backgroundColor: `${STATUS_COLORS[step.status]}18` }]}>
                <Text style={[styles.statusText, { color: STATUS_COLORS[step.status] }]}>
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
              <Text style={styles.meta}>
                <MaterialCommunityIcons name="clock-outline" size={11} /> {step.estimatedHours}h est.
                {step.actualHours ? ` · ${step.actualHours}h real` : ''}
              </Text>
            </View>
            {step.deadline ? (
              <Text style={styles.meta}>Prazo: {formatDeadline(step.deadline)}</Text>
            ) : null}

            {canComplete ? (
              <Pressable onPress={() => onCompleteStep?.(step.id)}>
                <Text style={styles.completeHint}>Toque para concluir esta etapa</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  card: {
    borderWidth: 1,
    borderColor: colors.midGray,
    borderRadius: 12,
    padding: 12,
    backgroundColor: colors.white,
    gap: 6,
  },
  cardHighlighted: {
    borderColor: colors.indigo,
    backgroundColor: `${colors.indigo}06`,
  },
  cardCaveat: {
    borderColor: '#D97706',
    backgroundColor: '#FEF3C718',
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' },
  label: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.indigo },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  statusText: { fontSize: 10, fontWeight: '700' },
  stepTitle: { fontSize: 13, fontWeight: '600', color: colors.nearBlack },
  depHint: { fontSize: 10, color: colors.muted, fontStyle: 'italic' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  meta: { fontSize: 11, color: colors.darkGray },
  completeHint: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: '700',
    color: colors.indigo,
  },
});
