import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Portal, Modal } from 'react-native-paper';
import { useFocusEffect, useRouter } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { CategoryTag } from '@/components/ui/CategoryTag';
import { CollapsibleSection } from '@/components/ui/CollapsibleSection';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterChipRow } from '@/components/ui/FilterChipRow';
import { GrantedAccessCard } from '@/components/process/GrantedAccessCard';
import { useCategoryFilterChipOptions, useScheduleFilterChipOptions } from '@/components/process/process-filter-options';
import { ProcessStepsTimeline } from '@/components/process/ProcessStepsTimeline';
import { CompleteStepModal } from '@/components/process/CompleteStepModal';
import { StepCommentsModal } from '@/components/process/StepCommentsModal';
import { ActivateReactiveModal } from '@/components/process/ActivateReactiveModal';
import { useAppTheme } from '@/theme';
import {
  listRelatedProcessesForUser,
  listReactiveTemplatesForUser,
  listTeam,
  getProcessDetailForUser,
  buildProcessAssigneeLabel,
  listDeletionConsentsForUser,
  respondDeletionConsent,
} from '@/services/processes.service';
import { computeStepDisplayLabels } from '@/domain/step-labels';
import { isCompletedProcess, isReactiveTemplate, processMatchesFilters, resolveProcessDeadline } from '@/domain/process-instance';
import { formatCompletedOn, formatDeadline } from '@/domain/date-format';
import { useCurrentUser, useProcessesStore, useAuthStore, useProcessDistributionStore } from '@/stores';
import { useEffortUnit } from '@/hooks/useEffortUnit';
import { useAsyncData } from '@/hooks/useApi';
import { useDeletionCountdown } from '@/hooks/useDeletionCountdown';
import { useI18n, translateSchedule, type Translate, countLabel, isNoDeadline, formatDeadlineLabel, describeGrantedAccess, translateAssigneeSummary, translateKnownError } from '@/i18n';
import {
  ProcessCategoryFilter,
  ProcessScheduleFilter,
  ProcessWithSteps,
  ProcessDeletionConsent,
  canCreateProcesses,
  canManageOwnProcesses,
  resolveUserPermissions,
} from '@/types';
import { remainingRestoreDays } from '@/domain/process-deletion';

type ProcessListItemData = ProcessWithSteps & {
  assignee: string;
  deadline: string;
  urgency: number;
  progress: number;
  scheduleLabel: string;
};

function enrichProcess(
  process: ProcessWithSteps,
  teamById: Record<string, string>,
  t: Translate,
): ProcessListItemData {
  const effectiveDeadline = resolveProcessDeadline(process);
  return {
    ...process,
    assignee: buildProcessAssigneeLabel(process.steps, teamById),
    deadline: formatDeadline(effectiveDeadline),
    urgency: process.urgency,
    progress: process.progressPercentage,
    scheduleLabel: translateSchedule(t, process),
  };
}

export default function EmployeeProcessesScreen() {
  const { colors, styles: __appStyles, categoryColors } = useAppTheme();
  const listStyles = __appStyles.managerProcessesStyles;
  const styles = __appStyles.employeeProcessesStyles;
  const categoryFilterOptions = useCategoryFilterChipOptions();
  const scheduleFilterOptions = useScheduleFilterChipOptions();
  const { t } = useI18n();
  const user = useCurrentUser();
  const router = useRouter();
  const version = useProcessesStore((state) => state.version);
  const syncProcesses = useProcessesStore((state) => state.syncFromMock);
  const refreshUser = useAuthStore((state) => state.refreshUser);
  const requestCreateProcess = useProcessDistributionStore((state) => state.requestCreateProcess);
  const permissions = user ? resolveUserPermissions(user) : null;
  const allowCreate = user ? canCreateProcesses(user) : false;
  const canManage = user ? canManageOwnProcesses(user) : false;

  useFocusEffect(
    useCallback(() => {
      void refreshUser();
      syncProcesses();
    }, [syncProcesses, refreshUser]),
  );

  const openManagement = (create = false) => {
    if (create) requestCreateProcess();
    router.push('/(app)/(employee)/manage');
  };

  const { data: related = [] } = useAsyncData(
    () => (user ? listRelatedProcessesForUser(user.id) : Promise.resolve([])),
    [user?.id, version],
  );
  const { data: templates = [] } = useAsyncData(
    () => (user ? listReactiveTemplatesForUser(user.id) : Promise.resolve([])),
    [user?.id, version],
  );
  const { data: team = [] } = useAsyncData(() => listTeam(), [version]);
  const { data: consents = [] } = useAsyncData(
    () => (user ? listDeletionConsentsForUser(user.id) : Promise.resolve([])),
    [user?.id, version],
  );
  const teamById = useMemo(
    () => Object.fromEntries(team.map((member) => [member.id, member.name])),
    [team],
  );
  const consentByProcessId = useMemo(
    () => Object.fromEntries(consents.map((consent) => [consent.processId, consent])),
    [consents],
  );

  const involved = useMemo(
    () => related.map((process) => enrichProcess(process, teamById, t)),
    [related, teamById, t],
  );
  const dormantAll = useMemo(
    () => templates.map((process) => enrichProcess(process, teamById, t)),
    [templates, teamById, t],
  );

  const [catFilter, setCatFilter] = useState<ProcessCategoryFilter>('all');
  const [scheduleFilter, setScheduleFilter] = useState<ProcessScheduleFilter>('all');
  const [expandedProcessId, setExpandedProcessId] = useState<string | null>(null);
  const [dormantOpen, setDormantOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedProcessId, setSelectedProcessId] = useState<string | null>(null);
  const [completeStepId, setCompleteStepId] = useState<string | null>(null);
  const [commentStep, setCommentStep] = useState<{ processId: string; stepId: string; title: string } | null>(null);
  const [activateTemplateId, setActivateTemplateId] = useState<string | null>(null);
  const [consentError, setConsentError] = useState<string | null>(null);

  const filteredInvolved = useMemo(
    () => involved.filter((process) => processMatchesFilters(process, catFilter, scheduleFilter)),
    [involved, catFilter, scheduleFilter],
  );
  const activeProcesses = useMemo(
    () =>
      filteredInvolved.filter(
        (process) => !isCompletedProcess(process) && process.status !== 'cancelled',
      ),
    [filteredInvolved],
  );
  const cancelledProcesses = useMemo(
    () => filteredInvolved.filter((process) => process.status === 'cancelled'),
    [filteredInvolved],
  );
  const historyProcesses = useMemo(
    () =>
      filteredInvolved
        .filter(isCompletedProcess)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [filteredInvolved],
  );
  const dormantProcesses = useMemo(
    () => dormantAll.filter((process) => processMatchesFilters(process, catFilter, scheduleFilter)),
    [dormantAll, catFilter, scheduleFilter],
  );

  const historyCount = involved.filter(isCompletedProcess).length;
  const dormantCount = dormantAll.length;
  const cancelledCount = involved.filter((process) => process.status === 'cancelled').length;
  const activeCount = involved.filter(
    (process) => !isCompletedProcess(process) && process.status !== 'cancelled',
  ).length;

  const { data: detail } = useAsyncData(
    () =>
      user && selectedProcessId
        ? getProcessDetailForUser(selectedProcessId, user.id)
        : Promise.resolve(null),
    [user?.id, selectedProcessId, version],
  );

  const labels = useMemo(
    () => (detail ? computeStepDisplayLabels(detail.process.steps) : new Map()),
    [detail],
  );
  const completeStep = detail?.process.steps.find((step) => step.id === completeStepId) ?? null;
  const activateTemplate = dormantAll.find((process) => process.id === activateTemplateId);
  const selectedIsCompleted = detail?.process.status === 'completed';
  const selectedIsCancelled = detail?.process.status === 'cancelled';

  const toggleExpanded = (processId: string) => {
    setExpandedProcessId((current) => (current === processId ? null : processId));
  };

  const handleConsent = async (
    consent: ProcessDeletionConsent,
    decision: 'request_evaluation' | 'agree_disregard',
  ) => {
    if (!user) return;
    setConsentError(null);
    try {
      await respondDeletionConsent(consent.id, user.id, decision, consent.processId);
    } catch (caught) {
      setConsentError(
        caught instanceof Error ? caught.message : t('errors.consent'),
      );
    } finally {
      syncProcesses();
    }
  };

  return (
    <View style={listStyles.container}>
      <ScrollView contentContainerStyle={listStyles.content}>
        <View>
          <Text style={listStyles.title}>{t('processes.mine')}</Text>
          <Text style={listStyles.subtitle}>
            {t('processes.subtitleCounts', {
              active: activeCount,
              dormant: dormantCount,
              history: historyCount,
            })}
            {cancelledCount > 0
              ? cancelledCount === 1
                ? t('processes.cancelledSuffixOne')
                : t('processes.cancelledSuffixMany', { count: cancelledCount })
              : ''}
          </Text>
        </View>

        {canManage && permissions ? (
          <GrantedAccessCard
            title={t('processes.grantedTitle')}
            hint={describeGrantedAccess(t, permissions)}
            actions={[
              ...(allowCreate
                ? [
                    {
                      key: 'create',
                      label: t('process.create'),
                      icon: 'plus' as const,
                      variant: 'primary' as const,
                      onPress: () => openManagement(true),
                    },
                  ]
                : []),
              {
                key: 'manage',
                label: t('tasks.openManage'),
                icon: 'folder-edit-outline' as const,
                variant: 'secondary' as const,
                onPress: () => openManagement(false),
              },
            ]}
          />
        ) : null}

        {consentError ? (
          <View style={listStyles.deletedBanner}>
            <MaterialCommunityIcons name="information-outline" size={14} color={colors.red} />
            <Text style={listStyles.deletedBannerText}>{translateKnownError(t, consentError)}</Text>
          </View>
        ) : null}

        <FilterChipRow
          options={categoryFilterOptions}
          value={catFilter}
          onChange={setCatFilter}
          colorActive
        />
        <FilterChipRow
          options={scheduleFilterOptions}
          value={scheduleFilter}
          onChange={setScheduleFilter}
        />

        {activeProcesses.length === 0 &&
          dormantProcesses.length === 0 &&
          historyProcesses.length === 0 &&
          cancelledProcesses.length === 0 && (
            <EmptyState
              title={t('processes.emptyTitle')}
              text={
                involved.length === 0 && dormantAll.length === 0
                  ? t('processes.emptyNoneEmployee')
                  : t('processes.emptyFilter')
              }
            />
          )}

        {activeProcesses.map((process) => (
          <EmployeeProcessListItem
            key={process.id}
            process={process}
            expanded={expandedProcessId === process.id}
            onToggleExpand={() => toggleExpanded(process.id)}
            onViewSteps={() => setSelectedProcessId(process.id)}
            onActivate={() => setActivateTemplateId(process.id)}
          />
        ))}

        {cancelledProcesses.length > 0 && (
          <View style={listStyles.deletedSection}>
            <Text style={listStyles.deletedSectionTitle}>{t('processes.cancelledSection')}</Text>
            <Text style={listStyles.deletedSectionHint}>{t('processes.cancelledHint')}</Text>
            {cancelledProcesses.map((process) => (
              <EmployeeProcessListItem
                key={process.id}
                process={process}
                cancelled
                consent={consentByProcessId[process.id]}
                expanded={expandedProcessId === process.id}
                onToggleExpand={() => toggleExpanded(process.id)}
                onViewSteps={() => setSelectedProcessId(process.id)}
                onActivate={() => setActivateTemplateId(process.id)}
                onRequestEvaluation={(consent) => void handleConsent(consent, 'request_evaluation')}
                onAgreeDisregard={(consent) => void handleConsent(consent, 'agree_disregard')}
              />
            ))}
          </View>
        )}

        {dormantProcesses.length > 0 && (
          <CollapsibleSection
            icon="sleep"
            title={t('processes.waitingActivation')}
            hint={countLabel(t, 'counts.modelActivateOne', 'counts.modelActivateMany', dormantProcesses.length)}
            open={dormantOpen}
            onToggle={() => setDormantOpen((open) => !open)}
          >
            {dormantProcesses.map((process) => (
              <EmployeeProcessListItem
                key={process.id}
                process={process}
                expanded={expandedProcessId === process.id}
                onToggleExpand={() => toggleExpanded(process.id)}
                onViewSteps={() => setSelectedProcessId(process.id)}
                onActivate={() => setActivateTemplateId(process.id)}
              />
            ))}
          </CollapsibleSection>
        )}

        {historyProcesses.length > 0 && (
          <CollapsibleSection
            icon="history"
            title={t('processes.history')}
            hint={countLabel(t, 'counts.historyActedOne', 'counts.historyActedMany', historyProcesses.length)}
            open={historyOpen}
            onToggle={() => setHistoryOpen((open) => !open)}
          >
            {historyProcesses.map((process) => (
              <EmployeeProcessListItem
                key={process.id}
                process={process}
                inHistory
                expanded={expandedProcessId === process.id}
                onToggleExpand={() => toggleExpanded(process.id)}
                onViewSteps={() => setSelectedProcessId(process.id)}
                onActivate={() => setActivateTemplateId(process.id)}
              />
            ))}
          </CollapsibleSection>
        )}
      </ScrollView>

      <Portal>
        <Modal
          visible={Boolean(detail)}
          onDismiss={() => setSelectedProcessId(null)}
          contentContainerStyle={styles.modal}
        >
          {detail && (
            <>
              <Text style={styles.modalTitle}>{detail.process.title}</Text>
              <Text style={styles.modalSubtitle}>
                {selectedIsCancelled
                  ? t('processes.modalCancelled')
                  : selectedIsCompleted
                    ? t('processes.modalFinished')
                    : t('processes.modalActive')}
              </Text>
              <ScrollView nestedScrollEnabled style={styles.modalScroll}>
                <ProcessStepsTimeline
                  steps={detail.process.steps}
                  labels={labels}
                  teamById={teamById}
                  highlightStepIds={detail.userStepIds}
                  currentUserId={user?.id}
                  readOnly={selectedIsCompleted || selectedIsCancelled}
                  showEstimates={false}
                  onCompleteStep={setCompleteStepId}
                  onComments={(stepId) => {
                    const step = detail.process.steps.find((item) => item.id === stepId);
                    setCommentStep({
                      processId: detail.process.id,
                      stepId,
                      title: step?.title ?? '',
                    });
                  }}
                />
              </ScrollView>
            </>
          )}
        </Modal>
      </Portal>

      {user && (
        <CompleteStepModal
          step={completeStep}
          userId={user.id}
          teamById={teamById}
          visible={Boolean(completeStepId)}
          onDismiss={() => setCompleteStepId(null)}
          onCompleted={() => {
            syncProcesses();
            setCompleteStepId(null);
          }}
        />
      )}

      {user ? (
        <StepCommentsModal
          processId={commentStep?.processId ?? null}
          stepId={commentStep?.stepId ?? null}
          stepTitle={commentStep?.title}
          currentUserId={user.id}
          teamById={teamById}
          visible={Boolean(commentStep)}
          onDismiss={() => setCommentStep(null)}
        />
      ) : null}

      {activateTemplate && user && (
        <ActivateReactiveModal
          template={activateTemplate}
          team={team}
          userId={user.id}
          visible={Boolean(activateTemplateId)}
          onDismiss={() => setActivateTemplateId(null)}
          onActivated={(instanceId) => {
            syncProcesses();
            setActivateTemplateId(null);
            setSelectedProcessId(instanceId);
          }}
        />
      )}
    </View>
  );
}

function EmployeeProcessListItem({
  process,
  expanded,
  inHistory = false,
  cancelled = false,
  consent,
  onToggleExpand,
  onViewSteps,
  onActivate,
  onRequestEvaluation,
  onAgreeDisregard,
}: {
  process: ProcessListItemData;
  expanded: boolean;
  inHistory?: boolean;
  cancelled?: boolean;
  consent?: ProcessDeletionConsent;
  onToggleExpand: () => void;
  onViewSteps: () => void;
  onActivate: () => void;
  onRequestEvaluation?: (consent: ProcessDeletionConsent) => void;
  onAgreeDisregard?: (consent: ProcessDeletionConsent) => void;
}) {
  const { colors, categoryColors, styles: __appStyles } = useAppTheme();
  const listStyles = __appStyles.managerProcessesStyles;
  const { t } = useI18n();
  const effort = useEffortUnit();
  const dormant = isReactiveTemplate(process);
  const categoryColor = categoryColors[process.category];
  const completedOn = formatCompletedOn(process.updatedAt);
  const pendingConsent = consent?.decision === 'pending';
  const requestedEvaluation = consent?.decision === 'request_evaluation';
  const agreedDisregard = consent?.decision === 'agree_disregard';
  const countdown = useDeletionCountdown(consent?.deadline ?? process.restoreUntil);
  const countdownExpired = remainingRestoreDays(consent?.deadline ?? process.restoreUntil) <= 0;
  const countdownLabel =
    countdownExpired && pendingConsent ? t('dates.deadlineAutoDisregard') : countdown;

  const cancelledMessage =
    process.deletionMode === 'evaluate'
      ? t('processes.cancelledEvaluate')
      : requestedEvaluation
        ? t('processes.cancelledRequested')
        : agreedDisregard
          ? t('processes.cancelledDisregarded')
          : pendingConsent
            ? t('processes.cancelledPending')
            : t('processes.cancelledDisregarded');

  return (
    <Card
      style={[
        expanded ? listStyles.processCard : listStyles.processCardCollapsed,
        dormant && listStyles.processCardDormant,
        inHistory && listStyles.processCardHistory,
        cancelled && listStyles.processCardDeleted,
      ]}
    >
      <Pressable onPress={onToggleExpand} style={listStyles.collapsedRow}>
        <Text style={listStyles.processTitle} numberOfLines={expanded ? 3 : 1}>
          {process.title}
        </Text>
        <CategoryTag category={process.category} />
        <Text
          style={[
            listStyles.progressValueCompact,
            { color: cancelled ? colors.red : inHistory ? colors.green : categoryColor },
          ]}
        >
          {cancelled ? '—' : inHistory ? '100%' : `${process.progress}%`}
        </Text>
        <MaterialCommunityIcons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={colors.muted}
        />
      </Pressable>

      <View style={listStyles.progressTrackCompact}>
        <View
          style={[
            listStyles.progressFill,
            {
              width: `${cancelled ? process.progress : inHistory ? 100 : process.progress}%`,
              backgroundColor: cancelled ? colors.red : inHistory ? colors.green : categoryColor,
            },
          ]}
        />
      </View>

      {cancelled && (
        <View style={listStyles.deletedBanner}>
          <MaterialCommunityIcons name="cancel" size={14} color={colors.red} />
          <View style={listStyles.listToggleCopy}>
            <Text style={listStyles.deletedBannerText}>{cancelledMessage}</Text>
            {pendingConsent ? (
              <Text style={listStyles.deletedBannerText}>{countdownLabel}</Text>
            ) : null}
          </View>
        </View>
      )}

      {expanded && (
        <View style={listStyles.expandedBody}>
          {inHistory && (
            <View style={listStyles.historyBanner}>
              <MaterialCommunityIcons name="check-circle-outline" size={14} color={colors.green} />
              <Text style={listStyles.historyBannerText}>
                {completedOn
                  ? t('processes.finishedOn', { date: completedOn })
                  : t('processes.finished')}
              </Text>
            </View>
          )}
          {dormant && (
            <View style={listStyles.dormantBanner}>
              <MaterialCommunityIcons name="sleep" size={14} color={colors.indigo} />
              <Text style={listStyles.dormantBannerText}>{t('processes.dormantEmployee')}</Text>
            </View>
          )}

          {process.instanceDescription ? (
            <Text style={listStyles.instanceDesc}>{process.instanceDescription}</Text>
          ) : null}

          <Text style={listStyles.assignee}>
            <MaterialCommunityIcons name="account-group-outline" size={11} /> {translateAssigneeSummary(t, process.assignee)}
          </Text>

          <View style={listStyles.meta}>
            <Text style={listStyles.metaText}>
              {countLabel(t, 'counts.stepOne', 'counts.stepMany', process.steps.length)}
            </Text>
            <Text style={listStyles.metaText}>{process.scheduleLabel}</Text>
            {!cancelled && (
              <Text style={listStyles.metaText}>
                {t('processes.until', { date: formatDeadlineLabel(t, process.deadline) })}
              </Text>
            )}
            {!inHistory && !dormant && !cancelled && effort.usesTimeMetric ? (
              <Text style={[listStyles.metaText, process.urgency >= 100 && { color: colors.red }]}>
                {isNoDeadline(process.deadline)
                  ? t('processes.noUrgency')
                  : t('processes.urgency', { pct: Math.round(process.urgency) })}
              </Text>
            ) : null}
          </View>

          {cancelled && pendingConsent && consent && onRequestEvaluation && onAgreeDisregard ? (
            <View style={listStyles.consentActions}>
              <Pressable onPress={() => onRequestEvaluation(consent)} style={listStyles.consentPrimary}>
                <MaterialCommunityIcons name="clipboard-check-outline" size={14} color={colors.onIndigo} />
                <Text style={listStyles.consentPrimaryText}>{t('processes.requestEvaluation')}</Text>
              </Pressable>
              <Pressable onPress={() => onAgreeDisregard(consent)} style={listStyles.consentDanger}>
                <MaterialCommunityIcons name="close-circle-outline" size={14} color={colors.onRed} />
                <Text style={listStyles.consentDangerText}>{t('processes.agreeDisregard')}</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={listStyles.expandedActions}>
            {dormant ? (
              <Pressable onPress={onActivate} style={listStyles.activateButton}>
                <MaterialCommunityIcons name="flash" size={14} color={colors.onIndigo} />
                <Text style={listStyles.activateButtonText}>{t('processes.activate')}</Text>
              </Pressable>
            ) : (
              <Pressable onPress={onViewSteps} style={listStyles.primaryAction}>
                <MaterialCommunityIcons name="file-tree-outline" size={14} color={colors.onIndigo} />
                <Text style={listStyles.primaryActionText}>{t('processes.viewSteps')}</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </Card>
  );
}
