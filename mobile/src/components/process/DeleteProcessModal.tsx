import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { Button, Modal, Portal } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ProcessWithSteps } from '@/types';
import { processHasCompletedSteps } from '@/domain/process-deletion';
import { deleteProcess } from '@/services/processes.service';
import { useAppTheme } from '@/theme';

type DeletionChoice = 'evaluate' | 'disregard';

interface DeleteProcessModalProps {
  process: ProcessWithSteps | null;
  managerId: string;
  visible: boolean;
  onDismiss: () => void;
  onDeleted?: () => void;
}

export function DeleteProcessModal({
  process,
  managerId,
  visible,
  onDismiss,
  onDeleted,
}: DeleteProcessModalProps) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.deleteProcessModalStyles;
  const [choice, setChoice] = useState<DeletionChoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const hasCompleted = process ? processHasCompletedSteps(process.steps) : false;

  useEffect(() => {
    if (!visible) return;
    setChoice(null);
    setError(null);
    setSubmitting(false);
  }, [visible, process?.id]);

  const handleConfirm = async () => {
    if (!process) return;
    if (hasCompleted && !choice) {
      setError('Escolha se deseja avaliar o que foi feito ou desconsiderar.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await deleteProcess(process.id, managerId, hasCompleted ? choice ?? undefined : undefined);
      onDeleted?.();
      onDismiss();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível excluir o processo.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!process) return null;

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.shell}>
        <Text style={styles.title}>Excluir processo</Text>
        <Text style={styles.subtitle}>{process.title}</Text>

        <ScrollView nestedScrollEnabled style={styles.scroll}>
          {hasCompleted ? (
            <>
              <Text style={styles.body}>
                Algumas etapas já foram concluídas. Escolha o que acontece com o trabalho feito:
              </Text>

              <Pressable
                onPress={() => setChoice('evaluate')}
                style={[styles.option, choice === 'evaluate' && styles.optionActive]}
              >
                <MaterialCommunityIcons
                  name="clipboard-check-outline"
                  size={18}
                  color={choice === 'evaluate' ? colors.indigo : colors.darkGray}
                />
                <View style={styles.optionCopy}>
                  <Text style={styles.optionTitle}>Avaliar o que foi feito</Text>
                  <Text style={styles.optionHint}>
                    Segue o feedback normal, só com as etapas já iniciadas. As não iniciadas não
                    entram na avaliação.
                  </Text>
                </View>
              </Pressable>

              <Pressable
                onPress={() => setChoice('disregard')}
                style={[styles.option, choice === 'disregard' && styles.optionDanger]}
              >
                <MaterialCommunityIcons
                  name="close-circle-outline"
                  size={18}
                  color={choice === 'disregard' ? colors.red : colors.darkGray}
                />
                <View style={styles.optionCopy}>
                  <Text style={styles.optionTitle}>Desconsiderar</Text>
                  <Text style={styles.optionHint}>
                    O processo aparece como cancelado. Quem concluiu etapas pode pedir avaliação ou
                    concordar em desconsiderar em até 7 dias. Sem resposta, a desconsideração é
                    automática.
                  </Text>
                </View>
              </Pressable>
            </>
          ) : (
            <Text style={styles.body}>
              Nenhuma etapa foi concluída. A exclusão remove esta demanda, sem impacto em
              avaliações ou no histórico de eficiência.
            </Text>
          )}

          {error ? <Text style={styles.error}>{error}</Text> : null}
        </ScrollView>

        <View style={styles.actions}>
          <Button mode="outlined" onPress={onDismiss} style={styles.actionBtn} disabled={submitting}>
            Voltar
          </Button>
          <Button
            mode="contained"
            onPress={() => void handleConfirm()}
            style={styles.actionBtn}
            buttonColor={colors.red}
            loading={submitting}
            disabled={submitting}
          >
            Confirmar
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}
