import React, { useMemo, useState, useCallback, type ComponentProps, type ReactNode } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Portal, Modal } from 'react-native-paper';
import { useFocusEffect, useRouter } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { CategoryTag } from '@/components/ui/CategoryTag';
import { ProcessStepsTimeline } from '@/components/process/ProcessStepsTimeline';
import { CompleteStepModal } from '@/components/process/CompleteStepModal';
import { ActivateReactiveModal } from '@/components/process/ActivateReactiveModal';
import { colors, categoryColors } from '@/config/theme';
import { managerProcessesStyles as listStyles, employeeProcessesStyles as styles } from '@/config/styles';
import {
  listRelatedProcessesForUser,
  listReactiveTemplatesForUser,
  listDemoTeam,
  getProcessDetailForUser,
  buildProcessAssigneeLabel,
  listDeletionConsentsForUser,
  respondDeletionConsent,
} from '@/services/processes.service';
import { computeStepDisplayLabels } from '@/domain/step-labels';
import { isReactiveTemplate, resolveProcessDeadline } from '@/domain/process-instance';
import { formatDate, formatDeadline } from '@/domain/date-format';
import { useCurrentUser, useProcessesStore, useAuthStore, useProcessDistributionStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';
import { useDeletionCountdown } from '@/hooks/useDeletionCountdown';
import {
  CATEGORY_LABELS,
  RECURRENCE_LABELS,
  TaskCategory,
  ProcessScheduleMode,
  ProcessStatus,
  ProcessWithSteps,
  ProcessDeletionConsent,
  canCreateProcesses,
  canManageOwnProcesses,
  resolveUserPermissions,
} from '@/types';

function isCompletedProcess(process: { status: ProcessStatus; isReactiveTemplate?: boolean }): boolean {
  return process.status === 'completed' && !process.isReactiveTemplate;
}

function formatCompletedOn(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return formatDate(date);
}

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
): ProcessListItemData {
  const effectiveDeadline = resolveProcessDeadline(process);
  return {
    ...process,
    assignee: buildProcessAssigneeLabel(process.steps, teamById),
    deadline: formatDeadline(effectiveDeadline),
    urgency: process.urgency,
    progress: process.progressPercentage,
    scheduleLabel:
      process.scheduleMode === 'recurring' && process.recurrence
        ? RECURRENCE_LABELS[process.recurrence]
        : 'Ocasional',
  };
}

function matchesFilters(
  process: ProcessListItemData,
  catFilter: 'all' | TaskCategory,
  scheduleFilter: 'all' | ProcessScheduleMode,
): boolean {
  if (catFilter !== 'all' && process.category !== catFilter) return false;
  if (scheduleFilter !== 'all' && process.scheduleMode !== scheduleFilter) return false;
  return true;
}

export default function EmployeeProcessesScreen() {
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
  const { data: team = [] } = useAsyncData(() => listDemoTeam(), [version]);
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
    () => related.map((process) => enrichProcess(process, teamById)),
    [related, teamById],
  );
  const dormantAll = useMemo(
    () => templates.map((process) => enrichProcess(process, teamById)),
    [templates, teamById],
  );

  const [catFilter, setCatFilter] = useState<'all' | TaskCategory>('all');
  const [scheduleFilter, setScheduleFilter] = useState<'all' | ProcessScheduleMode>('all');
  const [expandedProcessId, setExpandedProcessId] = useState<string | null>(null);
  const [dormantOpen, setDormantOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedProcessId, setSelectedProcessId] = useState<string | null>(null);
  const [completeStepId, setCompleteStepId] = useState<string | null>(null);
  const [activateTemplateId, setActivateTemplateId] = useState<string | null>(null);
  const [consentError, setConsentError] = useState<string | null>(null);

  const filteredInvolved = useMemo(
    () => involved.filter((process) => matchesFilters(process, catFilter, scheduleFilter)),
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
    () => dormantAll.filter((process) => matchesFilters(process, catFilter, scheduleFilter)),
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
        caught instanceof Error ? caught.message : 'Não foi possível registrar a resposta.',
      );
    } finally {
      syncProcesses();
    }
  };

  const CATEGORY_FILTERS = ['all', 'active', 'reactive', 'preventive'] as const;

  return (
    <View style={listStyles.container}>
      <ScrollView contentContainerStyle={listStyles.content}>
        <View>
          <Text style={listStyles.title}>Meus Processos</Text>
          <Text style={listStyles.subtitle}>
            {activeCount} em andamento · {dormantCount} aguardando ativação · {historyCount} no
            histórico
            {cancelledCount > 0 ? ` · ${cancelledCount} cancelado${cancelledCount === 1 ? '' : 's'}` : ''}
          </Text>
        </View>

        {canManage && permissions ? (
          <Card style={listStyles.grantedCard}>
            <Text style={listStyles.grantedTitle}>Acessos liberados pelo gestor</Text>
            <View style={listStyles.grantedRow}>
              {allowCreate ? (
                <Pressable onPress={() => openManagement(true)} style={listStyles.createCta}>
                  <MaterialCommunityIcons name="plus" size={16} color={colors.white} />
                  <Text style={listStyles.createCtaText}>Criar processo</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={() => openManagement(false)} style={listStyles.secondaryAction}>
                <MaterialCommunityIcons name="folder-edit-outline" size={14} color={colors.indigo} />
                <Text style={listStyles.secondaryActionText}>Abrir gestão</Text>
              </Pressable>
            </View>
            {permissions.editOwnProcesses || permissions.deleteOwnProcesses ? (
              <Text style={listStyles.grantedHint}>
                {permissions.editOwnProcesses && permissions.deleteOwnProcesses
                  ? 'Na Gestão você edita, distribui e exclui os processos que criou.'
                  : permissions.editOwnProcesses
                    ? 'Na Gestão você edita e distribui os processos que criou.'
                    : 'Na Gestão você exclui os processos que criou.'}
              </Text>
            ) : null}
          </Card>
        ) : null}

        {consentError ? (
          <View style={listStyles.deletedBanner}>
            <MaterialCommunityIcons name="information-outline" size={14} color={colors.red} />
            <Text style={listStyles.deletedBannerText}>{consentError}</Text>
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={listStyles.filters}>
          {CATEGORY_FILTERS.map((filter) => {
            const active = catFilter === filter;
            const color = filter === 'all' ? colors.indigo : categoryColors[filter];
            const label = filter === 'all' ? 'Todas' : CATEGORY_LABELS[filter];
            return (
              <Pressable
                key={filter}
                onPress={() => setCatFilter(filter)}
                style={[listStyles.chip, active && { backgroundColor: color, borderColor: color }]}
              >
                <Text style={[listStyles.chipText, active && { color: colors.white }]}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={listStyles.filters}>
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
                style={[listStyles.chip, active && listStyles.chipScheduleActive]}
              >
                <Text style={[listStyles.chipText, active && { color: colors.white }]}>{filter.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {activeProcesses.length === 0 &&
          dormantProcesses.length === 0 &&
          historyProcesses.length === 0 &&
          cancelledProcesses.length === 0 && (
            <Card style={listStyles.emptyCard}>
              <MaterialCommunityIcons name="layers-off-outline" size={32} color={colors.muted} />
              <Text style={listStyles.emptyTitle}>Nenhum processo encontrado</Text>
              <Text style={listStyles.emptyText}>
                {involved.length === 0 && dormantAll.length === 0
                  ? 'Você ainda não participa de nenhum processo e não há modelos reativos para ativar.'
                  : 'Nenhum processo corresponde ao filtro selecionado.'}
              </Text>
            </Card>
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
            <Text style={listStyles.deletedSectionTitle}>Processos cancelados</Text>
            <Text style={listStyles.deletedSectionHint}>
              As etapas feitas foram desconsideradas, salvo se você pedir avaliação no prazo.
            </Text>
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
          <CollapsibleProcessSection
            icon="sleep"
            title="Aguardando ativação"
            hint={
              dormantProcesses.length === 1
                ? '1 modelo reativo que você pode ativar'
                : `${dormantProcesses.length} modelos reativos que você pode ativar`
            }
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
          </CollapsibleProcessSection>
        )}

        {historyProcesses.length > 0 && (
          <CollapsibleProcessSection
            icon="history"
            title="Histórico"
            hint={
              historyProcesses.length === 1
                ? '1 processo concluído em que você atuou'
                : `${historyProcesses.length} processos concluídos em que você atuou`
            }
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
          </CollapsibleProcessSection>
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
                  ? 'Processo cancelado — visualização das etapas'
                  : selectedIsCompleted
                    ? 'Processo finalizado — visualização das etapas'
                    : 'Suas etapas destacadas podem ser concluídas abaixo'}
              </Text>
              <ScrollView nestedScrollEnabled style={styles.modalScroll}>
                <ProcessStepsTimeline
                  steps={detail.process.steps}
                  labels={labels}
                  teamById={teamById}
                  highlightStepIds={detail.userStepIds}
                  readOnly={selectedIsCompleted || selectedIsCancelled}
                  showEstimates={false}
                  onCompleteStep={setCompleteStepId}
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
    <View style={listStyles.listSection}>
      <Pressable onPress={onToggle} style={listStyles.listToggle}>
        <MaterialCommunityIcons name={icon} size={18} color={colors.indigo} />
        <View style={listStyles.listToggleCopy}>
          <Text style={listStyles.listToggleTitle}>{title}</Text>
          <Text style={listStyles.listToggleHint}>{hint}</Text>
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
  const dormant = isReactiveTemplate(process);
  const categoryColor = categoryColors[process.category];
  const completedOn = formatCompletedOn(process.updatedAt);
  const pendingConsent = consent?.decision === 'pending';
  const requestedEvaluation = consent?.decision === 'request_evaluation';
  const agreedDisregard = consent?.decision === 'agree_disregard';
  const countdown = useDeletionCountdown(consent?.deadline ?? process.restoreUntil);
  const countdownLabel =
    countdown === 'Prazo encerrado' && pendingConsent
      ? 'Prazo encerrado — desconsideração automática'
      : countdown;

  const cancelledMessage =
    process.deletionMode === 'evaluate'
      ? 'Processo cancelado. O gestor avaliará as etapas já iniciadas.'
      : requestedEvaluation
        ? 'Você pediu avaliação. O gestor avaliará as etapas já iniciadas.'
        : agreedDisregard
          ? 'Processo cancelado. As etapas realizadas foram desconsideradas.'
          : pendingConsent
            ? 'Processo cancelado. As etapas feitas serão desconsideradas, salvo se você pedir avaliação.'
            : 'Processo cancelado. As etapas realizadas foram desconsideradas.';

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
                Processo finalizado{completedOn ? ` em ${completedOn}` : ''}
              </Text>
            </View>
          )}
          {dormant && (
            <View style={listStyles.dormantBanner}>
              <MaterialCommunityIcons name="sleep" size={14} color={colors.indigo} />
              <Text style={listStyles.dormantBannerText}>
                Modelo reativo — você pode ativar quando houver ocorrência
              </Text>
            </View>
          )}

          {process.instanceDescription ? (
            <Text style={listStyles.instanceDesc}>{process.instanceDescription}</Text>
          ) : null}

          <Text style={listStyles.assignee}>
            <MaterialCommunityIcons name="account-group-outline" size={11} /> {process.assignee}
          </Text>

          <View style={listStyles.meta}>
            <Text style={listStyles.metaText}>
              {process.steps.length} etapa{process.steps.length === 1 ? '' : 's'}
            </Text>
            <Text style={listStyles.metaText}>{process.scheduleLabel}</Text>
            {!cancelled && <Text style={listStyles.metaText}>até {process.deadline}</Text>}
            {!inHistory && !dormant && !cancelled && (
              <Text style={[listStyles.metaText, process.urgency >= 100 && { color: colors.red }]}>
                {process.deadline === 'Sem prazo'
                  ? 'Sem urgência'
                  : `Urgência ${Math.round(process.urgency)}%`}
              </Text>
            )}
          </View>

          {cancelled && pendingConsent && consent && onRequestEvaluation && onAgreeDisregard ? (
            <View style={listStyles.consentActions}>
              <Pressable onPress={() => onRequestEvaluation(consent)} style={listStyles.consentPrimary}>
                <MaterialCommunityIcons name="clipboard-check-outline" size={14} color={colors.white} />
                <Text style={listStyles.consentPrimaryText}>Solicitar avaliação</Text>
              </Pressable>
              <Pressable onPress={() => onAgreeDisregard(consent)} style={listStyles.consentDanger}>
                <MaterialCommunityIcons name="close-circle-outline" size={14} color={colors.white} />
                <Text style={listStyles.consentPrimaryText}>Concordar em desconsiderar</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={listStyles.expandedActions}>
            {dormant ? (
              <Pressable onPress={onActivate} style={listStyles.activateButton}>
                <MaterialCommunityIcons name="flash" size={14} color={colors.white} />
                <Text style={listStyles.activateButtonText}>Ativar processo</Text>
              </Pressable>
            ) : (
              <Pressable onPress={onViewSteps} style={listStyles.primaryAction}>
                <MaterialCommunityIcons name="file-tree-outline" size={14} color={colors.white} />
                <Text style={listStyles.primaryActionText}>Ver etapas</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </Card>
  );
}
