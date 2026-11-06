import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { Button, Modal, Portal } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ProcessWithSteps } from '@/types';
import { processHasCompletedSteps } from '@/domain/process-deletion';
import { deleteProcess } from '@/services/processes.service';
import { useAppTheme } from '@/theme';
import { translateKnownError, useI18n } from '@/i18n';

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
  const { t } = useI18n();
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
      setError(t('errors.deletionChoice'));
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await deleteProcess(process.id, managerId, hasCompleted ? choice ?? undefined : undefined);
      onDeleted?.();
      onDismiss();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('errors.deleteProcess'));
    } finally {
      setSubmitting(false);
    }
  };

  if (!process) return null;

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.shell}>
        <Text style={styles.title}>{t('deleteModal.title')}</Text>
        <Text style={styles.subtitle}>{process.title}</Text>

        <ScrollView nestedScrollEnabled style={styles.scroll}>
          {hasCompleted ? (
            <>
              <Text style={styles.body}>{t('deleteModal.body')}</Text>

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
                  <Text style={styles.optionTitle}>{t('deleteModal.evaluate')}</Text>
                  <Text style={styles.optionHint}>{t('deleteModal.evaluateHint')}</Text>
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
                  <Text style={styles.optionTitle}>{t('deleteModal.disregard')}</Text>
                  <Text style={styles.optionHint}>{t('deleteModal.disregardHint')}</Text>
                </View>
              </Pressable>
            </>
          ) : (
            <Text style={styles.body}>{t('deleteModal.noneCompleted')}</Text>
          )}

          {error ? <Text style={styles.error}>{translateKnownError(t, error)}</Text> : null}
        </ScrollView>

        <View style={styles.actions}>
          <Button mode="outlined" onPress={onDismiss} style={styles.actionBtn} disabled={submitting}>
            {t('common.back')}
          </Button>
          <Button
            mode="contained"
            onPress={() => void handleConfirm()}
            style={styles.actionBtn}
            buttonColor={colors.red}
            loading={submitting}
            disabled={submitting}
          >
            {t('deleteModal.confirmAction')}
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}
