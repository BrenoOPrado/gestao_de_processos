import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { Button, Modal, Portal, TextInput, Checkbox } from 'react-native-paper';
import { Step } from '@/types';
import { completeStep, getPreviousStepsForReport } from '@/services/processes.service';
import { computeStepDisplayLabels } from '@/domain/step-labels';
import { useAsyncData } from '@/hooks/useApi';
import { colors } from '@/config/theme';

interface CompleteStepModalProps {
  step: Step | null;
  userId: string;
  teamById: Record<string, string>;
  visible: boolean;
  onDismiss: () => void;
  onCompleted?: () => void;
}

export function CompleteStepModal({
  step,
  userId,
  teamById,
  visible,
  onDismiss,
  onCompleted,
}: CompleteStepModalProps) {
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
    return computeStepDisplayLabels(processSteps).get(step.id)?.displayLabel ?? step.title;
  }, [step, previousSteps]);

  const handleSubmit = async () => {
    if (!step) return;
    try {
      await completeStep({
        stepId: step.id,
        userId,
        actualHours: Number(actualHours.replace(',', '.')),
        inheritedProblem:
          reportProblem && attributedStepId
            ? {
                attributedStepId,
                description: problemDescription,
              }
            : undefined,
      });
      onCompleted?.();
      onDismiss();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : 'Falha ao concluir etapa.']);
    }
  };

  if (!step) return null;

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.shell}>
        <Text style={styles.title}>Concluir etapa</Text>
        <Text style={styles.subtitle}>{stepLabel}</Text>

        <ScrollView nestedScrollEnabled>
          {errors.map((error) => (
            <Text key={error} style={styles.error}>
              • {error}
            </Text>
          ))}

          <TextInput
            label="Tempo real gasto (horas) *"
            value={actualHours}
            onChangeText={setActualHours}
            mode="outlined"
            dense
            keyboardType="decimal-pad"
          />
          <Text style={styles.hint}>Estimativa original: {step.estimatedHours}h</Text>

          {previousSteps.length > 0 && (
            <Pressable
              onPress={() => setReportProblem((value) => !value)}
              style={styles.problemToggle}
            >
              <Checkbox status={reportProblem ? 'checked' : 'unchecked'} />
              <Text style={styles.problemLabel}>
                Encontrei problema decorrente da etapa anterior
              </Text>
            </Pressable>
          )}

          {reportProblem && previousSteps.length > 0 && (
            <View style={styles.problemBox}>
              <Text style={styles.fieldLabel}>Etapa anterior com problema</Text>
              {previousSteps.map((prev) => {
                const label =
                  computeStepDisplayLabels(previousSteps).get(prev.id)?.displayLabel ?? prev.title;
                const selected = attributedStepId === prev.id;
                return (
                  <Pressable
                    key={prev.id}
                    onPress={() => setAttributedStepId(prev.id)}
                    style={[styles.prevChip, selected && styles.prevChipActive]}
                  >
                    <Text style={styles.prevChipText}>
                      {label} — {teamById[prev.assigneeId ?? ''] ?? 'Sem responsável'}
                    </Text>
                  </Pressable>
                );
              })}
              <TextInput
                label="Descreva o impedimento *"
                value={problemDescription}
                onChangeText={setProblemDescription}
                mode="outlined"
                multiline
                numberOfLines={3}
              />
              <Text style={styles.hint}>
                O gestor e os responsáveis pela etapa anterior serão notificados. A etapa ficará
                concluída com ressalva até validação.
              </Text>
            </View>
          )}
        </ScrollView>

        <View style={styles.actions}>
          <Button mode="outlined" onPress={onDismiss} style={styles.btn}>
            Cancelar
          </Button>
          <Button mode="contained" onPress={handleSubmit} style={styles.btn}>
            Concluir
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  shell: {
    margin: 20,
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 20,
    gap: 10,
    maxHeight: '90%',
  },
  title: { fontSize: 18, fontWeight: '700', color: colors.nearBlack },
  subtitle: { fontSize: 12, color: colors.muted, marginBottom: 8 },
  hint: { fontSize: 11, color: colors.muted, marginTop: 4, marginBottom: 8 },
  error: { fontSize: 11, color: colors.red, marginBottom: 4 },
  problemToggle: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  problemLabel: { flex: 1, fontSize: 12, fontWeight: '600', color: colors.nearBlack },
  problemBox: { gap: 8, marginTop: 4 },
  fieldLabel: { fontSize: 11, fontWeight: '600', color: colors.darkGray },
  prevChip: {
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.midGray,
  },
  prevChipActive: { borderColor: colors.indigo, backgroundColor: `${colors.indigo}10` },
  prevChipText: { fontSize: 11, color: colors.darkGray },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  btn: { flex: 1 },
});
