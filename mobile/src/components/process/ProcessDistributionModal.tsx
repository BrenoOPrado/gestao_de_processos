import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, Alert } from 'react-native';
import { Button, Modal, Portal, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { colors } from '@/config/theme';
import { ProcessWithSteps } from '@/types';
import { User } from '@/types';
import {
  analyzeProcessSteps,
  applyAssigneesToStep,
  validateDistribution,
  StepDistributionNode,
  formatStepExecutionMode,
} from '@/domain/process-distribution';
import { computeStepDisplayLabels, formatStepDependencyHint } from '@/domain/step-labels';
import { formatAssigneeNames, getStepAssigneeIds, filterTeamBySearch, getTeamMemberColorIndex, getProcessCollaborators } from '@/domain/step-assignees';
import { applyDistribution } from '@/services/processes.service';
import { CollaboratorWorkloadModal } from '@/components/process/CollaboratorWorkloadModal';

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
  const [draft, setDraft] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const [viewMemberId, setViewMemberId] = useState<string | null>(null);
  const [viewMemberColorIndex, setViewMemberColorIndex] = useState(0);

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
      await applyDistribution(process.id, draft);
      onSaved?.();
      onDismiss();
    } catch (error) {
      Alert.alert(
        'Não foi possível salvar a distribuição',
        error instanceof Error ? error.message : String(error),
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
  const validation = useMemo(() => {
    const assigneesByStep = Object.fromEntries(
      effectiveSteps.map((step) => [step.id, getStepAssigneeIds(step)]),
    );
    return validateDistribution(effectiveSteps, assigneesByStep, team, process.urgency ?? 0);
  }, [effectiveSteps, team, process.urgency]);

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
                  <Text style={styles.alertText}>{issue.message}</Text>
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
          <Text style={styles.sectionLabel}>Distribuir etapas</Text>
          <Text style={styles.hint}>
            Você define livremente os responsáveis. Toque para incluir ou remover colaboradores em
            cada etapa — paralelas, sequenciais ou várias pessoas na mesma etapa.
          </Text>

          <View style={styles.teamQuickAccess}>
            <Text style={styles.teamQuickLabel}>Ver carga por colaborador neste processo</Text>
            {processCollaborators.length === 0 ? (
              <Text style={styles.teamQuickEmpty}>
                Nenhum colaborador atribuído a este processo ainda.
              </Text>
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
                      <Text style={styles.teamChipLoad}>{member.currentLoadHours}h</Text>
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
                  {group.mode === 'parallel'
                    ? 'Podem ser feitas em paralelo'
                    : 'Sequência de dependências'}
                </Text>
              </View>

              {group.nodes.map((node) => {
                const selectedIds =
                  draft[node.step.id] ?? getStepAssigneeIds(node.step);

                return (
                  <StepAssigneeRow
                    key={node.step.id}
                    node={node}
                    displayLabel={stepLabels.get(node.step.id)?.displayLabel}
                    dependencyHint={formatStepDependencyHint(
                      stepLabels.get(node.step.id) ?? {
                        displayLabel: '',
                        shortLabel: '',
                        dependsOnLabels: [],
                      },
                    )}
                    team={team}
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
            Cancelar
          </Button>
          <Button
            mode="contained"
            onPress={handleSave}
            style={styles.actionButton}
            loading={saving}
            disabled={saving}
          >
            Salvar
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
  onToggle,
  onViewMember,
}: {
  node: StepDistributionNode;
  displayLabel?: string;
  dependencyHint?: string | null;
  team: User[];
  teamById: Record<string, string>;
  selectedIds: string[];
  onToggle: (assigneeId: string) => void;
  onViewMember: (memberId: string, colorIndex: number) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [showDescription, setShowDescription] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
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
            {node.step.estimatedHours}h ·{' '}
            {isCompleted ? 'concluída' : formatStepExecutionMode(node.mode)}
            {dependencyHint ? ` · ${dependencyHint}` : ''}
            {node.step.description ? ' · toque para ver como realizar' : ''}
          </Text>
        </View>

        {isCompleted && (
          <View style={styles.completedBadge}>
            <Text style={styles.completedBadgeText}>Concluída</Text>
          </View>
        )}
        {isUnassigned && (
          <View style={styles.unassignedBadge}>
            <Text style={styles.unassignedBadgeText}>Sem responsável</Text>
          </View>
        )}
      </Pressable>

      {showDescription && (
        <View style={styles.stepDescriptionBox}>
          <Text style={styles.stepDescriptionLabel}>Como realizar</Text>
          <Text style={styles.stepDescriptionText}>
            {node.step.description ?? 'Nenhuma descrição cadastrada para esta etapa.'}
          </Text>
        </View>
      )}

      {isCompleted ? (
        <View style={styles.completedAssigneeBox}>
          <MaterialCommunityIcons name="account-check-outline" size={14} color={colors.green} />
          <Text style={styles.completedAssignee}>
            {formatAssigneeNames(selectedIds, teamById)}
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
                ? formatAssigneeNames(selectedIds, teamById)
                : 'Atribuir colaboradores'}
            </Text>
            <MaterialCommunityIcons
              name="chevron-down"
              size={16}
              color={isUnassigned ? colors.red : colors.indigo}
            />
          </Pressable>

          {selectedIds.length > 1 && (
            <Text style={styles.sharedHint}>
              {node.step.estimatedHours}h divididas entre {selectedIds.length} pessoas (
              {(node.step.estimatedHours / selectedIds.length).toFixed(1)}h cada)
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
            placeholder="Buscar por nome ou cargo..."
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
              Nenhum colaborador encontrado para &quot;{searchQuery.trim()}&quot;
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
                        <Text style={styles.teamOptionName}>{member.name}</Text>
                        {member.jobTitle ? (
                          <Text style={styles.teamOptionRole}>{member.jobTitle}</Text>
                        ) : null}
                        <Text style={styles.teamOptionLoad}>{member.currentLoadHours}h efetivas</Text>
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

const styles = StyleSheet.create({
  modal: {
    margin: 16,
    maxHeight: '88%',
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 20,
    overflow: 'hidden',
  },
  fixedHeader: {
    gap: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.midGray,
    marginBottom: 4,
  },
  title: { fontSize: 20, fontWeight: '700', color: colors.nearBlack, lineHeight: 26 },
  sectionLabel: { fontSize: 12, fontWeight: '600', color: colors.darkGray },
  hint: { fontSize: 11, color: colors.muted, lineHeight: 16 },
  teamQuickAccess: { gap: 6 },
  teamQuickLabel: { fontSize: 11, fontWeight: '600', color: colors.darkGray },
  teamQuickEmpty: { fontSize: 11, color: colors.muted, fontStyle: 'italic' },
  teamChips: { gap: 8, paddingVertical: 2 },
  teamChip: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.midGray,
    backgroundColor: colors.white,
    minWidth: 72,
  },
  teamChipOverloaded: {
    borderColor: `${colors.red}66`,
    backgroundColor: `${colors.red}08`,
  },
  teamChipName: { fontSize: 10, fontWeight: '600', color: colors.nearBlack, maxWidth: 72 },
  teamChipLoad: { fontSize: 9, color: colors.muted },
  scrollBody: { flexGrow: 1, flexShrink: 1 },
  scrollContent: { gap: 10, paddingBottom: 8 },
  alertCard: { backgroundColor: `${colors.red}10`, borderColor: `${colors.red}40`, gap: 6 },
  alertRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  alertText: { flex: 1, fontSize: 11, color: colors.red, lineHeight: 15 },
  group: { marginBottom: 12, gap: 8 },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  groupTitle: { fontSize: 12, fontWeight: '600', color: colors.darkGray },
  stepRow: {
    borderWidth: 1,
    borderColor: colors.midGray,
    borderRadius: 12,
    padding: 10,
    gap: 8,
    backgroundColor: colors.lightGray,
  },
  stepRowCompleted: {
    borderColor: `${colors.green}88`,
    backgroundColor: `${colors.green}14`,
    borderLeftWidth: 4,
    borderLeftColor: colors.green,
  },
  stepRowUnassigned: {
    borderColor: `${colors.red}88`,
    backgroundColor: `${colors.red}10`,
    borderLeftWidth: 4,
    borderLeftColor: colors.red,
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepInfo: { flex: 1, gap: 2 },
  stepTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  completedIcon: { marginTop: 1 },
  stepTitle: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.nearBlack },
  stepTitleCompleted: { color: colors.green, textDecorationLine: 'line-through' },
  stepTitleUnassigned: { color: colors.red },
  stepMeta: { fontSize: 10, color: colors.muted },
  stepDescriptionBox: {
    padding: 10,
    borderRadius: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: `${colors.indigo}33`,
    gap: 4,
  },
  stepDescriptionLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.indigo,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  stepDescriptionText: { fontSize: 12, lineHeight: 18, color: colors.darkGray },
  unassignedBadge: {
    backgroundColor: `${colors.red}22`,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  unassignedBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.red,
    textTransform: 'uppercase',
  },
  completedBadge: {
    backgroundColor: `${colors.green}22`,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  completedBadgeText: { fontSize: 9, fontWeight: '700', color: colors.green, textTransform: 'uppercase' },
  completedAssigneeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: `${colors.green}18`,
  },
  completedAssignee: { flex: 1, fontSize: 11, fontWeight: '600', color: colors.darkGray },
  sharedHint: { fontSize: 10, color: colors.indigo },
  assigneePicker: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: `${colors.indigo}44`,
    gap: 8,
  },
  assigneePickerText: { flex: 1, fontSize: 12, color: colors.indigo, fontWeight: '600' },
  assigneePickerUnassigned: {
    borderColor: `${colors.red}55`,
    backgroundColor: `${colors.red}08`,
  },
  assigneePickerTextUnassigned: { color: colors.red },
  teamOptions: { gap: 8 },
  teamSearchInput: {
    backgroundColor: colors.white,
    fontSize: 12,
    height: 40,
  },
  teamSearchOutline: { borderRadius: 10 },
  teamSearchEmpty: {
    fontSize: 11,
    color: colors.muted,
    textAlign: 'center',
    paddingVertical: 8,
  },
  teamOptionsList: { maxHeight: 220 },
  teamOption: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: colors.white,
    overflow: 'hidden',
  },
  teamOptionActive: { borderWidth: 1, borderColor: colors.indigo },
  teamOptionMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
  },
  teamOptionToggle: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderLeftWidth: 1,
    borderLeftColor: colors.midGray,
  },
  teamOptionInfo: { flex: 1 },
  teamOptionName: { fontSize: 12, fontWeight: '600', color: colors.nearBlack },
  teamOptionRole: { fontSize: 10, color: colors.darkGray },
  teamOptionLoad: { fontSize: 10, color: colors.muted },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.midGray,
  },
  actionButton: { flex: 1, minWidth: 120 },
});
