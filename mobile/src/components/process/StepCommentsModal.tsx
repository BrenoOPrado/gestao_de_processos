import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { Button, Modal, Portal, TextInput } from 'react-native-paper';
import { StepComment, canMutateStepComment } from '@/types';
import { useAppTheme } from '@/theme';
import { useI18n, translateKnownError } from '@/i18n';
import { useOffline } from '@/offline/OfflineProvider';
import {
  createStepComment,
  deleteStepComment,
  listStepComments,
  updateStepComment,
} from '@/services/processes.service';
import { useAsyncData } from '@/hooks/useApi';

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
  const { offline } = useOffline();
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: comments = [], refetch } = useAsyncData(
    () => (visible && processId && stepId ? listStepComments(processId, stepId) : Promise.resolve([])),
    [visible, processId, stepId],
  );

  const sorted = useMemo(
    () => [...comments].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [comments],
  );

  const reset = () => {
    setDraft('');
    setEditingId(null);
    setError(null);
  };

  const handleSubmit = async () => {
    if (!processId || !stepId || offline) return;
    const content = draft.trim();
    if (!content) return;
    setBusy(true);
    setError(null);
    try {
      if (editingId) {
        await updateStepComment(editingId, content);
      } else {
        await createStepComment(processId, stepId, content);
      }
      reset();
      refetch();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('errors.save'));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (comment: StepComment) => {
    if (offline) return;
    setBusy(true);
    setError(null);
    try {
      await deleteStepComment(comment.id);
      if (editingId === comment.id) reset();
      refetch();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('errors.save'));
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (comment: StepComment) => {
    setEditingId(comment.id);
    setDraft(comment.content);
  };

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.shell}>
        <Text style={styles.title}>{t('comments.title')}</Text>
        {stepTitle ? <Text style={styles.subtitle}>{stepTitle}</Text> : null}

        <ScrollView nestedScrollEnabled style={styles.list}>
          {error ? <Text style={styles.error}>{translateKnownError(t, error)}</Text> : null}
          {sorted.length === 0 ? <Text style={styles.empty}>{t('comments.empty')}</Text> : null}
          {sorted.map((comment) => {
            const canMutate = canMutateStepComment(comment, currentUserId);
            const author = teamById[comment.authorId] ?? comment.authorId;
            return (
              <View key={comment.id} style={styles.item}>
                <Text style={styles.author}>{author}</Text>
                {comment.deletedAt ? (
                  <Text style={styles.deleted}>{t('comments.deleted')}</Text>
                ) : (
                  <Text style={styles.body}>{comment.content}</Text>
                )}
                {comment.editedAt && !comment.deletedAt ? (
                  <Text style={styles.meta}>{t('comments.edited')}</Text>
                ) : null}
                {canMutate && !offline ? (
                  <View style={styles.itemActions}>
                    <Pressable onPress={() => startEdit(comment)}>
                      <Text style={styles.action}>{t('common.edit')}</Text>
                    </Pressable>
                    <Pressable onPress={() => void handleDelete(comment)}>
                      <Text style={styles.actionDanger}>{t('common.delete')}</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
        </ScrollView>

        <TextInput
          label={editingId ? t('comments.editLabel') : t('comments.input')}
          value={draft}
          onChangeText={setDraft}
          mode="outlined"
          multiline
          disabled={offline}
        />
        {offline ? <Text style={styles.hint}>{t('offline.viewOnly')}</Text> : null}

        <View style={styles.actions}>
          <Button mode="outlined" onPress={onDismiss} style={styles.btn}>
            {t('common.close')}
          </Button>
          <Button
            mode="contained"
            onPress={() => void handleSubmit()}
            loading={busy}
            disabled={offline || busy || !draft.trim()}
            style={styles.btn}
          >
            {editingId ? t('common.save') : t('comments.send')}
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}
