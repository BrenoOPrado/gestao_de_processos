import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Button, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { BackButton } from '@/components/layout/BackButton';
import { managerHomeHref } from '@/navigation/safe-back';
import { Avatar } from '@/components/ui/Avatar';
import { useCurrentUser, useProcessesStore } from '@/stores';
import { useAppTheme } from '@/theme';
import { countLabel, translateKnownError, translateReviewPrompt, useI18n } from '@/i18n';
import {
  addManagementReviewTopic,
  getManagementReviewDashboard,
  removeManagementReviewTopic,
  requestManagementReview,
  updateManagementReviewFrequency,
  updateManagementReviewTopic,
} from '@/services/management-review.service';
import { useAsyncData } from '@/hooks/useApi';
import {
  MANAGEMENT_REVIEW_FREQUENCIES,
  ManagementReviewAnonymousTopicResult,
  ManagementReviewTopic,
  getEfficiencyPresentation,
} from '@/types';

export default function ProfileScreen() {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.profileScreenStyles;
  const { t } = useI18n();
  const user = useCurrentUser();
  const notifyChange = useProcessesStore((s) => s.notifyChange);
  const version = useProcessesStore((state) => state.version);
  const [tick, setTick] = useState(0);
  const { data: dashboard, error, refetch } = useAsyncData(
    () => getManagementReviewDashboard(),
    [version, tick],
  );

  if (!user) return null;

  const efficiencyBand = getEfficiencyPresentation(dashboard?.efficiency ?? 0);

  return (
    <ScrollView style={__appStyles.screenFill} contentContainerStyle={styles.content}>
      <BackButton onPress={() => router.navigate(managerHomeHref())} />
      <Card style={styles.headerCard}>
        <Avatar name={user.name} size="lg" />
        <View>
          <Text style={styles.name}>{user.name}</Text>
          <Text style={styles.role}>{user.jobTitle}</Text>
        </View>
      </Card>

      <Card style={[styles.scoreCard, { borderColor: `${efficiencyBand.color}55` }]}>
        <Text style={styles.scoreLabel}>{t('profile.managementLabel')}</Text>
        <Text style={[styles.scoreValue, { color: efficiencyBand.color }]}>
          {efficiencyBand.band === 'none'
            ? t(`domain.efficiency.${efficiencyBand.band}`)
            : `${dashboard?.efficiency ?? 0}%`}
        </Text>
        <Text style={styles.scoreHint}>
          {efficiencyBand.band === 'none'
            ? t('profile.noAnonymous')
            : t(
                (dashboard?.responseCount ?? 0) === 1
                  ? 'profile.anonymousScore'
                  : 'profile.anonymousScoreMany',
                {
                  band: t(`domain.efficiency.${efficiencyBand.band}`),
                  count: dashboard?.responseCount ?? 0,
                },
              )}
        </Text>
      </Card>

      {error ? <Text style={styles.effortError}>{translateKnownError(t, error)}</Text> : null}

      {dashboard ? (
        <ManagementReviewSettings
          dashboard={dashboard}
          onChanged={() => {
            setTick((value) => value + 1);
            notifyChange();
            refetch();
          }}
        />
      ) : null}
    </ScrollView>
  );
}

function ManagementReviewSettings({
  dashboard,
  onChanged,
}: {
  dashboard: Awaited<ReturnType<typeof getManagementReviewDashboard>>;
  onChanged: () => void;
}) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.profileScreenStyles;
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingPrompt, setEditingPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const topics = useMemo(() => sortReviewTopics(dashboard.topics), [dashboard.topics]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setPrompt('');
      setAdding(false);
      setEditingId(null);
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('errors.save'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {dashboard.history.length > 0 ? (
        <View style={styles.historyGroup}>
          <Pressable onPress={() => setHistoryOpen((visible) => !visible)} style={styles.historyToggle}>
            <View style={styles.historyToggleCopy}>
              <Text style={styles.historyToggleTitle}>{t('profile.anonymousHistory')}</Text>
              <Text style={styles.historyToggleHint}>
                {countLabel(t, 'profile.cycleOne', 'profile.cycleMany', dashboard.history.length)}
              </Text>
            </View>
            <MaterialCommunityIcons
              name={historyOpen ? 'chevron-up' : 'chevron-down'}
              size={20}
              color={colors.muted}
            />
          </Pressable>
          {historyOpen
            ? dashboard.history.map((item) => (
                <Card key={item.cycleId} style={styles.historyCard}>
                  <Text style={styles.historyProcessMeta}>
                    {item.responseCount === 1
                      ? t('profile.cycleMeta', { count: item.responseCount, avg: (item.averageScore ?? 0).toFixed(1) })
                      : t('profile.cycleMetaMany', { count: item.responseCount, avg: (item.averageScore ?? 0).toFixed(1) })}
                  </Text>
                  <TopicResults topics={item.topics} />
                </Card>
              ))
            : null}
        </View>
      ) : null}

      {!open ? (
        <Button
          mode="contained"
          icon="star-outline"
          onPress={() => setOpen(true)}
          contentStyle={styles.reviewOpenButton}
        >
          {t('profile.review')}
        </Button>
      ) : (
        <Card style={styles.effortCard}>
          <Text style={styles.effortTitle}>{t('profile.review')}</Text>

          <View style={styles.reviewTheme}>
            <View style={styles.reviewThemeHeader}>
              <MaterialCommunityIcons name="progress-clock" size={16} color={colors.indigo} />
              <Text style={styles.reviewThemeTitle}>{t('profile.reviewOpen')}</Text>
            </View>
            {dashboard.openCycle ? (
              <>
                <Text style={styles.reviewMeta}>
                  {dashboard.openCycle.expectedCount === 1
                    ? t('profile.reviewProgress', {
                        done: dashboard.openCycle.responseCount,
                        total: dashboard.openCycle.expectedCount,
                      })
                    : t('profile.reviewProgressMany', {
                        done: dashboard.openCycle.responseCount,
                        total: dashboard.openCycle.expectedCount,
                      })}
                </Text>
                <TopicResults topics={dashboard.openCycle.topics} />
              </>
            ) : (
              <Text style={styles.reviewMeta}>{t('profile.noOpenReview')}</Text>
            )}
          </View>

          <View style={styles.reviewTheme}>
            <View style={styles.reviewThemeHeader}>
              <MaterialCommunityIcons name="calendar-month-outline" size={16} color={colors.indigo} />
              <Text style={styles.reviewThemeTitle}>{t('profile.frequency')}</Text>
            </View>
            <View style={styles.freqWrap}>
              {MANAGEMENT_REVIEW_FREQUENCIES.map((frequency) => {
                const active = dashboard.settings.frequency === frequency;
                return (
                  <Pressable
                    key={frequency}
                    onPress={() => void run(() => updateManagementReviewFrequency(frequency))}
                    style={[styles.freqChip, active && styles.freqChipActive]}
                  >
                    <Text style={[styles.freqChipText, active && styles.freqChipTextActive]}>
                      {t(`domain.reviewFrequency.${frequency}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Button
              mode="contained"
              onPress={() => void run(() => requestManagementReview())}
              loading={busy}
              disabled={busy || Boolean(dashboard.openCycle)}
            >
              {t('profile.requestReview')}
            </Button>
            {dashboard.openCycle ? (
              <Text style={styles.effortHint}>
                {t('profile.openCycleHint')}
              </Text>
            ) : null}
          </View>

          <View style={styles.reviewTheme}>
            <View style={styles.reviewThemeHeader}>
              <MaterialCommunityIcons name="format-list-bulleted" size={16} color={colors.indigo} />
              <Text style={styles.reviewThemeTitle}>{t('profile.topics')}</Text>
            </View>
            <View style={styles.reviewTopicList}>
              {topics.map((topic, index) => (
                <View key={topic.id} style={styles.reviewTopicCard}>
                  {editingId === topic.id ? (
                    <View style={styles.reviewEditBox}>
                      <TextInput
                        value={editingPrompt}
                        onChangeText={setEditingPrompt}
                        mode="outlined"
                        dense
                      />
                      <View style={styles.effortActions}>
                        <Button
                          mode="outlined"
                          onPress={() => setEditingId(null)}
                          style={styles.effortActionButton}
                        >
                          {t('common.cancel')}
                        </Button>
                        <Button
                          mode="contained"
                          onPress={() => void run(() => updateManagementReviewTopic(topic.id, editingPrompt))}
                          loading={busy}
                          style={styles.effortActionButton}
                        >
                          {t('common.confirm')}
                        </Button>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewTopicIndex}>{index + 1}</Text>
                      <Text style={styles.reviewTopicPrompt}>{translateReviewPrompt(t, topic.prompt)}</Text>
                      {topic.isDefault ? (
                        <Text style={styles.reviewTopicBadge}>{t('profile.defaultTopic')}</Text>
                      ) : (
                        <View style={styles.reviewTopicActions}>
                          <Pressable
                            onPress={() => {
                              setEditingId(topic.id);
                              setEditingPrompt(topic.prompt);
                            }}
                            style={styles.reviewIconBtn}
                            accessibilityLabel={t('profile.editTopic')}
                          >
                            <MaterialCommunityIcons name="pencil-outline" size={18} color={colors.indigo} />
                          </Pressable>
                          <Pressable
                            onPress={() => void run(() => removeManagementReviewTopic(topic.id))}
                            style={styles.reviewIconBtn}
                            accessibilityLabel={t('profile.deleteTopic')}
                          >
                            <MaterialCommunityIcons name="delete-outline" size={18} color={colors.red} />
                          </Pressable>
                        </View>
                      )}
                    </View>
                  )}
                </View>
              ))}
            </View>

            {adding ? (
              <>
                <TextInput
                  label={t('profile.newTopic')}
                  value={prompt}
                  onChangeText={setPrompt}
                  mode="outlined"
                  dense
                />
                <View style={styles.effortActions}>
                  <Button
                    mode="outlined"
                    onPress={() => {
                      setAdding(false);
                      setPrompt('');
                    }}
                    style={styles.effortActionButton}
                  >
                    {t('common.cancel')}
                  </Button>
                  <Button
                    mode="contained"
                    onPress={() => void run(() => addManagementReviewTopic(prompt))}
                    loading={busy}
                    disabled={busy || !prompt.trim()}
                    style={styles.effortActionButton}
                  >
                    {t('common.confirm')}
                  </Button>
                </View>
              </>
            ) : (
              <Pressable
                onPress={() => setAdding(true)}
                style={styles.reviewAddButton}
                accessibilityLabel={t('profile.addTopic')}
              >
                <MaterialCommunityIcons name="plus" size={24} color={colors.onIndigo} />
              </Pressable>
            )}
          </View>

          {error ? <Text style={styles.effortError}>{translateKnownError(t, error)}</Text> : null}
          <Button mode="text" onPress={() => setOpen(false)}>
            {t('common.close')}
          </Button>
        </Card>
      )}
    </>
  );
}

function sortReviewTopics(topics: ManagementReviewTopic[]): ManagementReviewTopic[] {
  return [...topics].sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

function TopicResults({ topics }: { topics: ManagementReviewAnonymousTopicResult[] }) {
  const { styles: __appStyles } = useAppTheme();
  const styles = __appStyles.profileScreenStyles;
  const { t } = useI18n();
  return (
    <View style={styles.reviewTopicList}>
      {topics.map((topic, index) => (
        <View key={topic.topicId} style={styles.reviewTopicCard}>
          <View style={styles.reviewRow}>
            <Text style={styles.reviewTopicIndex}>{index + 1}</Text>
            <Text style={styles.reviewTopicPrompt}>{translateReviewPrompt(t, topic.prompt)}</Text>
          </View>
          <Text style={styles.reviewAvg}>
            {topic.averageScore === null
              ? t('profile.noScores')
              : topic.responseCount === 1
                ? t('profile.avgScores', { avg: topic.averageScore.toFixed(1), count: topic.responseCount })
                : t('profile.avgScoresMany', { avg: topic.averageScore.toFixed(1), count: topic.responseCount })}
          </Text>
          {topic.justificationsHidden ? (
            <Text style={styles.effortHint}>
              {t('profile.justificationsHidden')}
            </Text>
          ) : (
            (topic.justifications ?? []).map((text, justificationIndex) => (
              <Text key={`${topic.topicId}-${justificationIndex}`} style={styles.reviewJust}>
                “{text}”
              </Text>
            ))
          )}
        </View>
      ))}
    </View>
  );
}
