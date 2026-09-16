import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { Button, Modal, Portal, TextInput, Checkbox } from 'react-native-paper';
import { Step } from '@/types';
import { completeStep, completeStepOnBehalf, getPreviousStepsForReport } from '@/services/processes.service';
import { computeStepDisplayLabels } from '@/domain/step-labels';
import { useAsyncData } from '@/hooks/useApi';
import { useEffortUnit } from '@/hooks/useEffortUnit';
import { useAppTheme } from '@/theme';
import { formatStepLabel, translateKnownError, useI18n } from '@/i18n';
import { useOffline } from '@/offline/OfflineProvider';

interface CompleteStepModalProps {
  step: Step | null;
  userId: string;
  onBehalfUserId?: string;
  teamById: Record<string, string>;
  visible: boolean;
  onDismiss: () => void;
  onCompleted?: () => void;
}

export function CompleteStepModal({
  step,
  userId,
  onBehalfUserId,
  teamById,
  visible,
  onDismiss,
  onCompleted,
}: CompleteStepModalProps) {
  const { styles: __appStyles } = useAppTheme();
  const styles = __appStyles.completeStepModalStyles;
  const { t } = useI18n();
  const effort = useEffortUnit();
  const { offline } = useOffline();
  const [actualHours, setActualHours] = useState('');
  const [reportProblem, setReportProblem] = useState(false);
  const [attributedStepId, setAttributedStepId] = useState('');
  const [problemDescription, setProblemDescription] = useState('');
  const [errors, setErrors] = useState<string[]>([]);

  const { data: previousSteps = [] } = useAsyncData(
    () => (step ? getPreviousStepsForReport(step.id) : Promise.resolve([])),
    [step?.id],
  );

  useEffect(() => {
    if (!visible || !step) return;
    setActualHours('');
    setReportProblem(false);
    setProblemDescription('');
    setAttributedStepId(previousSteps[0]?.id ?? '');
    setErrors([]);
  }, [visible, step, previousSteps]);

  const stepLabel = useMemo(() => {
    if (!step) return '';
    const processSteps = [...previousSteps, step];
    const short = computeStepDisplayLabels(processSteps).get(step.id)?.shortLabel;
    return short ? formatStepLabel(t, short) : step.title;
  }, [step, previousSteps, t]);

  const handleSubmit = async () => {
    if (!step || offline) return;
    try {
      if (onBehalfUserId) {
        await completeStepOnBehalf({
          stepId: step.id,
          onBehalfUserId,
          actualHours: Number(actualHours.replace(',', '.')),
          expectedUpdatedAt: step.updatedAt,
        });
      } else {
        await completeStep({
          stepId: step.id,
          userId,
          actualHours: Number(actualHours.replace(',', '.')),
          expectedUpdatedAt: step.updatedAt,
          inheritedProblem:
            reportProblem && attributedStepId
              ? {
                  attributedStepId,
                  description: problemDescription,
                }
              : undefined,
        });
      }
      onCompleted?.();
      onDismiss();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : t('errors.complete')]);
    }
  };

  if (!step) return null;

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.shell}>
        <Text style={styles.title}>{onBehalfUserId ? t('complete.titleOnBehalf') : t('complete.title')}</Text>
        <Text style={styles.subtitle}>
          {onBehalfUserId
            ? t('complete.subtitleOnBehalf', { name: teamById[onBehalfUserId] ?? onBehalfUserId, step: stepLabel })
            : stepLabel}
        </Text>

        <ScrollView nestedScrollEnabled>
          {errors.map((error) => (
            <Text key={error} style={styles.error}>
              • {translateKnownError(t, error)}
            </Text>
          ))}

          <TextInput
            label={t('complete.actual', { unit: effort.label })}
            value={actualHours}
            onChangeText={setActualHours}
            mode="outlined"
            dense
            keyboardType="decimal-pad"
          />
          <Text style={styles.hint}>{t('complete.actualHint')}</Text>

          {previousSteps.length > 0 && !onBehalfUserId && (
            <Pressable
              onPress={() => setReportProblem((value) => !value)}
              style={styles.problemToggle}
            >
              <Checkbox status={reportProblem ? 'checked' : 'unchecked'} />
              <Text style={styles.problemLabel}>{t('complete.reportProblem')}</Text>
            </Pressable>
          )}

          {reportProblem && previousSteps.length > 0 && !onBehalfUserId && (
            <View style={styles.problemBox}>
              <Text style={styles.fieldLabel}>{t('complete.previousProblem')}</Text>
              {previousSteps.map((prev) => {
                const short = computeStepDisplayLabels(previousSteps).get(prev.id)?.shortLabel;
                const label = short ? formatStepLabel(t, short) : prev.title;
                const selected = attributedStepId === prev.id;
                return (
                  <Pressable
                    key={prev.id}
                    onPress={() => setAttributedStepId(prev.id)}
                    style={[styles.prevChip, selected && styles.prevChipActive]}
                  >
                    <Text style={styles.prevChipText}>
                      {label} — {teamById[prev.assigneeId ?? ''] ?? t('complete.noneAssignee')}
                    </Text>
                  </Pressable>
                );
              })}
              <TextInput
                label={t('complete.describe')}
                value={problemDescription}
                onChangeText={setProblemDescription}
                mode="outlined"
                multiline
                numberOfLines={3}
              />
              <Text style={styles.hint}>{t('complete.problemHint')}</Text>
            </View>
          )}
        </ScrollView>

        <View style={styles.actions}>
          <Button mode="outlined" onPress={onDismiss} style={styles.btn}>
            {t('common.cancel')}
          </Button>
          <Button mode="contained" onPress={handleSubmit} style={styles.btn} disabled={offline}>
            {t('common.complete')}
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}