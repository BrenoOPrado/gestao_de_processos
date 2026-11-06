import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { Button, Modal, Portal, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ProcessWithSteps, StepCauseAttribution, StepImpactCause, FEEDBACK_SCORE_MAX } from '@/types';
import { computeStepDisplayLabels } from '@/domain/step-labels';
import { hasStepTimeEstimate } from '@/domain/step-assignees';
import { distributeActivityScores, stepsToFeedbackInput } from '@/domain/feedback-engine';
import { submitActivityFeedback } from '@/services/feedback.service';
import { useAppTheme } from '@/theme';
import { formatStepLabel, translateKnownError, useI18n } from '@/i18n';

interface ActivityFeedbackModalProps {
  process: ProcessWithSteps | null;
  managerId: string;
  inheritedProblemStepIds?: string[];
  visible: boolean;
  onDismiss: () => void;
  onSubmitted?: () => void;
}

export function ActivityFeedbackModal({
  process,
  managerId,
  inheritedProblemStepIds = [],
  visible,
  onDismiss,
  onSubmitted,
}: ActivityFeedbackModalProps) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.activityFeedbackModalStyles;
  const { t } = useI18n();
  const [overallScore, setOverallScore] = useState<number | null>(null);
  const [optionalNotes, setOptionalNotes] = useState('');
  const [impacts, setImpacts] = useState<Record<string, StepImpactCause>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    if (!visible) return;
    setOverallScore(null);
    setOptionalNotes('');
    setImpacts({});
    setComments({});
    setErrors([]);
  }, [visible, process?.id]);

  const scoreOptions = useMemo(
    () => Array.from({ length: FEEDBACK_SCORE_MAX + 1 }, (_, index) => index),
    [],
  );

  const labels = useMemo(
    () => (process ? computeStepDisplayLabels(process.steps) : new Map()),
    [process],
  );

  const preview = useMemo(() => {
    if (!process || overallScore == null) return [];
    const attributions: StepCauseAttribution[] = process.steps.map((step) => ({
      stepId: step.id,
      impact: impacts[step.id] ?? 'neutral',
      comment: comments[step.id],
    }));
    return distributeActivityScores({
      processId: process.id,
      managerId,
      category: process.category,
      overallScore,
      steps: stepsToFeedbackInput(process.steps),
      attributions,
      confirmedInheritedProblems: inheritedProblemStepIds,
    });
  }, [process, overallScore, impacts, comments, managerId, inheritedProblemStepIds]);

  const toggleImpact = (stepId: string, impact: StepImpactCause) => {
    setImpacts((current) => ({
      ...current,
      [stepId]: current[stepId] === impact ? 'neutral' : impact,
    }));
  };

  const handleSubmit = () => {
    if (!process || overallScore == null) {
      setErrors([t('activity.pickScore')]);
      return;
    }

    const attributions: StepCauseAttribution[] = process.steps.map((step) => ({
      stepId: step.id,
      impact: impacts[step.id] ?? 'neutral',
      comment: impacts[step.id] === 'negative' ? comments[step.id] : undefined,
    }));

    void submitFeedback(overallScore, attributions);
  };

  const submitFeedback = async (score: number, attributions: StepCauseAttribution[]) => {
    if (!process) return;
    try {
      await submitActivityFeedback({
        processId: process.id,
        overallScore: score,
        attributions,
        optionalNotes: optionalNotes.trim() || undefined,
      });
      onSubmitted?.();
      onDismiss();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : t('errors.feedback')]);
    }
  };

  if (!process) return null;

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.shell}>
        <Text style={styles.title}>{t('activity.title')}</Text>
        <Text style={styles.subtitle}>
          {process.title} · {t(`domain.category.${process.category}`)}
        </Text>

        <ScrollView nestedScrollEnabled style={styles.scroll}>
          {errors.map((error) => (
            <Text key={error} style={styles.error}>
              • {translateKnownError(t, error)}
            </Text>
          ))}

          <Text style={styles.section}>{t('activity.overall', { max: FEEDBACK_SCORE_MAX })}</Text>
          {overallScore == null ? <Text style={styles.hint}>{t('activity.pickScore')}</Text> : null}
          <View style={styles.scoreGrid}>
            {scoreOptions.map((score) => {
              const selected = overallScore === score;
              return (
                <Pressable
                  key={score}
                  onPress={() => {
                    setOverallScore(score);
                    setErrors([]);
                  }}
                  style={[styles.scoreBtn, selected && styles.scoreBtnActive]}
                >
                  <Text style={[styles.scoreBtnText, selected && styles.scoreBtnTextActive]}>
                    {score}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.section}>{t('activity.cause')}</Text>
          <Text style={styles.hint}>{t('activity.causeHint')}</Text>

          {process.steps.map((step) => {
            const short = labels.get(step.id)?.shortLabel;
            const label = short ? formatStepLabel(t, short) : step.title;
            const impact = impacts[step.id] ?? 'neutral';
            const derived = preview.find((item) => item.stepId === step.id);
            const inherited = inheritedProblemStepIds.includes(step.id);
            const countsTowardEvaluation = hasStepTimeEstimate(step);

            return (
              <View key={step.id} style={styles.stepCard}>
                <Text style={styles.stepLabel}>{label}</Text>
                <Text style={styles.stepTitle}>{step.title}</Text>
                {inherited ? (
                  <Text style={styles.inheritedTag}>{t('activity.inherited')}</Text>
                ) : null}
                {!countsTowardEvaluation ? (
                  <Text style={styles.inheritedTag}>{t('activity.noEstimateEval')}</Text>
                ) : (
                  <>
                    <View style={styles.impactRow}>
                      <Pressable
                        onPress={() => toggleImpact(step.id, 'positive')}
                        style={[styles.impactBtn, impact === 'positive' && styles.positive]}
                      >
                        <MaterialCommunityIcons name="thumb-up-outline" size={14} color={colors.indigo} />
                        <Text style={styles.impactText}>{t('activity.positive')}</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => toggleImpact(step.id, 'negative')}
                        style={[styles.impactBtn, impact === 'negative' && styles.negative]}
                      >
                        <MaterialCommunityIcons name="thumb-down-outline" size={14} color={colors.red} />
                        <Text style={styles.impactText}>{t('activity.negative')}</Text>
                      </Pressable>
                    </View>
                    {impact === 'negative' && (
                      <TextInput
                        label={t('activity.justification')}
                        value={comments[step.id] ?? ''}
                        onChangeText={(value) =>
                          setComments((current) => ({ ...current, [step.id]: value }))
                        }
                        mode="outlined"
                        dense
                        multiline
                      />
                    )}
                    {derived ? (
                      <Text style={styles.derived}>
                        {t('activity.derived', {
                          score: derived.score,
                          sign: derived.timeFactor >= 0 ? '+' : '',
                          factor: derived.timeFactor,
                        })}
                      </Text>
                    ) : null}
                  </>
                )}
              </View>
            );
          })}

          <TextInput
            label={t('activity.notes')}
            value={optionalNotes}
            onChangeText={setOptionalNotes}
            mode="outlined"
            multiline
            numberOfLines={3}
          />
        </ScrollView>

        <View style={styles.actions}>
          <Button mode="outlined" onPress={onDismiss} style={styles.btn}>
            {t('common.cancel')}
          </Button>
          <Button mode="contained" onPress={handleSubmit} style={styles.btn} disabled={overallScore == null}>
            {t('activity.submit')}
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}