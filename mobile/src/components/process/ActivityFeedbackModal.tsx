import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { Button, Modal, Portal, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ProcessWithSteps, StepCauseAttribution, StepImpactCause, CATEGORY_LABELS, FEEDBACK_SCORE_MAX } from '@/types';
import { computeStepDisplayLabels } from '@/domain/step-labels';
import { distributeActivityScores, stepsToFeedbackInput } from '@/domain/feedback-engine';
import { submitActivityFeedback } from '@/services/feedback.service';
import { colors } from '@/config/theme';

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
  const [overallScore, setOverallScore] = useState('8');
  const [optionalNotes, setOptionalNotes] = useState('');
  const [impacts, setImpacts] = useState<Record<string, StepImpactCause>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<string[]>([]);

  const labels = useMemo(
    () => (process ? computeStepDisplayLabels(process.steps) : new Map()),
    [process],
  );

  const preview = useMemo(() => {
    if (!process) return [];
    const score = Number(overallScore.replace(',', '.'));
    if (Number.isNaN(score)) return [];
    const attributions: StepCauseAttribution[] = process.steps.map((step) => ({
      stepId: step.id,
      impact: impacts[step.id] ?? 'neutral',
      comment: comments[step.id],
    }));
    return distributeActivityScores({
      processId: process.id,
      managerId,
      category: process.category,
      overallScore: score,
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
    if (!process) return;
    const score = Number(overallScore.replace(',', '.'));
    if (Number.isNaN(score) || score < 0 || score > FEEDBACK_SCORE_MAX) {
      setErrors([`Informe uma nota entre 0 e ${FEEDBACK_SCORE_MAX}.`]);
      return;
    }

    const attributions: StepCauseAttribution[] = process.steps.map((step) => ({
      stepId: step.id,
      impact: impacts[step.id] ?? 'neutral',
      comment: impacts[step.id] === 'negative' ? comments[step.id] : undefined,
    }));

    void submitFeedback(score, attributions);
  };

  const submitFeedback = async (score: number, attributions: StepCauseAttribution[]) => {
    if (!process) return;
    try {
      await submitActivityFeedback({
        processId: process.id,
        managerId,
        overallScore: score,
        attributions,
        optionalNotes: optionalNotes.trim() || undefined,
      });
      onSubmitted?.();
      onDismiss();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : 'Falha ao registrar feedback.']);
    }
  };

  if (!process) return null;

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.shell}>
        <Text style={styles.title}>Avaliar atividade</Text>
        <Text style={styles.subtitle}>
          {process.title} · {CATEGORY_LABELS[process.category]}
        </Text>

        <ScrollView nestedScrollEnabled style={styles.scroll}>
          {errors.map((error) => (
            <Text key={error} style={styles.error}>
              • {error}
            </Text>
          ))}

          <TextInput
            label={`Nota geral (0–${FEEDBACK_SCORE_MAX}) *`}
            value={overallScore}
            onChangeText={setOverallScore}
            mode="outlined"
            dense
            keyboardType="decimal-pad"
          />

          <Text style={styles.section}>Atribuição de causa por etapa</Text>
          <Text style={styles.hint}>
            Marque etapas que impactaram positiva ou negativamente. Neutras recebem a nota geral.
            O tempo real vs estimado também ajusta a nota derivada.
          </Text>

          {process.steps.map((step) => {
            const label = labels.get(step.id)?.displayLabel ?? step.title;
            const impact = impacts[step.id] ?? 'neutral';
            const derived = preview.find((item) => item.stepId === step.id);
            const inherited = inheritedProblemStepIds.includes(step.id);

            return (
              <View key={step.id} style={styles.stepCard}>
                <Text style={styles.stepLabel}>{label}</Text>
                <Text style={styles.stepTitle}>{step.title}</Text>
                {inherited ? (
                  <Text style={styles.inheritedTag}>Impedimento confirmado nesta etapa</Text>
                ) : null}
                <View style={styles.impactRow}>
                  <Pressable
                    onPress={() => toggleImpact(step.id, 'positive')}
                    style={[styles.impactBtn, impact === 'positive' && styles.positive]}
                  >
                    <MaterialCommunityIcons name="thumb-up-outline" size={14} color={colors.indigo} />
                    <Text style={styles.impactText}>Positivo</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => toggleImpact(step.id, 'negative')}
                    style={[styles.impactBtn, impact === 'negative' && styles.negative]}
                  >
                    <MaterialCommunityIcons name="thumb-down-outline" size={14} color={colors.red} />
                    <Text style={styles.impactText}>Negativo</Text>
                  </Pressable>
                </View>
                {impact === 'negative' && (
                  <TextInput
                    label="Justificativa (obrigatória) *"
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
                    Nota derivada: {derived.score} · tempo {derived.timeFactor >= 0 ? '+' : ''}
                    {derived.timeFactor}
                  </Text>
                ) : null}
              </View>
            );
          })}

          <TextInput
            label="Observações gerais (opcional)"
            value={optionalNotes}
            onChangeText={setOptionalNotes}
            mode="outlined"
            multiline
            numberOfLines={3}
          />
        </ScrollView>

        <View style={styles.actions}>
          <Button mode="outlined" onPress={onDismiss} style={styles.btn}>
            Cancelar
          </Button>
          <Button mode="contained" onPress={handleSubmit} style={styles.btn}>
            Registrar feedback
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  shell: {
    margin: 16,
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    maxHeight: '92%',
    gap: 8,
  },
  scroll: { maxHeight: 480 },
  title: { fontSize: 18, fontWeight: '700', color: colors.nearBlack },
  subtitle: { fontSize: 12, color: colors.muted },
  section: { fontSize: 13, fontWeight: '700', marginTop: 8, color: colors.nearBlack },
  hint: { fontSize: 11, color: colors.muted, lineHeight: 16, marginBottom: 8 },
  error: { fontSize: 11, color: colors.red },
  stepCard: {
    borderWidth: 1,
    borderColor: colors.midGray,
    borderRadius: 10,
    padding: 10,
    gap: 6,
    marginBottom: 8,
  },
  stepLabel: { fontSize: 11, fontWeight: '700', color: colors.indigo },
  stepTitle: { fontSize: 12, fontWeight: '600' },
  inheritedTag: { fontSize: 10, color: '#D97706', fontWeight: '600' },
  impactRow: { flexDirection: 'row', gap: 8 },
  impactBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.midGray,
  },
  positive: { borderColor: colors.indigo, backgroundColor: `${colors.indigo}10` },
  negative: { borderColor: colors.red, backgroundColor: `${colors.red}10` },
  impactText: { fontSize: 11, fontWeight: '600' },
  derived: { fontSize: 10, color: colors.muted },
  actions: { flexDirection: 'row', gap: 8 },
  btn: { flex: 1 },
});
