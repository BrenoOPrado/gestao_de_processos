import React, { useMemo, useState, useCallback, useEffect } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { FAB } from 'react-native-paper';
import { useFocusEffect } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { CategoryTag } from '@/components/ui/CategoryTag';
import { CollapsibleSection } from '@/components/ui/CollapsibleSection';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterChipRow } from '@/components/ui/FilterChipRow';
import { GrantedAccessCard } from '@/components/process/GrantedAccessCard';
import { useCategoryFilterChipOptions, useScheduleFilterChipOptions } from '@/components/process/process-filter-options';
import { ProcessDistributionModal } from '@/components/process/ProcessDistributionModal';
import { ProcessFormModal } from '@/components/process/ProcessFormModal';
import { ActivateReactiveModal } from '@/components/process/ActivateReactiveModal';
import { DeleteProcessModal } from '@/components/process/DeleteProcessModal';
import { ProcessStepsTimeline } from '@/components/process/ProcessStepsTimeline';
import { CompleteStepModal } from '@/components/process/CompleteStepModal';
import { StepCommentsModal } from '@/components/process/StepCommentsModal';
import { useAppTheme } from '@/theme';
import {
  listProcessesWithProgress,
  listTeam,
  buildProcessAssigneeLabel,
  buildProcessFormFromExisting,
  restoreProcess,
} from '@/services/processes.service';
import { countUnassignedActiveSteps, isUserAssignedToStep } from '@/domain/step-assignees';
import { computeStepDisplayLabels } from '@/domain/step-labels';
import {
  isCompletedProcess,
  isReactiveTemplate,
  processMatchesFilters,
  resolveProcessDeadline,
} from '@/domain/process-instance';
import { isPendingDeletion } from '@/domain/process-deletion';
import { formatCompletedOn, formatDeadline } from '@/domain/date-format';
import { ProcessFormValues } from '@/domain/process-form';
import { listProcessesPendingFeedback } from '@/services/feedback.service';
import { useDeletionCountdown } from '@/hooks/useDeletionCountdown';
import { useCurrentUser, useProcessDistributionStore, useProcessesStore, useAuthStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';
import { useEffortUnit } from '@/hooks/useEffortUnit';
import { useI18n, translateSchedule, countLabel, isNoDeadline, formatDeadlineLabel, translateAssigneeSummary, translateKnownError } from '@/i18n';
import {
  ProcessCategoryFilter,
  ProcessScheduleFilter,
  ProcessStatus,
  ProcessWithSteps,
  canCreateProcesses,
  canDeleteProcess,
  canEditProcess,
  canManageOwnProcesses,
  resolveUserPermissions,
} from '@/types';

type FormMode = 'create' | 'edit';

function isRemovedFromManagerLists(process: { status: ProcessStatus; deletedAt?: string }): boolean {
  return process.status === 'cancelled' && Boolean(process.deletedAt);
}

function deletionModeHint(t: (key: string) => string, mode?: ProcessWithSteps['deletionMode']): string {
  if (mode === 'evaluate') return t('processes.deletionEvaluate');
  if (mode === 'disregard') return t('processes.deletionDisregard');
  return t('processes.deletionImmediate');
}

export default function ProcessesScreen() {
  const { colors, styles: __appStyles, categoryColors } = useAppTheme();
  const styles = __appStyles.managerProcessesStyles;
  const categoryFilterOptions = useCategoryFilterChipOptions();
  const scheduleFilterOptions = useScheduleFilterChipOptions();
  const { t } = useI18n();
  const user = useCurrentUser();
  const refreshUser = useAuthStore((state) => state.refreshUser);
  const version = useProcessesStore((state) => state.version);
  const syncProcesses = useProcessesStore((state) => state.syncFromMock);
  const pendingOpenProcessId = useProcessDistributionStore((state) => state.pendingOpenProcessId);
  const consumePendingOpenProcess = useProcessDistributionStore(
    (state) => state.consumePendingOpenProcess,
  );
  const consumePendingCreate = useProcessDistributionStore((state) => state.consumePendingCreate);

  const allowCreate = user ? canCreateProcesses(user) : false;
  const showEstimates = user ? user.role === 'manager' || canManageOwnProcesses(user) : false;
  const isEmployee = user?.role === 'employee';
  const permissions = user ? resolveUserPermissions(user) : null;

  useFocusEffect(
    useCallback(() => {
      void refreshUser();
      syncProcesses();
    }, [refreshUser, syncProcesses]),
  );

  const { data: team = [] } = useAsyncData(() => listTeam(), [version]);
  const { data: rawProcesses = [] } = useAsyncData(() => listProcessesWithProgress(), [version]);
  const { data: pendingFeedback = [] } = useAsyncData(
    () =>
      user?.role === 'manager' ? listProcessesPendingFeedback(user.id) : Promise.resolve([]),
    [user?.id, user?.role, version],
  );

  const teamById = useMemo(
    () => Object.fromEntries(team.map((member) => [member.id, member.name])),
    [team],
  );

  const processes = useMemo(() => {
    return rawProcesses.map((process) => {
      const effectiveDeadline = resolveProcessDeadline(process);
      const unassignedStepCount = isReactiveTemplate(process)
        ? 0
        : countUnassignedActiveSteps(process.steps);
      return {
        ...process,
        hours: process.totalEstimatedHours,
        assignee: buildProcessAssigneeLabel(process.steps, teamById),
        deadline: formatDeadline(effectiveDeadline),
        urgency: process.urgency,
        progress: process.progressPercentage,
        unassignedStepCount,
        scheduleLabel: translateSchedule(t, process),
      };
    });
  }, [rawProcesses, teamById, t]);

  const [catFilter, setCatFilter] = useState<ProcessCategoryFilter>('all');
  const [scheduleFilter, setScheduleFilter] = useState<ProcessScheduleFilter>('all');
  const [formVisible, setFormVisible] = useState(false);
  const [formMode, setFormMode] = useState<FormMode>('create');
  const [editingProcessId, setEditingProcessId] = useState<string | null>(null);
  const [formInitialValues, setFormInitialValues] = useState<ProcessFormValues | undefined>();
  const [activateTemplateId, setActivateTemplateId] = useState<string | null>(null);
  const [selectedProcessId, setSelectedProcessId] = useState<string | null>(null);
  const [deleteProcessId, setDeleteProcessId] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const openPendingProcess = useCallback(() => {
    const processId = consumePendingOpenProcess();
    if (processId) setSelectedProcessId(processId);
  }, [consumePendingOpenProcess]);

  useFocusEffect(
    useCallback(() => {
      openPendingProcess();
    }, [openPendingProcess]),
  );

  useEffect(() => {
    if (pendingOpenProcessId) openPendingProcess();
  }, [pendingOpenProcessId, openPendingProcess]);

  const selectedProcess = processes.find((process) => process.id === selectedProcessId);
  const deleteProcessTarget = processes.find((process) => process.id === deleteProcessId);

  const filtered = useMemo(
    () => processes.filter((process) => processMatchesFilters(process, catFilter, scheduleFilter)),
    [processes, catFilter, scheduleFilter],
  );

  const activeProcesses = useMemo(
    () =>
      filtered.filter(
        (process) =>
          !isCompletedProcess(process) &&
          !isReactiveTemplate(process) &&
          !isRemovedFromManagerLists(process),
      ),
    [filtered],
  );

  const dormantProcesses = useMemo(
    () =>
      filtered.filter((process) => isReactiveTemplate(process) && !isRemovedFromManagerLists(process)),
    [filtered],
  );

  const historyProcesses = useMemo(
    () =>
      filtered
        .filter((process) => isCompletedProcess(process) && !isRemovedFromManagerLists(process))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [filtered],
  );

  const evaluationRequestedIds = useMemo(
    () =>
      new Set(
        pendingFeedback
          .filter(
            (process) => process.status === 'cancelled' && process.deletionMode === 'disregard',
          )
          .map((process) => process.id),
      ),
    [pendingFeedback],
  );

  const deletedProcesses = useMemo(
    () =>
      filtered
        .filter((process) => isPendingDeletion(process))
        .sort((a, b) => {
          const requestedA = evaluationRequestedIds.has(a.id) ? 1 : 0;
          const requestedB = evaluationRequestedIds.has(b.id) ? 1 : 0;
          if (requestedA !== requestedB) return requestedB - requestedA;
          return (b.deletedAt ?? '').localeCompare(a.deletedAt ?? '');
        }),
    [filtered, evaluationRequestedIds],
  );

  const historyCount = processes.filter(
    (process) => isCompletedProcess(process) && !isRemovedFromManagerLists(process),
  ).length;
  const dormantCount = processes.filter(
    (process) => isReactiveTemplate(process) && !isRemovedFromManagerLists(process),
  ).length;
  const deletedCount = processes.filter((process) => isPendingDeletion(process)).length;
  const activeCount = processes.filter(
    (process) =>
      !isCompletedProcess(process) &&
      !isReactiveTemplate(process) &&
      !isRemovedFromManagerLists(process),
  ).length;

  const handleRestore = async (processId: string) => {
    if (!user) return;
    setRestoreError(null);
    try {
      await restoreProcess(processId, user.id);
      syncProcesses();
    } catch (caught) {
      setRestoreError(caught instanceof Error ? caught.message : t('errors.restore'));
    }
  };

  const [expandedProcessId, setExpandedProcessId] = useState<string | null>(null);
  const [dormantOpen, setDormantOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [completeStepId, setCompleteStepId] = useState<string | null>(null);
  const [completeOnBehalfUserId, setCompleteOnBehalfUserId] = useState<string | null>(null);
  const [commentStep, setCommentStep] = useState<{ processId: string; stepId: string; title: string } | null>(null);

  const completeStep = useMemo(
    () => processes.flatMap((process) => process.steps).find((step) => step.id === completeStepId) ?? null,
    [processes, completeStepId],
  );

  const toggleExpanded = (processId: string) => {
    setExpandedProcessId((current) => (current === processId ? null : processId));
  };

  const activateTemplate = processes.find((process) => process.id === activateTemplateId);

  const openCreateForm = () => {
    setFormMode('create');
    setEditingProcessId(null);
    setFormInitialValues(undefined);
    setFormVisible(true);
  };

  useEffect(() => {
    if (consumePendingCreate()) openCreateForm();
  }, [consumePendingCreate]);

  const openEditForm = async (processId: string) => {
    const values = await buildProcessFormFromExisting(processId);
    if (!values) return;
    setFormMode('edit');
    setEditingProcessId(processId);
    setFormInitialValues(values);
    setFormVisible(true);
  };

  const closeForm = () => {
    setFormVisible(false);
    setEditingProcessId(null);
    setFormInitialValues(undefined);
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>{t('processes.manage')}</Text>
          <Text style={styles.subtitle}>
            {user?.role === 'manager'
              ? `${t('processes.subtitleCounts', {
                  active: activeCount,
                  dormant: dormantCount,
                  history: historyCount,
                })}${deletedCount > 0 ? t('processes.deletingSuffix', { count: deletedCount }) : ''}`
              : t('processes.subtitleEmployee')}
          </Text>
        </View>

        {isEmployee && permissions ? (
          <GrantedAccessCard
            title={t('processes.canDo')}
            emptyHint={t('processes.emptyHint')}
            hint={
              permissions.editOwnProcesses || permissions.deleteOwnProcesses
                ? t('processes.actionsHint')
                : null
            }
            actions={[
              ...(allowCreate
                ? [
                    {
                      key: 'create',
                      label: t('process.create'),
                      icon: 'plus' as const,
                      variant: 'primary' as const,
                      onPress: openCreateForm,
                    },
                  ]
                : []),
              ...(permissions.editOwnProcesses
                ? [
                    {
                      key: 'edit',
                      label: t('domain.permission.editOwnProcesses'),
                      icon: 'pencil-outline' as const,
                      variant: 'chip' as const,
                    },
                  ]
                : []),
              ...(permissions.deleteOwnProcesses
                ? [
                    {
                      key: 'delete',
                      label: t('domain.permission.deleteOwnProcesses'),
                      icon: 'trash-can-outline' as const,
                      variant: 'chip' as const,
                    },
                  ]
                : []),
            ]}
          />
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
          deletedProcesses.length === 0 && (
          <EmptyState
            title={t('processes.emptyTitle')}
            text={
              processes.length === 0
                ? allowCreate
                  ? t('processes.emptyNoneCreate')
                  : t('processes.emptyNoneAsk')
                : t('processes.emptyFilter')
            }
          >
            {processes.length === 0 && allowCreate ? (
              <Pressable onPress={openCreateForm} style={styles.createCta}>
                <MaterialCommunityIcons name="plus" size={16} color={colors.onIndigo} />
                <Text style={styles.createCtaText}>{t('process.create')}</Text>
              </Pressable>
            ) : null}
          </EmptyState>
        )}

        {activeProcesses.map((process) => (
          <ProcessListItem
            key={process.id}
            process={process}
            expanded={expandedProcessId === process.id}
            showEstimates={showEstimates}
            currentUserId={user?.id}
            teamById={teamById}
            onCompleteStep={setCompleteStepId}
            onCompleteOnBehalf={
              user?.role === 'manager'
                ? (stepId, userId) => {
                    setCompleteStepId(stepId);
                    setCompleteOnBehalfUserId(userId);
                  }
                : undefined
            }
            onComments={(stepId, title) =>
              setCommentStep({ processId: process.id, stepId, title })
            }
            actionsAlwaysVisible={isEmployee}
            onToggleExpand={() => toggleExpanded(process.id)}
            onEdit={user && canEditProcess(user, process) ? () => openEditForm(process.id) : undefined}
            onDistribute={user && canEditProcess(user, process) ? () => setSelectedProcessId(process.id) : undefined}
            onActivate={user && canEditProcess(user, process) ? () => setActivateTemplateId(process.id) : undefined}
            onDelete={user && canDeleteProcess(user, process) ? () => setDeleteProcessId(process.id) : undefined}
          />
        ))}

        {dormantProcesses.length > 0 && (
          <CollapsibleSection
            icon="sleep"
            title={t('processes.waitingActivation')}
            hint={countLabel(t, 'counts.modelOne', 'counts.modelMany', dormantProcesses.length)}
            open={dormantOpen}
            onToggle={() => setDormantOpen((open) => !open)}
          >
            {dormantProcesses.map((process) => (
              <ProcessListItem
                key={process.id}
                process={process}
                expanded={expandedProcessId === process.id}
                showEstimates={showEstimates}
                currentUserId={user?.id}
                teamById={teamById}
                onComments={(stepId, title) =>
                  setCommentStep({ processId: process.id, stepId, title })
                }
                actionsAlwaysVisible={isEmployee}
                onToggleExpand={() => toggleExpanded(process.id)}
                onEdit={user && canEditProcess(user, process) ? () => openEditForm(process.id) : undefined}
                onDistribute={user && canEditProcess(user, process) ? () => setSelectedProcessId(process.id) : undefined}
                onActivate={user && canEditProcess(user, process) ? () => setActivateTemplateId(process.id) : undefined}
                onDelete={user && canDeleteProcess(user, process) ? () => setDeleteProcessId(process.id) : undefined}
              />
            ))}
          </CollapsibleSection>
        )}

        {historyProcesses.length > 0 && (
          <CollapsibleSection
            icon="history"
            title={t('processes.history')}
            hint={countLabel(t, 'counts.historyOne', 'counts.historyMany', historyProcesses.length)}
            open={historyOpen}
            onToggle={() => setHistoryOpen((open) => !open)}
          >
            {historyProcesses.map((process) => (
              <ProcessListItem
                key={process.id}
                process={process}
                inHistory
                expanded={expandedProcessId === process.id}
                showEstimates={showEstimates}
                currentUserId={user?.id}
                teamById={teamById}
                onComments={(stepId, title) =>
                  setCommentStep({ processId: process.id, stepId, title })
                }
                actionsAlwaysVisible={isEmployee}
                onToggleExpand={() => toggleExpanded(process.id)}
                onEdit={user && canEditProcess(user, process) ? () => openEditForm(process.id) : undefined}
                onDistribute={user && canEditProcess(user, process) ? () => setSelectedProcessId(process.id) : undefined}
                onActivate={user && canEditProcess(user, process) ? () => setActivateTemplateId(process.id) : undefined}
                onDelete={user && canDeleteProcess(user, process) ? () => setDeleteProcessId(process.id) : undefined}
              />
            ))}
          </CollapsibleSection>
        )}

        {deletedProcesses.length > 0 && (
          <View style={styles.deletedSection}>
            <Text style={styles.deletedSectionTitle}>{t('processes.deletedSection')}</Text>
            <Text style={styles.deletedSectionHint}>{t('processes.deletedHint')}</Text>
            {restoreError ? <Text style={styles.deletedBannerText}>{translateKnownError(t, restoreError)}</Text> : null}
            {deletedProcesses.map((process) => (
              <DeletedProcessItem
                key={process.id}
                process={process}
                evaluationRequested={evaluationRequestedIds.has(process.id)}
                onRestore={
                user && canDeleteProcess(user, process) ? () => void handleRestore(process.id) : undefined
              }
              />
            ))}
          </View>
        )}
      </ScrollView>

      {allowCreate ? (
        <FAB icon="plus" style={styles.fab} onPress={openCreateForm} color={colors.onIndigo} />
      ) : null}

      {selectedProcess && !isReactiveTemplate(selectedProcess) && (
        <ProcessDistributionModal
          process={selectedProcess}
          team={team}
          teamById={teamById}
          visible={Boolean(selectedProcessId)}
          onDismiss={() => setSelectedProcessId(null)}
          onSaved={() => {
            syncProcesses();
            setSelectedProcessId(null);
          }}
        />
      )}

      {user && (
        <CompleteStepModal
          step={completeStep}
          userId={user.id}
          onBehalfUserId={completeOnBehalfUserId ?? undefined}
          teamById={teamById}
          visible={Boolean(completeStepId)}
          onDismiss={() => {
            setCompleteStepId(null);
            setCompleteOnBehalfUserId(null);
          }}
          onCompleted={() => {
            syncProcesses();
            setCompleteStepId(null);
            setCompleteOnBehalfUserId(null);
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

      {deleteProcessTarget && user && (
        <DeleteProcessModal
          process={deleteProcessTarget}
          managerId={user.id}
          visible={Boolean(deleteProcessId)}
          onDismiss={() => setDeleteProcessId(null)}
          onDeleted={() => {
            syncProcesses();
            setDeleteProcessId(null);
          }}
        />
      )}

      {formVisible && user && (
        <ProcessFormModal
          visible={formVisible}
          mode={formMode}
          processId={editingProcessId ?? undefined}
          initialValues={formInitialValues}
          team={team}
          organizationId={user.organizationId}
          managerId={user.id}
          onDismiss={closeForm}
          onSaved={(processId) => {
            syncProcesses();
            if (formMode === 'create' && user && canEditProcess(user, { createdBy: user.id, managerId: user.id })) {
              setSelectedProcessId(processId);
            }
          }}
        />
      )}
    </View>
  );
}

type ProcessListItemData = ProcessWithSteps & {
  hours: number;
  assignee: string;
  deadline: string;
  urgency: number;
  progress: number;
  unassignedStepCount: number;
  scheduleLabel: string;
};

interface ProcessListItemProps {
  process: ProcessListItemData;
  expanded: boolean;
  inHistory?: boolean;
  showEstimates?: boolean;
  actionsAlwaysVisible?: boolean;
  currentUserId?: string;
  teamById?: Record<string, string>;
  onCompleteStep?: (stepId: string) => void;
  onCompleteOnBehalf?: (stepId: string, userId: string) => void;
  onComments?: (stepId: string, title: string) => void;
  onToggleExpand: () => void;
  onEdit?: () => void;
  onDistribute?: () => void;
  onActivate?: () => void;
  onDelete?: () => void;
}

function ProcessListItem({
  process,
  expanded,
  inHistory = false,
  showEstimates = false,
  actionsAlwaysVisible = false,
  currentUserId,
  teamById = {},
  onCompleteStep,
  onCompleteOnBehalf,
  onComments,
  onToggleExpand,
  onEdit,
  onDistribute,
  onActivate,
  onDelete,
}: ProcessListItemProps) {
  const { colors, categoryColors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.managerProcessesStyles;
  const { t } = useI18n();
  const effort = useEffortUnit();
  const dormant = isReactiveTemplate(process);
  const categoryColor = categoryColors[process.category];
  const completedOn = formatCompletedOn(process.updatedAt);
  const myStepIds = currentUserId
    ? process.steps.filter((step) => isUserAssignedToStep(step, currentUserId)).map((step) => step.id)
    : [];
  const stepLabels = computeStepDisplayLabels(process.steps);
  const actionRow = (
    <View style={styles.expandedActions}>
      {onEdit ? (
        <Pressable onPress={onEdit} style={styles.secondaryAction}>
          <MaterialCommunityIcons name="pencil-outline" size={14} color={colors.indigo} />
          <Text style={styles.secondaryActionText}>{t('common.edit')}</Text>
        </Pressable>
      ) : null}
      {dormant
        ? onActivate && (
            <Pressable onPress={onActivate} style={styles.activateButton}>
              <MaterialCommunityIcons name="flash" size={14} color={colors.onIndigo} />
              <Text style={styles.activateButtonText}>{t('processes.activate')}</Text>
            </Pressable>
          )
        : onDistribute && (
            <Pressable onPress={onDistribute} style={styles.primaryAction}>
              <MaterialCommunityIcons
                name={inHistory ? 'file-tree-outline' : 'account-switch'}
                size={14}
                color={colors.onIndigo}
              />
              <Text style={styles.primaryActionText}>
                {inHistory ? t('processes.viewSteps') : t('processes.distribute')}
              </Text>
            </Pressable>
          )}
      {onDelete ? (
        <Pressable onPress={onDelete} style={styles.destructiveAction}>
          <MaterialCommunityIcons name="trash-can-outline" size={14} color={colors.red} />
          <Text style={styles.destructiveActionText}>{t('common.delete')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
  const hasActions = Boolean(onEdit || onDelete || (dormant ? onActivate : onDistribute));

  return (
    <Card
      style={[
        expanded ? styles.processCard : styles.processCardCollapsed,
        process.unassignedStepCount > 0 && !inHistory && styles.processCardUnassigned,
        dormant && styles.processCardDormant,
        inHistory && styles.processCardHistory,
      ]}
    >
      <Pressable onPress={onToggleExpand} style={styles.collapsedRow}>
        <Text style={styles.processTitle} numberOfLines={expanded ? 3 : 1}>
          {process.title}
        </Text>
        <CategoryTag category={process.category} />
        <Text style={[styles.progressValueCompact, { color: inHistory ? colors.green : categoryColor }]}>
          {inHistory ? '100%' : `${process.progress}%`}
        </Text>
        <MaterialCommunityIcons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={colors.muted}
        />
      </Pressable>

      <View style={styles.progressTrackCompact}>
        <View
          style={[
            styles.progressFill,
            {
              width: `${inHistory ? 100 : process.progress}%`,
              backgroundColor: inHistory ? colors.green : categoryColor,
            },
          ]}
        />
      </View>

      {expanded && (
        <View style={styles.expandedBody}>
          {inHistory && (
            <View style={styles.historyBanner}>
              <MaterialCommunityIcons name="check-circle-outline" size={14} color={colors.green} />
              <Text style={styles.historyBannerText}>
                {completedOn
                  ? t('processes.finishedOn', { date: completedOn })
                  : t('processes.finished')}
              </Text>
            </View>
          )}
          {dormant && (
            <View style={styles.dormantBanner}>
              <MaterialCommunityIcons name="sleep" size={14} color={colors.indigo} />
              <Text style={styles.dormantBannerText}>{t('processes.dormantBanner')}</Text>
            </View>
          )}
          {!inHistory && process.unassignedStepCount > 0 && (
            <View style={styles.unassignedBanner}>
              <MaterialCommunityIcons name="account-off-outline" size={14} color={colors.red} />
              <Text style={styles.unassignedBannerText}>
                {countLabel(t, 'counts.unassignedOne', 'counts.unassignedMany', process.unassignedStepCount)}
              </Text>
            </View>
          )}

          {process.instanceDescription ? (
            <Text style={styles.instanceDesc}>{process.instanceDescription}</Text>
          ) : null}

          <Text style={styles.assignee}>
            <MaterialCommunityIcons name="account-group-outline" size={11} /> {translateAssigneeSummary(t, process.assignee)}
          </Text>

          <View style={styles.meta}>
            {showEstimates ? (
              <Text style={styles.metaText}>
                <MaterialCommunityIcons name="clock-outline" size={10} /> {effort.formatEstimate(process.hours)}
              </Text>
            ) : null}
            <Text style={styles.metaText}>
              {countLabel(t, 'counts.stepOne', 'counts.stepMany', process.steps.length)}
            </Text>
            <Text style={styles.metaText}>{process.scheduleLabel}</Text>
            <Text style={styles.metaText}>{t('processes.until', { date: formatDeadlineLabel(t, process.deadline) })}</Text>
            {!inHistory && effort.usesTimeMetric ? (
              <Text style={[styles.metaText, process.urgency >= 100 && { color: colors.red }]}>
                {isNoDeadline(process.deadline)
                  ? t('processes.noUrgency')
                  : t('processes.urgency', { pct: Math.round(process.urgency) })}
              </Text>
            ) : null}
          </View>

          {(!dormant || onComments) ? (
            <View style={styles.ownSteps}>
              {myStepIds.length > 0 && !dormant ? (
                <Text style={styles.ownStepsLabel}>
                  {inHistory ? t('processes.ownStepsHistory') : t('processes.ownStepsActive')}
                </Text>
              ) : null}
              <ProcessStepsTimeline
                steps={process.steps}
                labels={stepLabels}
                teamById={teamById}
                highlightStepIds={myStepIds}
                currentUserId={currentUserId}
                readOnly={inHistory || dormant}
                showEstimates={showEstimates}
                onCompleteStep={onCompleteStep}
                onCompleteOnBehalf={inHistory || dormant ? undefined : onCompleteOnBehalf}
                onComments={onComments ? (stepId) => {
                  const step = process.steps.find((item) => item.id === stepId);
                  onComments(stepId, step?.title ?? '');
                } : undefined}
              />
            </View>
          ) : null}

          {hasActions ? actionRow : null}
        </View>
      )}
      {!expanded && actionsAlwaysVisible && hasActions ? actionRow : null}
    </Card>
  );
}

function DeletedProcessItem({
  process,
  evaluationRequested,
  onRestore,
}: {
  process: ProcessListItemData;
  evaluationRequested: boolean;
  onRestore?: () => void;
}) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.managerProcessesStyles;
  const { t } = useI18n();
  const countdown = useDeletionCountdown(process.restoreUntil);

  return (
    <Card style={evaluationRequested ? styles.processCardDeletedRequested : styles.processCardDeleted}>
      <View style={styles.collapsedRow}>
        <Text style={styles.processTitle} numberOfLines={2}>
          {process.title}
        </Text>
        <CategoryTag category={process.category} />
      </View>
      <View style={styles.deletedBanner}>
        <MaterialCommunityIcons
          name={evaluationRequested ? 'alert-circle-outline' : 'delete-clock-outline'}
          size={14}
          color={colors.red}
        />
        <View style={styles.listToggleCopy}>
          <Text style={styles.deletedBannerText}>
            {evaluationRequested
              ? t('processes.requestedAfterCancel')
              : deletionModeHint(t, process.deletionMode)}
          </Text>
          <Text style={styles.deletedBannerText}>{countdown}</Text>
        </View>
      </View>
      {onRestore ? (
        <View style={styles.expandedActions}>
          <Pressable onPress={onRestore} style={styles.restoreButton}>
            <MaterialCommunityIcons name="backup-restore" size={14} color={colors.onRed} />
            <Text style={styles.restoreButtonText}>{t('processes.restore')}</Text>
          </Pressable>
        </View>
      ) : null}
    </Card>
  );
}
