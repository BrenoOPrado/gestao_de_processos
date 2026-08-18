import React, { useMemo, useState, useCallback, useEffect, type ComponentProps, type ReactNode } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { FAB } from 'react-native-paper';
import { useFocusEffect } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { CategoryTag } from '@/components/ui/CategoryTag';
import { ProcessDistributionModal } from '@/components/process/ProcessDistributionModal';
import { ProcessFormModal } from '@/components/process/ProcessFormModal';
import { ActivateReactiveModal } from '@/components/process/ActivateReactiveModal';
import { DeleteProcessModal } from '@/components/process/DeleteProcessModal';
import { colors, categoryColors } from '@/config/theme';
import { managerProcessesStyles as styles } from '@/config/styles';
import {
  listProcessesWithProgress,
  listDemoTeam,
  buildProcessAssigneeLabel,
  buildProcessFormFromExisting,
  restoreProcess,
} from '@/services/processes.service';
import { countUnassignedActiveSteps } from '@/domain/step-assignees';
import { isReactiveTemplate, resolveProcessDeadline } from '@/domain/process-instance';
import { isPendingDeletion } from '@/domain/process-deletion';
import { formatDate, formatDeadline } from '@/domain/date-format';
import { ProcessFormValues } from '@/domain/process-form';
import { listProcessesPendingFeedback } from '@/services/feedback.service';
import { useDeletionCountdown } from '@/hooks/useDeletionCountdown';
import { useCurrentUser, useProcessDistributionStore, useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';
import {
  CATEGORY_LABELS,
  RECURRENCE_LABELS,
  TaskCategory,
  ProcessScheduleMode,
  ProcessStatus,
  ProcessWithSteps,
} from '@/types';

type FormMode = 'create' | 'edit';

function isCompletedProcess(process: { status: ProcessStatus; isReactiveTemplate?: boolean }): boolean {
  return process.status === 'completed' && !process.isReactiveTemplate;
}

function isRemovedFromManagerLists(process: { status: ProcessStatus; deletedAt?: string }): boolean {
  return process.status === 'cancelled' && Boolean(process.deletedAt);
}

function deletionModeHint(mode?: ProcessWithSteps['deletionMode']): string {
  if (mode === 'evaluate') return 'Encerrado para avaliação das etapas já iniciadas';
  if (mode === 'disregard') return 'Desconsiderado — colaboradores podem pedir avaliação';
  return 'Exclusão sem etapas concluídas';
}

function formatCompletedOn(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return formatDate(date);
}

export default function ProcessesScreen() {
  const user = useCurrentUser();
  const version = useProcessesStore((state) => state.version);
  const syncProcesses = useProcessesStore((state) => state.syncFromMock);
  const pendingOpenProcessId = useProcessDistributionStore((state) => state.pendingOpenProcessId);
  const consumePendingOpenProcess = useProcessDistributionStore(
    (state) => state.consumePendingOpenProcess,
  );

  useFocusEffect(
    useCallback(() => {
      syncProcesses();
    }, [syncProcesses]),
  );

  const { data: team = [] } = useAsyncData(() => listDemoTeam(), [version]);
  const { data: rawProcesses = [] } = useAsyncData(() => listProcessesWithProgress(), [version]);
  const { data: pendingFeedback = [] } = useAsyncData(
    () => (user ? listProcessesPendingFeedback(user.id) : Promise.resolve([])),
    [user?.id, version],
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
        scheduleLabel:
          process.scheduleMode === 'recurring' && process.recurrence
            ? RECURRENCE_LABELS[process.recurrence]
            : 'Ocasional',
      };
    });
  }, [rawProcesses, teamById]);

  const [catFilter, setCatFilter] = useState<'all' | TaskCategory>('all');
  const [scheduleFilter, setScheduleFilter] = useState<'all' | ProcessScheduleMode>('all');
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
    () =>
      processes.filter((process) => {
        if (catFilter !== 'all' && process.category !== catFilter) return false;
        if (scheduleFilter !== 'all' && process.scheduleMode !== scheduleFilter) return false;
        return true;
      }),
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
      setRestoreError(caught instanceof Error ? caught.message : 'Não foi possível restaurar.');
    }
  };

  const [expandedProcessId, setExpandedProcessId] = useState<string | null>(null);
  const [dormantOpen, setDormantOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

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

  const CATEGORY_FILTERS = ['all', 'active', 'reactive', 'preventive'] as const;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Gestão de Processos</Text>
          <Text style={styles.subtitle}>
            {activeCount} em andamento · {dormantCount} aguardando ativação · {historyCount} no
            histórico
            {deletedCount > 0 ? ` · ${deletedCount} em exclusão` : ''} · TechVance
          </Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {CATEGORY_FILTERS.map((filter) => {
            const active = catFilter === filter;
            const color = filter === 'all' ? colors.indigo : categoryColors[filter];
            const label = filter === 'all' ? 'Todas' : CATEGORY_LABELS[filter];
            return (
              <Pressable
                key={filter}
                onPress={() => setCatFilter(filter)}
                style={[styles.chip, active && { backgroundColor: color, borderColor: color }]}
              >
                <Text style={[styles.chipText, active && { color: colors.white }]}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {(
            [
              { key: 'all', label: 'Todas frequências' },
              { key: 'occasional', label: 'Ocasional' },
              { key: 'recurring', label: 'Frequente' },
            ] as const
          ).map((filter) => {
            const active = scheduleFilter === filter.key;
            return (
              <Pressable
                key={filter.key}
                onPress={() => setScheduleFilter(filter.key)}
                style={[styles.chip, active && styles.chipScheduleActive]}
              >
                <Text style={[styles.chipText, active && { color: colors.white }]}>{filter.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {activeProcesses.length === 0 &&
          dormantProcesses.length === 0 &&
          historyProcesses.length === 0 &&
          deletedProcesses.length === 0 && (
          <Card style={styles.emptyCard}>
            <MaterialCommunityIcons name="layers-off-outline" size={32} color={colors.muted} />
            <Text style={styles.emptyTitle}>Nenhum processo encontrado</Text>
            <Text style={styles.emptyText}>
              {processes.length === 0
                ? 'Os dados ainda não foram carregados ou não há processos cadastrados. Toque em + para criar o primeiro.'
                : 'Nenhum processo corresponde ao filtro selecionado.'}
            </Text>
          </Card>
        )}

        {activeProcesses.map((process) => (
          <ProcessListItem
            key={process.id}
            process={process}
            expanded={expandedProcessId === process.id}
            onToggleExpand={() => toggleExpanded(process.id)}
            onEdit={() => openEditForm(process.id)}
            onDistribute={() => setSelectedProcessId(process.id)}
            onActivate={() => setActivateTemplateId(process.id)}
            onDelete={() => setDeleteProcessId(process.id)}
          />
        ))}

        {dormantProcesses.length > 0 && (
          <CollapsibleProcessSection
            icon="sleep"
            title="Aguardando ativação"
            hint={
              dormantProcesses.length === 1
                ? '1 modelo reativo'
                : `${dormantProcesses.length} modelos reativos`
            }
            open={dormantOpen}
            onToggle={() => setDormantOpen((open) => !open)}
          >
            {dormantProcesses.map((process) => (
              <ProcessListItem
                key={process.id}
                process={process}
                expanded={expandedProcessId === process.id}
                onToggleExpand={() => toggleExpanded(process.id)}
                onEdit={() => openEditForm(process.id)}
                onDistribute={() => setSelectedProcessId(process.id)}
                onActivate={() => setActivateTemplateId(process.id)}
                onDelete={() => setDeleteProcessId(process.id)}
              />
            ))}
          </CollapsibleProcessSection>
        )}

        {historyProcesses.length > 0 && (
          <CollapsibleProcessSection
            icon="history"
            title="Histórico"
            hint={
              historyProcesses.length === 1
                ? '1 processo concluído'
                : `${historyProcesses.length} processos concluídos`
            }
            open={historyOpen}
            onToggle={() => setHistoryOpen((open) => !open)}
          >
            {historyProcesses.map((process) => (
              <ProcessListItem
                key={process.id}
                process={process}
                inHistory
                expanded={expandedProcessId === process.id}
                onToggleExpand={() => toggleExpanded(process.id)}
                onEdit={() => openEditForm(process.id)}
                onDistribute={() => setSelectedProcessId(process.id)}
                onActivate={() => setActivateTemplateId(process.id)}
                onDelete={() => setDeleteProcessId(process.id)}
              />
            ))}
          </CollapsibleProcessSection>
        )}

        {deletedProcesses.length > 0 && (
          <View style={styles.deletedSection}>
            <Text style={styles.deletedSectionTitle}>Excluídos recentemente</Text>
            <Text style={styles.deletedSectionHint}>
              Cada item mostra o tempo restante para restaurar. Restaurar cancela a exclusão.
            </Text>
            {restoreError ? <Text style={styles.deletedBannerText}>{restoreError}</Text> : null}
            {deletedProcesses.map((process) => (
              <DeletedProcessItem
                key={process.id}
                process={process}
                evaluationRequested={evaluationRequestedIds.has(process.id)}
                onRestore={() => void handleRestore(process.id)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      <FAB icon="plus" style={styles.fab} onPress={openCreateForm} color={colors.white} />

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
            if (formMode === 'create') {
              setSelectedProcessId(processId);
            }
          }}
        />
      )}
    </View>
  );
}

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

function CollapsibleProcessSection({
  title,
  hint,
  icon,
  open,
  onToggle,
  children,
}: {
  title: string;
  hint: string;
  icon: IconName;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <View style={styles.listSection}>
      <Pressable onPress={onToggle} style={styles.listToggle}>
        <MaterialCommunityIcons name={icon} size={18} color={colors.indigo} />
        <View style={styles.listToggleCopy}>
          <Text style={styles.listToggleTitle}>{title}</Text>
          <Text style={styles.listToggleHint}>{hint}</Text>
        </View>
        <MaterialCommunityIcons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={colors.muted}
        />
      </Pressable>
      {open ? children : null}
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
  onToggleExpand: () => void;
  onEdit: () => void;
  onDistribute: () => void;
  onActivate: () => void;
  onDelete: () => void;
}

function ProcessListItem({
  process,
  expanded,
  inHistory = false,
  onToggleExpand,
  onEdit,
  onDistribute,
  onActivate,
  onDelete,
}: ProcessListItemProps) {
  const dormant = isReactiveTemplate(process);
  const categoryColor = categoryColors[process.category];
  const completedOn = formatCompletedOn(process.updatedAt);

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
                Processo finalizado{completedOn ? ` em ${completedOn}` : ''}
              </Text>
            </View>
          )}
          {dormant && (
            <View style={styles.dormantBanner}>
              <MaterialCommunityIcons name="sleep" size={14} color={colors.indigo} />
              <Text style={styles.dormantBannerText}>Modelo reativo — aguardando ativação</Text>
            </View>
          )}
          {!inHistory && process.unassignedStepCount > 0 && (
            <View style={styles.unassignedBanner}>
              <MaterialCommunityIcons name="account-off-outline" size={14} color={colors.red} />
              <Text style={styles.unassignedBannerText}>
                {process.unassignedStepCount === 1
                  ? '1 etapa sem responsável'
                  : `${process.unassignedStepCount} etapas sem responsável`}
              </Text>
            </View>
          )}

          {process.instanceDescription ? (
            <Text style={styles.instanceDesc}>{process.instanceDescription}</Text>
          ) : null}

          <Text style={styles.assignee}>
            <MaterialCommunityIcons name="account-group-outline" size={11} /> {process.assignee}
          </Text>

          <View style={styles.meta}>
            <Text style={styles.metaText}>
              <MaterialCommunityIcons name="clock-outline" size={10} /> {process.hours}h est.
            </Text>
            <Text style={styles.metaText}>
              {process.steps.length} etapa{process.steps.length === 1 ? '' : 's'}
            </Text>
            <Text style={styles.metaText}>{process.scheduleLabel}</Text>
            <Text style={styles.metaText}>até {process.deadline}</Text>
            {!inHistory && (
              <Text style={[styles.metaText, process.urgency >= 100 && { color: colors.red }]}>
                {process.deadline === 'Sem prazo'
                  ? 'Sem urgência'
                  : `Urgência ${Math.round(process.urgency)}%`}
              </Text>
            )}
          </View>

          <View style={styles.expandedActions}>
            <Pressable onPress={onEdit} style={styles.secondaryAction}>
              <MaterialCommunityIcons name="pencil-outline" size={14} color={colors.indigo} />
              <Text style={styles.secondaryActionText}>Editar</Text>
            </Pressable>
            {dormant ? (
              <Pressable onPress={onActivate} style={styles.activateButton}>
                <MaterialCommunityIcons name="flash" size={14} color={colors.white} />
                <Text style={styles.activateButtonText}>Ativar processo</Text>
              </Pressable>
            ) : (
              <Pressable onPress={onDistribute} style={styles.primaryAction}>
                <MaterialCommunityIcons
                  name={inHistory ? 'file-tree-outline' : 'account-switch'}
                  size={14}
                  color={colors.white}
                />
                <Text style={styles.primaryActionText}>
                  {inHistory ? 'Ver etapas' : 'Distribuir etapas'}
                </Text>
              </Pressable>
            )}
            <Pressable onPress={onDelete} style={styles.destructiveAction}>
              <MaterialCommunityIcons name="trash-can-outline" size={14} color={colors.red} />
              <Text style={styles.destructiveActionText}>Excluir</Text>
            </Pressable>
          </View>
        </View>
      )}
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
  onRestore: () => void;
}) {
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
              ? 'Avaliação solicitada após cancelamento'
              : deletionModeHint(process.deletionMode)}
          </Text>
          <Text style={styles.deletedBannerText}>{countdown}</Text>
        </View>
      </View>
      <View style={styles.expandedActions}>
        <Pressable onPress={onRestore} style={styles.restoreButton}>
          <MaterialCommunityIcons name="backup-restore" size={14} color={colors.white} />
          <Text style={styles.restoreButtonText}>Restaurar processo</Text>
        </Pressable>
      </View>
    </Card>
  );
}
