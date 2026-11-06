import React from 'react';
import { Text, ScrollView } from 'react-native';
import { Button, Modal, Portal } from 'react-native-paper';
import { useAppTheme } from '@/theme';
import { useI18n } from '@/i18n';
import { StepCommentsThread } from '@/components/process/StepCommentsThread';

interface StepCommentsModalProps {
  processId: string | null;
  stepId: string | null;
  stepTitle?: string;
  currentUserId: string;
  teamById: Record<string, string>;
  visible: boolean;
  onDismiss: () => void;
}

export function StepCommentsModal({
  processId,
  stepId,
  stepTitle,
  currentUserId,
  teamById,
  visible,
  onDismiss,
}: StepCommentsModalProps) {
  const { styles: __appStyles } = useAppTheme();
  const styles = __appStyles.stepCommentsModalStyles;
  const { t } = useI18n();

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.shell}>
        <Text style={styles.title}>{t('comments.title')}</Text>
        {stepTitle ? <Text style={styles.subtitle}>{stepTitle}</Text> : null}

        <ScrollView nestedScrollEnabled style={styles.list}>
          {visible && processId && stepId ? (
            <StepCommentsThread
              processId={processId}
              stepId={stepId}
              currentUserId={currentUserId}
              teamById={teamById}
            />
          ) : null}
        </ScrollView>

        <Button mode="outlined" onPress={onDismiss} style={styles.btn}>
          {t('common.close')}
        </Button>
      </Modal>
    </Portal>
  );
}
