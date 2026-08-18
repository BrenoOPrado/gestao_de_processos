import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { Button, Modal, Portal, TextInput, Checkbox } from 'react-native-paper';
import { Step } from '@/types';
import { completeStep, getPreviousStepsForReport } from '@/services/processes.service';
import { computeStepDisplayLabels } from '@/domain/step-labels';
import { hasStepTimeEstimate } from '@/domain/step-assignees';
import { useAsyncData } from '@/hooks/useApi';
import { colors } from '@/config/theme';
import { completeStepModalStyles as styles } from '@/config/styles';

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
          <Text style={styles.hint}>
            {hasStepTimeEstimate(step)
              ? `Estimativa original: ${step.estimatedHours}h`
              : 'Esta etapa não tem estimativa de tempo — o valor informado não entra na urgência nem na avaliação.'}
          </Text>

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