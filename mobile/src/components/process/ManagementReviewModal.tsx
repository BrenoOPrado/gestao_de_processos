import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { Button, Modal, Portal, TextInput } from 'react-native-paper';
import {
  FEEDBACK_SCORE_MAX,
  ManagementReviewAnswer,
  ManagementReviewPending,
  MANAGEMENT_REVIEW_JUSTIFICATION_MIN,
} from '@/types';
import { submitManagementReview } from '@/services/management-review.service';
import { useAppTheme } from '@/theme';
import { translateKnownError, translateReviewPrompt, useI18n } from '@/i18n';

interface ManagementReviewModalProps {
  review: ManagementReviewPending | null;
  visible: boolean;
  onDismiss: () => void;
  onSubmitted?: () => void;
}

const SCORE_OPTIONS = Array.from({ length: FEEDBACK_SCORE_MAX + 1 }, (_, index) => index);

export function ManagementReviewModal({
  review,
  visible,
  onDismiss,
  onSubmitted,
}: ManagementReviewModalProps) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.managementReviewStyles;
  const { t } = useI18n();
  const [scores, setScores] = useState<Record<string, number>>({});
  const [justifications, setJustifications] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const topics = review?.topics ?? [];

  const ready = useMemo(() => {
    if (!review) return false;
    return topics.every((topic) => {
      const score = scores[topic.id];
      const text = (justifications[topic.id] ?? '').trim();
      return Number.isInteger(score) && text.length >= MANAGEMENT_REVIEW_JUSTIFICATION_MIN;
    });
  }, [justifications, review, scores, topics]);

  const handleSubmit = async () => {
    if (!review) return;
    setSaving(true);
    setError(null);
    const answers: ManagementReviewAnswer[] = topics.map((topic) => ({
      topicId: topic.id,
      score: scores[topic.id],
      justification: (justifications[topic.id] ?? '').trim(),
    }));
    try {
      await submitManagementReview(review.cycleId, answers);
      setScores({});
      setJustifications({});
      onSubmitted?.();
      onDismiss();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('errors.review'));
    } finally {
      setSaving(false);
    }
  };

  if (!review) return null;

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.shell}>
        <Text style={styles.title}>{t('review.title')}</Text>
        <Text style={styles.subtitle}>{t('review.subtitle')}</Text>

        <ScrollView nestedScrollEnabled style={styles.scroll}>
          {error ? <Text style={styles.error}>{translateKnownError(t, error)}</Text> : null}
          {topics.map((topic, index) => {
            const selected = scores[topic.id];
            return (
              <View key={topic.id} style={styles.topicCard}>
                <View style={styles.topicHeader}>
                  <Text style={styles.topicIndex}>{index + 1}</Text>
                  <Text style={styles.topicPrompt}>{translateReviewPrompt(t, topic.prompt)}</Text>
                </View>
                <View style={styles.scoreGrid}>
                  {SCORE_OPTIONS.map((score) => {
                    const active = selected === score;
                    return (
                      <Pressable
                        key={score}
                        onPress={() => setScores((current) => ({ ...current, [topic.id]: score }))}
                        style={[styles.scoreBtn, active && styles.scoreBtnActive]}
                      >
                        <Text style={[styles.scoreBtnText, active && styles.scoreBtnTextActive]}>
                          {score}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <TextInput
                  label={t('review.justification')}
                  value={justifications[topic.id] ?? ''}
                  onChangeText={(value) =>
                    setJustifications((current) => ({ ...current, [topic.id]: value }))
                  }
                  mode="outlined"
                  multiline
                  dense
                />
              </View>
            );
          })}
        </ScrollView>

        <View style={styles.actions}>
          <Button mode="outlined" onPress={onDismiss} disabled={saving} style={styles.btn}>
            {t('common.cancel')}
          </Button>
          <Button
            mode="contained"
            onPress={() => void handleSubmit()}
            loading={saving}
            disabled={saving || !ready}
            style={styles.btn}
            buttonColor={colors.indigo}
          >
            {t('common.confirm')}
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}
