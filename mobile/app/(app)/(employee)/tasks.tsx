import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { CategoryTag } from '@/components/ui/CategoryTag';
import { CapacityBar } from '@/components/ui/CapacityBar';
import { CompleteStepModal } from '@/components/process/CompleteStepModal';
import { GrantedAccessCard } from '@/components/process/GrantedAccessCard';
import { OverloadConsentModal } from '@/components/process/OverloadConsentModal';
import { ManagementReviewModal } from '@/components/process/ManagementReviewModal';
import { useAppTheme } from '@/theme';
import {
  Step,
  ProcessWithSteps,
  OverloadAssignmentConsentView,
  ManagementReviewPending,
  ProxyCompletionConsentView,
  canCreateProcesses,
  canManageOwnProcesses,
} from '@/types';
import { calculateCapacityPercentage } from '@/domain/workload-engine';
import {
  listActiveStepsForUser,
  getUserWorkloadByProcess,
  listRelatedProcessesForUser,
  listTeam,
  listOverloadConsentsForUser,
  respondOverloadConsent,
  listProxyConsentsForUser,
  respondProxyConsent,
} from '@/services/processes.service';
import { listPendingManagementReviews } from '@/services/management-review.service';
import { getStepAssigneeIds } from '@/domain/step-assignees';
import { computeStepDisplayLabels } from '@/domain/step-labels';
import {
  isStepCurrentlyActionable,
  getIncompletePrerequisites,
} from '@/domain/step-completion';
import { useCurrentUser, useProcessesStore, useAuthStore, useProcessDistributionStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';
import { useEffortUnit } from '@/hooks/useEffortUnit';
import {
  countLabel,
  formatDeadlineLabel,
  formatStepLabel,
  isNoDeadline,
  statusLabel,
  translateKnownError,
  translateReviewPrompt,
  useI18n,
} from '@/i18n';

export default function EmployeeTasksScreen() {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.employeeTasksStyles;
  const reviewStyles = __appStyles.managementReviewStyles;
  const { t } = useI18n();
  const user = useCurrentUser();
  const router = useRouter();
  const version = useProcessesStore((state) => state.version);
  const syncProcesses = useProcessesStore((state) => state.syncFromMock);
  const refreshUser = useAuthStore((state) => state.refreshUser);
  const requestCreateProcess = useProcessDistributionStore((state) => state.requestCreateProcess);
  const allowCreate = user ? canCreateProcesses(user) : false;
  const canManage = user ? canManageOwnProcesses(user) : false;
  const effort = useEffortUnit();

  useFocusEffect(
    useCallback(() => {
      syncProcesses();
      refreshUser();
    }, [syncProcesses, refreshUser]),
  );

  const { data: steps = [] } = useAsyncData(
    () => (user ? listActiveStepsForUser(user.id) : Promise.resolve([])),
    [user?.id, version],
  );
  const { data: processLoads = [] } = useAsyncData(
    async () => {
      if (!user) return [];
      const loads = await getUserWorkloadByProcess(user.id);
      return [...loads].sort((a, b) => b.urgency - a.urgency);
    },
    [user?.id, version],
  );
  const { data: allProcesses = [] } = useAsyncData(
    () => (user ? listRelatedProcessesForUser(user.id) : Promise.resolve([])),
    [user?.id, version],
  );
  const { data: team = [] } = useAsyncData(() => listTeam(), [version]);
  const { data: overloadConsents = [] } = useAsyncData(
    () => (user ? listOverloadConsentsForUser(user.id) : Promise.resolve([])),
    [user?.id, version],
  );
  const { data: proxyConsents = [] } = useAsyncData(
    () => (user ? listProxyConsentsForUser(user.id) : Promise.resolve([])),
    [user?.id, version],
  );
  const { data: pendingReviews = [] } = useAsyncData(
    () => listPendingManagementReviews(),
    [user?.id, version],
  );
  const teamById = Object.fromEntries(team.map((member) => [member.id, member.name]));

  const processById = useMemo(
    () => Object.fromEntries(allProcesses.map((process) => [process.id, process])),
    [allProcesses],
  );

  const { available, waiting } = useMemo(() => {
    const availableList: Array<{ step: Step; process?: ProcessWithSteps }> = [];
    const waitingList: Array<{ step: Step; process?: ProcessWithSteps }> = [];
    steps.forEach((step) => {
      const process = processById[step.processId];
      const isAvailable = process ? isStepCurrentlyActionable(step, process.steps) : true;
      (isAvailable ? availableList : waitingList).push({ step, process });
    });
    return { available: availableList, waiting: waitingList };
  }, [steps, processById]);

  const processGroups = useMemo(() => {
    const groups = new Map<
      string,
      { processId: string; process?: ProcessWithSteps; available: Array<{ step: Step; process?: ProcessWithSteps }>; waiting: Array<{ step: Step; process?: ProcessWithSteps }> }
    >();
    const ensure = (processId: string, process?: ProcessWithSteps) => {
      let group = groups.get(processId);
      if (!group) {
        group = { processId, process, available: [], waiting: [] };
        groups.set(processId, group);
      }
      return group;
    };
    available.forEach((item) => ensure(item.step.processId, item.process).available.push(item));
    waiting.forEach((item) => ensure(item.step.processId, item.process).waiting.push(item));
    // Processos do mais urgente para o menos urgente; empates pelo nome.
    return Array.from(groups.values()).sort((a, b) => {
      const byUrgency = (b.process?.urgency ?? 0) - (a.process?.urgency ?? 0);
      if (byUrgency !== 0) return byUrgency;
      return (a.process?.title ?? a.processId).localeCompare(b.process?.title ?? b.processId);
    });
  }, [available, waiting]);

  // Só um processo fica aberto por vez, como na lista de processos. Por padrão, o mais urgente.
  const [expandedGroupId, setExpandedGroupId] = useState<string | null | undefined>(undefined);
  const activeGroupId = expandedGroupId === undefined ? (processGroups[0]?.processId ?? null) : expandedGroupId;

  const [completeStep, setCompleteStep] = useState<Step | null>(null);
  const [consentTarget, setConsentTarget] = useState<OverloadAssignmentConsentView | null>(null);
  const [consentDecision, setConsentDecision] = useState<'accepted' | 'declined' | null>(null);
  const [consentBusy, setConsentBusy] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ManagementReviewPending | null>(null);

  const capacity = user
    ? calculateCapacityPercentage(user.currentLoadHours, user.maxCapacityHours)
    : 0;

  const closeConsent = () => {
    setConsentTarget(null);
    setConsentDecision(null);
  };

  const handleProxyRespond = async (consent: ProxyCompletionConsentView, decision: 'agreed' | 'disagreed') => {
    try {
      await respondProxyConsent(consent.id, decision);
      syncProcesses();
      await refreshUser();
    } catch (caught) {
      setConsentError(caught instanceof Error ? caught.message : t('errors.consent'));
    }
  };

  const handleAcceptOverload = async (consent: OverloadAssignmentConsentView) => {
    setConsentBusy(true);
    setConsentError(null);
    try {
      await respondOverloadConsent(consent.id, 'accepted', '');
      closeConsent();
      syncProcesses();
      await refreshUser();
    } catch (caught) {
      setConsentError(caught instanceof Error ? caught.message : t('errors.consent'));
    } finally {
      setConsentBusy(false);
    }
  };

  const handleOverloadRespond = async (message: string) => {
    if (!consentTarget || !consentDecision) return;
    setConsentBusy(true);
    setConsentError(null);
    try {
      await respondOverloadConsent(consentTarget.id, consentDecision, message);
      closeConsent();
      syncProcesses();
      await refreshUser();
    } catch (caught) {
      setConsentError(caught instanceof Error ? caught.message : t('errors.consent'));
    } finally {
      setConsentBusy(false);
    }
  };

  return (
    <ScrollView style={__appStyles.screenFill} contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.title}>{t('tasks.title')}</Text>
        <Text style={styles.subtitle}>
          {t('tasks.subtitle', {
            available: countLabel(t, 'tasks.availableOne', 'tasks.availableMany', available.length),
            waiting: waiting.length,
          })}
        </Text>
      </View>

      {pendingReviews.map((review) => (
        <Card key={review.cycleId} style={reviewStyles.banner}>
          <Text style={reviewStyles.bannerTitle}>{t('tasks.reviewBanner')}</Text>
          <Text style={reviewStyles.bannerHint}>
            {t('tasks.reviewHint', {
              prompt: translateReviewPrompt(
                t,
                review.topics[0]?.prompt ?? t('tasks.reviewFallback', { name: review.managerName }),
              ),
            })}
          </Text>
          <Pressable onPress={() => setReviewTarget(review)} style={reviewStyles.bannerButton}>
            <MaterialCommunityIcons name="star-outline" size={16} color={colors.onIndigo} />
            <Text style={reviewStyles.bannerButtonText}>{t('tasks.respondReview')}</Text>
          </Pressable>
        </Card>
      ))}

      {canManage ? (
        <GrantedAccessCard
          title={t('tasks.grantedTitle')}
          actions={[
            ...(allowCreate
              ? [
                  {
                    key: 'create',
                    label: t('process.create'),
                    icon: 'plus' as const,
                    variant: 'primary' as const,
                    onPress: () => {
                      requestCreateProcess();
                      router.navigate('/(app)/(employee)/manage');
                    },
                  },
                ]
              : []),
            {
              key: 'manage',
              label: t('tasks.openManage'),
              icon: 'folder-edit-outline' as const,
              variant: 'secondary' as const,
              onPress: () => router.navigate('/(app)/(employee)/manage'),
            },
          ]}
        />
      ) : null}

      <Card>
        <Text style={styles.capacityLabel}>
          {t('tasks.capacityLabel', {
            period: t(`domain.capacityPeriod.${user?.capacityPeriod === 'day' || user?.capacityPeriod === 'month' ? user.capacityPeriod : 'week'}`),
            capacity: effort.weeklyCapacity(user?.maxCapacityHours),
          })}
        </Text>
        <CapacityBar percentage={capacity} />
        <Text style={styles.loadSummary}>
          {t('tasks.loadSummary', {
            pct: capacity,
            processes: countLabel(t, 'counts.processOne', 'counts.processMany', processLoads.length),
          })}
        </Text>
        {processLoads.map((load) => (
          <View key={load.processId} style={styles.processLoadRow}>
            <Text style={styles.processLoadTitle} numberOfLines={2}>
              {load.processTitle}
            </Text>
            {effort.usesTimeMetric ? (
              <Text style={styles.processLoadHours}>
                {t('processes.urgency', { pct: Math.round(load.urgency) })}
              </Text>
            ) : (
              <Text style={styles.processLoadHours}>{effort.format(load.estimatedHours)}</Text>
            )}
          </View>
        ))}
        {capacity >= 95 && (
          <Text style={styles.blockedHint}>{t('tasks.overCapacity')}</Text>
        )}
      </Card>

      {overloadConsents.length > 0 ? (
        <View style={styles.overloadGroup}>
          <Text style={styles.overloadTitle}>{t('tasks.overloadTitle')}</Text>
          <Text style={styles.overloadHint}>{t('tasks.overloadHint')}</Text>
          {consentError ? <Text style={styles.overloadError}>{translateKnownError(t, consentError)}</Text> : null}
          {overloadConsents.map((consent) => (
            <Card key={consent.id} style={styles.overloadCard}>
              <Text style={styles.overloadProcess}>{consent.processTitle}</Text>
              <Text style={styles.overloadStep}>{consent.stepTitle}</Text>
              <Text style={styles.overloadPct}>
                {t('tasks.projected', { pct: consent.projectedPercentage })}
              </Text>
              <View style={styles.overloadActions}>
                <Pressable
                  onPress={() => void handleAcceptOverload(consent)}
                  style={styles.overloadAccept}
                >
                  <Text style={styles.overloadAcceptText}>{t('common.accept')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setConsentTarget(consent);
                    setConsentDecision('declined');
                  }}
                  style={styles.overloadDecline}
                >
                  <Text style={styles.overloadDeclineText}>{t('common.decline')}</Text>
                </Pressable>
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      {proxyConsents.length > 0 ? (
        <View style={styles.overloadGroup}>
          <Text style={styles.overloadTitle}>{t('tasks.proxyTitle')}</Text>
          <Text style={styles.overloadHint}>{t('tasks.proxyHint')}</Text>
          {proxyConsents.map((consent) => (
            <Card key={consent.id} style={styles.overloadCard}>
              <Text style={styles.overloadProcess}>{consent.processTitle}</Text>
              <Text style={styles.overloadStep}>
                {t('tasks.proxyBy', {
                  name: consent.completedByName,
                  step: consent.stepTitle,
                  title: consent.processTitle,
                })}
              </Text>
              <View style={styles.overloadActions}>
                <Pressable
                  onPress={() => void handleProxyRespond(consent, 'agreed')}
                  style={styles.overloadAccept}
                >
                  <Text style={styles.overloadAcceptText}>{t('common.agree')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleProxyRespond(consent, 'disagreed')}
                  style={styles.overloadDecline}
                >
                  <Text style={styles.overloadDeclineText}>{t('common.disagree')}</Text>
                </Pressable>
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      {processGroups.length === 0 ? (
        <Card>
          <Text style={styles.emptyText}>{t('tasks.emptyAvailable')}</Text>
        </Card>
      ) : (
        processGroups.map((group) => {
          const expanded = activeGroupId === group.processId;
          const total = group.available.length + group.waiting.length;
          return (
          <View key={group.processId} style={styles.group}>
            <Pressable
              onPress={() => setExpandedGroupId(expanded ? null : group.processId)}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.groupTitle} numberOfLines={2}>
                  {group.process?.title ?? t('tasks.processFallback')}
                </Text>
                <Text style={styles.groupSubtitle}>
                  {effort.usesTimeMetric
                    ? `${total} · ${t('processes.urgency', { pct: Math.round(group.process?.urgency ?? 0) })}`
                    : String(total)}
                </Text>
              </View>
              <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
            </Pressable>
            {expanded && group.available.length > 0 ? (
              <>
                <Text style={styles.groupSubtitle}>{t('tasks.availableGroup')}</Text>
                {group.available.map(({ step, process }) => (
                  <AvailableTaskCard
                    key={step.id}
                    step={step}
                    process={process}
                    onComplete={() => setCompleteStep(step)}
                  />
                ))}
              </>
            ) : null}
            {expanded && group.waiting.length > 0 ? (
              <>
                <Text style={styles.groupSubtitle}>{t('tasks.waitingGroup')}</Text>
                {group.waiting.map(({ step, process }) => (
                  <WaitingTaskCard key={step.id} step={step} process={process} />
                ))}
              </>
            ) : null}
          </View>
          );
        })
      )}

      {user && (
        <CompleteStepModal
          step={completeStep}
          userId={user.id}
          teamById={teamById}
          visible={Boolean(completeStep)}
          onDismiss={() => setCompleteStep(null)}
          onCompleted={() => {
            syncProcesses();
            refreshUser();
            setCompleteStep(null);
          }}
        />
      )}

      <OverloadConsentModal
        consent={consentTarget}
        decision={consentDecision}
        visible={Boolean(consentTarget && consentDecision)}
        submitting={consentBusy}
        error={consentError}
        onDismiss={closeConsent}
        onConfirm={(message) => void handleOverloadRespond(message)}
      />

      <ManagementReviewModal
        review={reviewTarget}
        visible={Boolean(reviewTarget)}
        onDismiss={() => setReviewTarget(null)}
        onSubmitted={() => {
          setReviewTarget(null);
          syncProcesses();
        }}
      />
    </ScrollView>
  );
}

function TaskHeader({
  step,
  process,
  stepLabel,
}: {
  step: Step;
  process?: ProcessWithSteps;
  stepLabel?: string;
}) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.employeeTasksStyles;
  const { t } = useI18n();
  const assigneeCount = getStepAssigneeIds(step).length;
  const category = process?.category ?? 'active';
  const deadlineDisplay = formatDeadlineLabel(t, step.deadline ?? process?.deadline);

  return (
    <>
      <View style={styles.taskHeader}>
        <Text style={styles.taskTitle}>
          {stepLabel ? `${stepLabel} — ` : ''}
          {step.title}
        </Text>
        <CategoryTag category={category} />
      </View>
      <View style={styles.meta}>
        <Text style={styles.metaText}>
          {t('tasks.deadline', { value: isNoDeadline(step.deadline ?? process?.deadline) ? '—' : deadlineDisplay })}
        </Text>
      </View>
      {assigneeCount > 1 && (
        <Text style={styles.sharedHint}>
          {assigneeCount - 1 === 1
            ? t('tasks.sharedOne')
            : t('tasks.sharedMany', { count: assigneeCount - 1 })}
        </Text>
      )}
    </>
  );
}

function AvailableTaskCard({
  step,
  process,
  onComplete,
}: {
  step: Step;
  process?: ProcessWithSteps;
  onComplete: () => void;
}) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.employeeTasksStyles;
  const { t } = useI18n();
  const [showDescription, setShowDescription] = useState(false);
  const stepLabel = process
    ? formatStepLabel(t, computeStepDisplayLabels(process.steps).get(step.id)?.shortLabel)
    : undefined;

  return (
    <Card style={styles.taskCard}>
      <Pressable onPress={() => setShowDescription((value) => !value)}>
        <TaskHeader step={step} process={process} stepLabel={stepLabel} />
        {step.description && !showDescription && (
          <Text style={styles.descriptionHint}>{t('tasks.tapHow')}</Text>
        )}
        {showDescription && (
          <View style={styles.descriptionBox}>
            <Text style={styles.descriptionLabel}>{t('tasks.howTo')}</Text>
            <Text style={styles.descriptionText}>{step.description}</Text>
          </View>
        )}
      </Pressable>
      <Pressable onPress={onComplete} style={styles.completeButton}>
        <MaterialCommunityIcons name="check-circle-outline" size={16} color={colors.onGreen} />
        <Text style={styles.completeButtonText}>{t('tasks.completeStep')}</Text>
      </Pressable>
    </Card>
  );
}

function WaitingTaskCard({ step, process }: { step: Step; process?: ProcessWithSteps }) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.employeeTasksStyles;
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const allSteps = process?.steps ?? [];
  const labels = useMemo(() => computeStepDisplayLabels(allSteps), [allSteps]);
  const stepLabel = labels.get(step.id)?.shortLabel
    ? formatStepLabel(t, labels.get(step.id)?.shortLabel)
    : undefined;

  const missing = useMemo(
    () => (process ? getIncompletePrerequisites(step, allSteps) : []),
    [process, step, allSteps],
  );
  const currentSteps = missing.filter((item) => isStepCurrentlyActionable(item, allSteps));
  const currentReference = currentSteps.length > 0 ? currentSteps : missing.slice(0, 1);
  const currentLabel = currentReference
    .map((item) => {
      const short = labels.get(item.id)?.shortLabel;
      return short ? formatStepLabel(t, short) : item.title;
    })
    .join(', ');

  return (
    <Card style={styles.taskCard}>
      <TaskHeader step={step} process={process} stepLabel={stepLabel} />

      <View style={styles.waitingBadge}>
        <MaterialCommunityIcons name="lock-clock" size={13} color={colors.muted} />
        <Text style={styles.waitingBadgeText}>{t('tasks.waitingBadge')}</Text>
      </View>

      <Pressable onPress={() => setExpanded((value) => !value)} style={styles.waitingToggle}>
        <Text style={styles.currentStageText}>
          {t('tasks.currently')}
          <Text style={styles.currentStageValue}>{currentLabel || '—'}</Text>
        </Text>
        <Text style={styles.expandHint}>
          {expanded ? t('tasks.tapHide') : t('tasks.tapMissing')}
        </Text>
      </Pressable>

      {expanded && (
        <View style={styles.stepsList}>
          {missing.map((item) => {
            const isCurrent = isStepCurrentlyActionable(item, allSteps);
            const short = labels.get(item.id)?.shortLabel ?? '?';
            return (
              <View
                key={item.id}
                style={[styles.stepRow, isCurrent && styles.stepRowCurrent]}
              >
                <Text style={[styles.stepBadge, isCurrent && styles.stepBadgeCurrent]}>
                  {short}
                </Text>
                <View style={styles.stepInfo}>
                  <Text style={styles.stepRowTitle} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text style={[styles.stepRowStatus, isCurrent && styles.stepRowStatusCurrent]}>
                    {isCurrent ? t('tasks.currentStep') : statusLabel(t, item.status, true)}
                  </Text>
                </View>
              </View>
            );
          })}
          <View style={[styles.stepRow, styles.stepRowTarget]}>
            <Text style={[styles.stepBadge, styles.stepBadgeTarget]}>
              {labels.get(step.id)?.shortLabel ?? '?'}
            </Text>
            <View style={styles.stepInfo}>
              <Text style={styles.stepRowTitle} numberOfLines={2}>
                {step.title}
              </Text>
              <Text style={styles.stepRowStatusTarget}>{t('tasks.yourStep')}</Text>
            </View>
          </View>
        </View>
      )}
    </Card>
  );
}
