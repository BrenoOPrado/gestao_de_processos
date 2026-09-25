import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, Alert } from 'react-native';
import { Button, Modal, Portal, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { useAppTheme } from '@/theme';
import { ProcessWithSteps, User } from '@/types';
import {
  analyzeProcessSteps,
  applyAssigneesToStep,
  validateDistribution,
  StepDistributionNode,
} from '@/domain/process-distribution';
import { computeStepDisplayLabels } from '@/domain/step-labels';
import {
  getStepAssigneeIds,
  filterTeamBySearch,
  getTeamMemberColorIndex,
  getProcessCollaborators,
  hasStepTimeEstimate,
  sortAssignableMembers,
} from '@/domain/step-assignees';
import { applyDistribution } from '@/services/processes.service';
import { CollaboratorWorkloadModal } from '@/components/process/CollaboratorWorkloadModal';
import { useCurrentUser } from '@/stores';
import { useEffortUnit } from '@/hooks/useEffortUnit';
import {
  formatAssigneeNamesI18n,
  formatMemberYou,
  formatStepDependencyHintI18n,
  formatStepExecutionModeI18n,
  formatStepLabel,
  translateKnownError,
  useI18n,
} from '@/i18n';

interface ProcessDistributionModalProps {
  process: ProcessWithSteps;
  team: User[];
  teamById: Record<string, string>;
  visible: boolean;
  onDismiss: () => void;
  onSaved?: () => void;
}

export function ProcessDistributionModal({
  process,
  team,
  teamById,
  visible,
  onDismiss,
  onSaved,
}: ProcessDistributionModalProps) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.processDistributionModalStyles;
  const { t } = useI18n();
  const currentUser = useCurrentUser();
  const effort = useEffortUnit();
  const [draft, setDraft] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const [viewMemberId, setViewMemberId] = useState<string | null>(null);
  const [viewMemberColorIndex, setViewMemberColorIndex] = useState(0);
  const assignableTeam = useMemo(
    () => sortAssignableMembers(team, currentUser?.id),
    [team, currentUser?.id],
  );

  useEffect(() => {
    if (!visible) return;
    setDraft(
      Object.fromEntries(process.steps.map((step) => [step.id, getStepAssigneeIds(step)])),
    );
    setViewMemberId(null);
  }, [visible, process.id, process.steps]);

  const toggleStepAssignee = (stepId: string, assigneeId: string) => {
    setDraft((current) => {
      const step = process.steps.find((item) => item.id === stepId);
      const existing = current[stepId] ?? (step ? getStepAssigneeIds(step) : []);
      const next = existing.includes(assigneeId)
        ? existing.filter((id) => id !== assigneeId)
        : [...existing, assigneeId];
      return { ...current, [stepId]: next };
    });
  };

  const effectiveSteps = useMemo(
    () =>
      process.steps.map((step) =>
        applyAssigneesToStep(step, draft[step.id] ?? getStepAssigneeIds(step)),
      ),
    [process.steps, draft],
  );

  const handleSave = async () => {
    setSaving(true);
    try {
      await applyDistribution(process.id, draft, process.updatedAt);
      onSaved?.();
      onDismiss();
    } catch (error) {
      Alert.alert(
        t('errors.saveDistribution'),
        error instanceof Error ? translateKnownError(t, error.message) : String(error),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    onDismiss();
  };

  const nodes = useMemo(() => analyzeProcessSteps(effectiveSteps), [effectiveSteps]);
  const stepLabels = useMemo(() => computeStepDisplayLabels(effectiveSteps), [effectiveSteps]);
  const validation = useMemo(
    () => validateDistribution(process.steps, draft, team, process.urgency ?? 0, effort.usesTimeMetric),
    [process.steps, draft, team, process.urgency, effort.usesTimeMetric],
  );

  const grouped = useMemo(() => groupNodes(nodes), [nodes]);

  const processCollaborators = useMemo(
    () => getProcessCollaborators(team, effectiveSteps),
    [team, effectiveSteps],
  );

  const overloadIssues = validation.issues.filter((issue) => issue.type === 'overload');

  return (
    <Portal>
      <Modal visible={visible} onDismiss={handleCancel} contentContainerStyle={styles.modal}>
        <View style={styles.fixedHeader}>
          <Text style={styles.title} numberOfLines={2}>
            {process.title}
          </Text>

          {overloadIssues.length > 0 && (
            <Card style={styles.alertCard}>
              {overloadIssues.slice(0, 3).map((issue) => (
                <View key={`${issue.type}-${issue.stepId}`} style={styles.alertRow}>
                  <MaterialCommunityIcons name="alert-circle-outline" size={14} color={colors.red} />
                  <Text style={styles.alertText}>{translateKnownError(t, issue.message)}</Text>
                </View>
              ))}
            </Card>
          )}
        </View>

        <ScrollView
          style={styles.scrollBody}
          contentContainerStyle={styles.scrollContent}
          nestedScrollEnabled
          showsVerticalScrollIndicator
        >
          <Text style={styles.sectionLabel}>{t('distribution.section')}</Text>
          <Text style={styles.hint}>{t('distribution.hint')}</Text>

          <View style={styles.teamQuickAccess}>
            <Text style={styles.teamQuickLabel}>{t('distribution.byPerson')}</Text>
            {processCollaborators.length === 0 ? (
              <Text style={styles.teamQuickEmpty}>{t('distribution.noneAssigned')}</Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.teamChips}>
                {processCollaborators.map((member) => {
                  const overloaded =
                    member.currentLoadHours / member.maxCapacityHours >= 0.95;
                  const colorIndex = getTeamMemberColorIndex(team, member.id);
                  return (
                    <Pressable
                      key={member.id}
                      onPress={() => {
                        setViewMemberId(member.id);
                        setViewMemberColorIndex(colorIndex);
                      }}
                      style={[styles.teamChip, overloaded && styles.teamChipOverloaded]}
                    >
                      <Avatar name={member.name} colorIndex={colorIndex} size="sm" />
                      <Text style={styles.teamChipName} numberOfLines={1}>
                        {member.name.split(' ')[0]}
                      </Text>
                      <Text style={styles.teamChipLoad}>{effort.format(member.currentLoadHours)}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </View>

          {grouped.map((group) => (
            <View key={group.key} style={styles.group}>
              <View style={styles.groupHeader}>
                <MaterialCommunityIcons
                  name={group.mode === 'parallel' ? 'call-split' : 'ray-start-arrow'}
                  size={14}
                  color={group.mode === 'parallel' ? colors.indigo : colors.darkGray}
                />
                <Text style={styles.groupTitle}>
                  {group.mode === 'parallel' ? t('distribution.parallel') : t('distribution.sequential')}
                </Text>
              </View>

              {group.nodes.map((node) => {
                const selectedIds =
                  draft[node.step.id] ?? getStepAssigneeIds(node.step);

                return (
                  <StepAssigneeRow
                    key={node.step.id}
                    node={node}
                    displayLabel={
                      stepLabels.get(node.step.id)?.shortLabel
                        ? formatStepLabel(t, stepLabels.get(node.step.id)?.shortLabel)
                        : undefined
                    }
                    dependencyHint={formatStepDependencyHintI18n(
                      t,
                      stepLabels.get(node.step.id) ?? {
                        displayLabel: '',
                        shortLabel: '',
                        dependsOnLabels: [],
                      },
                    )}
                    team={assignableTeam}
                    currentUserId={currentUser?.id}
                    teamById={teamById}
                    selectedIds={selectedIds}
                    onToggle={(assigneeId) => toggleStepAssignee(node.step.id, assigneeId)}
                    onViewMember={(memberId, colorIndex) => {
                      setViewMemberId(memberId);
                      setViewMemberColorIndex(colorIndex);
                    }}
                  />
                );
              })}
            </View>
          ))}
        </ScrollView>

        <View style={styles.actions}>
          <Button mode="outlined" onPress={handleCancel} style={styles.actionButton} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button
            mode="contained"
            onPress={handleSave}
            style={styles.actionButton}
            loading={saving}
            disabled={saving}
          >
            {t('common.save')}
          </Button>
        </View>
      </Modal>

      <CollaboratorWorkloadModal
        userId={viewMemberId}
        colorIndex={viewMemberColorIndex}
        visible={Boolean(viewMemberId)}
        onDismiss={() => setViewMemberId(null)}
      />
    </Portal>
  );
}

function StepAssigneeRow({
  node,
  displayLabel,
  dependencyHint,
  team,
  teamById,
  selectedIds,
  currentUserId,
  onToggle,
  onViewMember,
}: {
  node: StepDistributionNode;
  displayLabel?: string;
  dependencyHint?: string | null;
  team: User[];
  teamById: Record<string, string>;
  selectedIds: string[];
  currentUserId?: string;
  onToggle: (assigneeId: string) => void;
  onViewMember: (memberId: string, colorIndex: number) => void;
}) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.processDistributionModalStyles;
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const [showDescription, setShowDescription] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const effort = useEffortUnit();
  const isCompleted = node.step.status === 'completed';
  const isUnassigned = !isCompleted && selectedIds.length === 0;

  const filteredTeam = useMemo(
    () => filterTeamBySearch(team, searchQuery),
    [team, searchQuery],
  );

  useEffect(() => {
    if (!expanded) setSearchQuery('');
  }, [expanded]);

  const handleToggleDescription = () => {
    setShowDescription((value) => !value);
  };

  const handleToggleExpanded = () => {
    setExpanded((value) => !value);
  };

  return (
    <View
      style={[
        styles.stepRow,
        isCompleted && styles.stepRowCompleted,
        isUnassigned && styles.stepRowUnassigned,
      ]}
    >
      <Pressable onPress={handleToggleDescription} style={styles.stepHeader}>
        <View style={styles.stepInfo}>
          <View style={styles.stepTitleRow}>
            {isCompleted && (
              <MaterialCommunityIcons
                name="check-circle"
                size={16}
                color={colors.green}
                style={styles.completedIcon}
              />
            )}
            {isUnassigned && (
              <MaterialCommunityIcons
                name="account-off-outline"
                size={16}
                color={colors.red}
                style={styles.completedIcon}
              />
            )}
            <Text
              style={[
                styles.stepTitle,
                isCompleted && styles.stepTitleCompleted,
                isUnassigned && styles.stepTitleUnassigned,
              ]}
              numberOfLines={showDescription ? undefined : 2}
            >
              {displayLabel ? `${displayLabel} — ` : ''}
              {node.step.title}
            </Text>
            <MaterialCommunityIcons
              name={showDescription ? 'chevron-up' : 'text-box-outline'}
              size={16}
              color={colors.indigo}
            />
          </View>
          <Text style={styles.stepMeta}>
            {hasStepTimeEstimate(node.step) ? effort.format(node.step.estimatedHours) : t('distribution.noEstimate')} ·{' '}
            {isCompleted ? t('distribution.completedLower') : formatStepExecutionModeI18n(t, node.mode)}
            {dependencyHint ? ` · ${dependencyHint}` : ''}
            {node.step.description ? t('distribution.tapHow') : ''}
          </Text>
        </View>

        {isCompleted && (
          <View style={styles.completedBadge}>
            <Text style={styles.completedBadgeText}>{t('distribution.completed')}</Text>
          </View>
        )}
        {isUnassigned && (
          <View style={styles.unassignedBadge}>
            <Text style={styles.unassignedBadgeText}>{t('distribution.noneAssignee')}</Text>
          </View>
        )}
      </Pressable>

      {showDescription && (
        <View style={styles.stepDescriptionBox}>
          <Text style={styles.stepDescriptionLabel}>{t('distribution.howTo')}</Text>
          <Text style={styles.stepDescriptionText}>
            {node.step.description ?? t('distribution.noDescription')}
          </Text>
        </View>
      )}

      {isCompleted ? (
        <View style={styles.completedAssigneeBox}>
          <MaterialCommunityIcons name="account-check-outline" size={14} color={colors.green} />
          <Text style={styles.completedAssignee}>
            {formatAssigneeNamesI18n(t, selectedIds, teamById)}
          </Text>
        </View>
      ) : (
        <>
          <Pressable
            onPress={handleToggleExpanded}
            style={[styles.assigneePicker, isUnassigned && styles.assigneePickerUnassigned]}
          >
            <Text
              style={[styles.assigneePickerText, isUnassigned && styles.assigneePickerTextUnassigned]}
              numberOfLines={2}
            >
              {selectedIds.length > 0
                ? formatAssigneeNamesI18n(t, selectedIds, teamById)
                : t('distribution.assign')}
            </Text>
            <MaterialCommunityIcons
              name="chevron-down"
              size={16}
              color={isUnassigned ? colors.red : colors.indigo}
            />
          </Pressable>

          {selectedIds.length > 1 && hasStepTimeEstimate(node.step) && (
            <Text style={styles.sharedHint}>
              {t('distribution.shared', {
                total: effort.format(node.step.estimatedHours),
                count: selectedIds.length,
                each: effort.format(node.step.estimatedHours / selectedIds.length),
              })}
            </Text>
          )}

        </>
      )}

      {expanded && !isCompleted && (
        <View style={styles.teamOptions}>
          <TextInput
            mode="outlined"
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t('distribution.search')}
            dense
            left={<TextInput.Icon icon="magnify" />}
            right={
              searchQuery.length > 0 ? (
                <TextInput.Icon icon="close" onPress={() => setSearchQuery('')} />
              ) : undefined
            }
            style={styles.teamSearchInput}
            outlineStyle={styles.teamSearchOutline}
          />

          {filteredTeam.length === 0 ? (
            <Text style={styles.teamSearchEmpty}>
              {t('distribution.noneFound', { query: searchQuery.trim() })}
            </Text>
          ) : (
            <ScrollView style={styles.teamOptionsList} nestedScrollEnabled keyboardShouldPersistTaps="handled">
              {filteredTeam.map((member) => {
                const selected = selectedIds.includes(member.id);
                const colorIndex = getTeamMemberColorIndex(team, member.id);
                return (
                  <View
                    key={member.id}
                    style={[styles.teamOption, selected && styles.teamOptionActive]}
                  >
                    <Pressable
                      onPress={() => onViewMember(member.id, colorIndex)}
                      style={styles.teamOptionMain}
                    >
                      <Avatar name={member.name} colorIndex={colorIndex} size="sm" />
                      <View style={styles.teamOptionInfo}>
                        <Text style={styles.teamOptionName}>
                          {formatMemberYou(t, member, currentUserId)}
                        </Text>
                        {member.jobTitle ? (
                          <Text style={styles.teamOptionRole}>{member.jobTitle}</Text>
                        ) : null}
                        <Text style={styles.teamOptionLoad}>
                          {effort.format(member.currentLoadHours)} {t('effort.effective')}
                        </Text>
                      </View>
                      <MaterialCommunityIcons name="eye-outline" size={16} color={colors.muted} />
                    </Pressable>
                    <Pressable onPress={() => onToggle(member.id)} style={styles.teamOptionToggle}>
                      <MaterialCommunityIcons
                        name={selected ? 'checkbox-marked' : 'checkbox-blank-outline'}
                        size={20}
                        color={selected ? colors.indigo : colors.muted}
                      />
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      )}
    </View>
  );
}

function groupNodes(nodes: StepDistributionNode[]) {
  const groups: Array<{ key: string; mode: 'parallel' | 'sequential'; nodes: StepDistributionNode[] }> = [];
  const seen = new Set<string>();

  nodes.forEach((node) => {
    if (seen.has(node.step.id)) return;

    if (node.parallelWith.length > 0) {
      const parallelIds = [node.step.id, ...node.parallelWith].sort();
      const key = `parallel-${parallelIds.join('-')}`;
      if (seen.has(key)) return;
      parallelIds.forEach((id) => seen.add(id));
      seen.add(key);
      groups.push({
        key,
        mode: 'parallel',
        nodes: nodes.filter((item) => parallelIds.includes(item.step.id)),
      });
      return;
    }

    const chainNodes = nodes.filter((item) => item.chainId === node.chainId);
    const key = `chain-${node.chainId}`;
    if (seen.has(key)) return;
    seen.add(key);
    chainNodes.forEach((item) => seen.add(item.step.id));
    groups.push({ key, mode: 'sequential', nodes: chainNodes });
  });

  return groups.sort((a, b) => {
    const levelA = Math.min(...a.nodes.map((node) => node.level));
    const levelB = Math.min(...b.nodes.map((node) => node.level));
    return levelA - levelB;
  });
}
