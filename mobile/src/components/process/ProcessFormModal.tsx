import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Alert,
  KeyboardAvoidingView,
} from 'react-native';
import { Button, Modal, Portal, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Avatar } from '@/components/ui/Avatar';
import { DateInputField } from '@/components/ui/DateInputField';
import { useAppTheme } from '@/theme';
import { modalKeyboardBehavior } from '@/utils/keyboard';
import {
  User,
  CATEGORY_LABELS,
  RECURRENCE_LABELS,
  TaskCategory,
  ProcessRecurrence,
  ProcessScheduleMode,
} from '@/types';
import {
  ProcessFormStep,
  ProcessFormValues,
  applyProcessAssigneesToSteps,
  createEmptyForm,
  createEmptyStep,
  shouldWarnLongProcess,
  validateProcessForm,
} from '@/domain/process-form';
import { filterTeamBySearch, getTeamMemberColorIndex, sortAssignableMembers, formatAssignableMemberName } from '@/domain/step-assignees';
import { DATE_FORMAT_LABEL, DATE_PLACEHOLDER } from '@/domain/date-format';
import { saveProcessForm, getProcessById } from '@/services/processes.service';
import { useAsyncData } from '@/hooks/useApi';
import { useEffortUnit } from '@/hooks/useEffortUnit';

interface ProcessFormModalProps {
  visible: boolean;
  mode: 'create' | 'edit';
  processId?: string;
  initialValues?: ProcessFormValues;
  team: User[];
  organizationId: string;
  managerId: string;
  onDismiss: () => void;
  onSaved?: (processId: string) => void;
}

const RECURRENCES = Object.keys(RECURRENCE_LABELS) as ProcessRecurrence[];

export function ProcessFormModal({
  visible,
  mode,
  processId,
  initialValues,
  team,
  organizationId,
  managerId,
  onDismiss,
  onSaved,
}: ProcessFormModalProps) {
  const { colors, categoryColors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.processFormModalStyles;
  const [form, setForm] = useState<ProcessFormValues>(createEmptyForm());
  const [errors, setErrors] = useState<string[]>([]);
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [activatorSearch, setActivatorSearch] = useState('');
  const [showAssignees, setShowAssignees] = useState(false);
  const [showActivators, setShowActivators] = useState(false);
  const [expandedStepKey, setExpandedStepKey] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setForm(initialValues ?? createEmptyForm());
    setErrors([]);
    setAssigneeSearch('');
    setActivatorSearch('');
    setShowAssignees(false);
    setShowActivators(false);
    setExpandedStepKey(null);
  }, [visible, initialValues]);

  const { data: editingProcess } = useAsyncData(
    () => (mode === 'edit' && processId ? getProcessById(processId) : Promise.resolve(null)),
    [mode, processId, visible],
  );
  const editingReactiveInstance =
    mode === 'edit' && processId && Boolean(editingProcess?.templateId);
  const showActivatorPicker = form.category === 'reactive' && !editingReactiveInstance;

  const employees = useMemo(() => team.filter((member) => member.role === 'employee'), [team]);
  const assignableTeam = useMemo(
    () => sortAssignableMembers(team, managerId),
    [team, managerId],
  );

  const filteredTeam = useMemo(
    () => filterTeamBySearch(assignableTeam, assigneeSearch),
    [assignableTeam, assigneeSearch],
  );

  const filteredActivators = useMemo(
    () => filterTeamBySearch(employees, activatorSearch),
    [employees, activatorSearch],
  );

  const updateForm = (patch: Partial<ProcessFormValues>) => {
    setForm((current) => ({ ...current, ...patch }));
  };

  const updateStep = (key: string, patch: Partial<ProcessFormStep>) => {
    setForm((current) => ({
      ...current,
      steps: current.steps.map((step) => (step.key === key ? { ...step, ...patch } : step)),
    }));
  };

  const addStep = () => {
    setForm((current) => ({
      ...current,
      steps: [
        ...current.steps,
        { ...createEmptyStep(), assigneeIds: [...current.processAssigneeIds] },
      ],
    }));
  };

  const removeStep = (key: string) => {
    setForm((current) => {
      if (current.steps.length <= 1) return current;
      return { ...current, steps: current.steps.filter((step) => step.key !== key) };
    });
  };

  const toggleProcessAssignee = (memberId: string) => {
    setForm((current) => {
      const nextIds = current.processAssigneeIds.includes(memberId)
        ? current.processAssigneeIds.filter((id) => id !== memberId)
        : [...current.processAssigneeIds, memberId];
      return {
        ...current,
        processAssigneeIds: nextIds,
        steps: applyProcessAssigneesToSteps(current.steps, nextIds),
      };
    });
  };

  const toggleActivator = (memberId: string) => {
    setForm((current) => ({
      ...current,
      activatorIds: current.activatorIds.includes(memberId)
        ? current.activatorIds.filter((id) => id !== memberId)
        : [...current.activatorIds, memberId],
    }));
  };

  const toggleStepAssignee = (stepKey: string, memberId: string) => {
    setForm((current) => ({
      ...current,
      processAssigneeIds: [],
      steps: current.steps.map((step) => {
        if (step.key !== stepKey) return step;
        const nextIds = step.assigneeIds.includes(memberId)
          ? step.assigneeIds.filter((id) => id !== memberId)
          : [...step.assigneeIds, memberId];
        return { ...step, assigneeIds: nextIds };
      }),
    }));
  };

  const performSave = async () => {
    try {
      const saved = await saveProcessForm(form, {
        organizationId,
        managerId,
        processId: mode === 'edit' ? processId : undefined,
      });
      onSaved?.(saved.id);
      onDismiss();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setErrors([message]);
      Alert.alert('Não foi possível salvar o processo', message);
    }
  };

  const handleSave = () => {
    const validationErrors = validateProcessForm(form);
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors([]);
    if (shouldWarnLongProcess(form.steps.length)) {
      Alert.alert(
        'Processo com muitas etapas',
        `Este processo possui ${form.steps.length} etapas. Elas são referentes a um único processo ou a mais de um?\n\nRecomendamos dividir processos longos em vários menores para melhorar o controle.`,
        [
          { text: 'Vou dividir', style: 'cancel' },
          { text: 'É um único processo', onPress: performSave },
        ],
      );
      return;
    }
    performSave();
  };

  const showAbsoluteDeadline = form.category === 'active' || form.category === 'preventive';
  const showRelativeOption = form.category === 'reactive' || form.category === 'preventive';
  const assigneeSummary =
    form.processAssigneeIds.length === 0
      ? 'Nenhuma pessoa'
      : form.processAssigneeIds.length === 1
        ? team.find((m) => m.id === form.processAssigneeIds[0])?.name ?? '1 pessoa'
        : `${form.processAssigneeIds.length} pessoas`;

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.modalShell}>
        <KeyboardAvoidingView
          behavior={modalKeyboardBehavior}
          style={styles.modal}
        >
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {mode === 'create' ? 'Novo Processo' : 'Editar Processo'}
            </Text>
            <Pressable onPress={onDismiss} hitSlop={8}>
              <MaterialCommunityIcons name="close" size={22} color={colors.muted} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
          >
            {errors.length > 0 && (
              <View style={styles.errorBox}>
                {errors.map((error) => (
                  <Text key={error} style={styles.errorText}>
                    • {error}
                  </Text>
                ))}
              </View>
            )}

            <Text style={styles.sectionTitle}>Dados do processo</Text>
            <TextInput
              label="Nome do processo *"
              value={form.title}
              onChangeText={(title) => updateForm({ title })}
              mode="outlined"
              dense
            />
            <TextInput
              label="Descrição *"
              value={form.description}
              onChangeText={(description) => updateForm({ description })}
              mode="outlined"
              multiline
              numberOfLines={3}
              dense
            />

            <Text style={styles.fieldLabel}>Categoria *</Text>
            <View style={styles.row}>
              {(['active', 'reactive', 'preventive'] as TaskCategory[]).map((cat) => (
                <Pressable
                  key={cat}
                  onPress={() => updateForm({ category: cat })}
                  style={[
                    styles.option,
                    form.category === cat && {
                      backgroundColor: `${categoryColors[cat]}25`,
                      borderColor: `${categoryColors[cat]}88`,
                    },
                  ]}
                >
                  <Text style={[styles.optionText, { color: categoryColors[cat] }]}>
                    {CATEGORY_LABELS[cat]}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Frequência *</Text>
            <View style={styles.row}>
              {(['occasional', 'recurring'] as ProcessScheduleMode[]).map((modeKey) => (
                <Pressable
                  key={modeKey}
                  onPress={() =>
                    updateForm({
                      scheduleMode: modeKey,
                      recurrence: modeKey === 'occasional' ? '' : form.recurrence,
                    })
                  }
                  style={[styles.option, form.scheduleMode === modeKey && styles.optionActive]}
                >
                  <Text style={styles.optionText}>
                    {modeKey === 'occasional' ? 'Ocasional' : 'Frequente'}
                  </Text>
                </Pressable>
              ))}
            </View>

            {form.scheduleMode === 'recurring' && (
              <>
                <Text style={styles.fieldLabel}>Intervalo *</Text>
                <View style={styles.recurrenceGrid}>
                  {RECURRENCES.map((rec) => (
                    <Pressable
                      key={rec}
                      onPress={() => updateForm({ recurrence: rec })}
                      style={[
                        styles.recurrenceChip,
                        form.recurrence === rec && styles.recurrenceChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.recurrenceText,
                          form.recurrence === rec && styles.recurrenceTextActive,
                        ]}
                      >
                        {RECURRENCE_LABELS[rec]}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}

            {showAbsoluteDeadline && (
              <DateInputField
                label={
                  form.category === 'active'
                    ? `Prazo final (${DATE_FORMAT_LABEL}) *`
                    : `Prazo final (${DATE_FORMAT_LABEL}) — opcional`
                }
                value={form.deadline}
                onChange={(deadline) => updateForm({ deadline })}
                placeholder={DATE_PLACEHOLDER}
              />
            )}

            {showRelativeOption && (
              <View style={styles.relativeBox}>
                <Pressable
                  onPress={() => updateForm({ hasRelativeDeadline: !form.hasRelativeDeadline })}
                  style={styles.relativeToggle}
                >
                  <MaterialCommunityIcons
                    name={form.hasRelativeDeadline ? 'checkbox-marked' : 'checkbox-blank-outline'}
                    size={20}
                    color={colors.indigo}
                  />
                  <Text style={styles.relativeLabel}>Definir prazo relativo (opcional)</Text>
                </Pressable>
                {form.hasRelativeDeadline && (
                  <View style={styles.row}>
                    <View style={styles.halfField}>
                      <TextInput
                        label="Quantidade"
                        value={form.deadlineRelativeValue}
                        onChangeText={(deadlineRelativeValue) =>
                          updateForm({ deadlineRelativeValue })
                        }
                        mode="outlined"
                        dense
                        keyboardType="number-pad"
                      />
                    </View>
                    <View style={styles.halfField}>
                      <View style={styles.row}>
                        {(['days', 'months'] as const).map((unit) => (
                          <Pressable
                            key={unit}
                            onPress={() => updateForm({ deadlineRelativeUnit: unit })}
                            style={[
                              styles.option,
                              form.deadlineRelativeUnit === unit && styles.optionActive,
                            ]}
                          >
                            <Text style={styles.optionText}>
                              {unit === 'days' ? 'Dias' : 'Meses'}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  </View>
                )}
              </View>
            )}

            {form.category === 'reactive' && (
              <Text style={styles.hint}>
                Processos reativos ficam aguardando ativação. Somente o gestor ou colaboradores
                indicados poderão vê-los e ativá-los. Ao ativar, será solicitada uma descrição da
                ocorrência (mín. 50 caracteres).
              </Text>
            )}

            {showActivatorPicker && (
              <>
                <Pressable
                  onPress={() => setShowActivators((value) => !value)}
                  style={styles.assignButton}
                >
                  <MaterialCommunityIcons name="flash-outline" size={18} color={colors.indigo} />
                  <Text style={styles.assignButtonText}>Quem pode ativar</Text>
                  <MaterialCommunityIcons
                    name={showActivators ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={colors.muted}
                  />
                </Pressable>

                {showActivators && (
                  <View style={styles.assignPanel}>
                    <Text style={styles.sectionHint}>
                      Opcional. Colaboradores selecionados verão este processo e poderão ativá-lo.
                      O gestor sempre pode ativar.
                    </Text>
                    {form.activatorIds.length > 0 && (
                      <Text style={styles.assigneeSummary}>
                        {form.activatorIds.length === 1
                          ? '1 colaborador autorizado'
                          : `${form.activatorIds.length} colaboradores autorizados`}
                      </Text>
                    )}
                    <TextInput
                      mode="outlined"
                      value={activatorSearch}
                      onChangeText={setActivatorSearch}
                      placeholder="Buscar colaborador..."
                      dense
                      left={<TextInput.Icon icon="magnify" />}
                      style={styles.searchInput}
                    />
                    {filteredActivators.map((member) => {
                      const selected = form.activatorIds.includes(member.id);
                      return (
                        <Pressable
                          key={member.id}
                          onPress={() => toggleActivator(member.id)}
                          style={[styles.teamChip, selected && styles.teamChipActive]}
                        >
                          <Avatar
                            name={member.name}
                            colorIndex={getTeamMemberColorIndex(team, member.id)}
                            size="sm"
                          />
                          <View style={styles.teamChipInfo}>
                            <Text style={styles.teamChipName}>{member.name}</Text>
                            {member.jobTitle ? (
                              <Text style={styles.teamChipRole}>{member.jobTitle}</Text>
                            ) : null}
                          </View>
                          <MaterialCommunityIcons
                            name={selected ? 'checkbox-marked' : 'checkbox-blank-outline'}
                            size={18}
                            color={selected ? colors.indigo : colors.muted}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </>
            )}

            <Pressable
              onPress={() => setShowAssignees((value) => !value)}
              style={styles.assignButton}
            >
              <MaterialCommunityIcons name="account-multiple-plus" size={18} color={colors.indigo} />
              <Text style={styles.assignButtonText}>Atribuir processo inteiro</Text>
              <MaterialCommunityIcons
                name={showAssignees ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={colors.muted}
              />
            </Pressable>

            {showAssignees && (
              <View style={styles.assignPanel}>
                <Text style={styles.sectionHint}>
                  Opcional. Colaboradores e gestores, inclusive você. Com 2 ou mais pessoas, cada
                  etapa ficará dividida entre elas.
                </Text>
                <Text style={styles.assigneeSummary}>{assigneeSummary}</Text>
                <TextInput
                  mode="outlined"
                  value={assigneeSearch}
                  onChangeText={setAssigneeSearch}
                  placeholder="Buscar na equipe..."
                  dense
                  left={<TextInput.Icon icon="magnify" />}
                  style={styles.searchInput}
                />
                {filteredTeam.map((member) => {
                  const selected = form.processAssigneeIds.includes(member.id);
                  return (
                    <Pressable
                      key={member.id}
                      onPress={() => toggleProcessAssignee(member.id)}
                      style={[styles.teamChip, selected && styles.teamChipActive]}
                    >
                      <Avatar
                        name={member.name}
                        colorIndex={getTeamMemberColorIndex(team, member.id)}
                        size="sm"
                      />
                      <View style={styles.teamChipInfo}>
                        <Text style={styles.teamChipName}>
                          {formatAssignableMemberName(member, managerId)}
                        </Text>
                        {member.jobTitle ? (
                          <Text style={styles.teamChipRole}>{member.jobTitle}</Text>
                        ) : null}
                      </View>
                      <MaterialCommunityIcons
                        name={selected ? 'checkbox-marked' : 'checkbox-blank-outline'}
                        size={18}
                        color={selected ? colors.indigo : colors.muted}
                      />
                    </Pressable>
                  );
                })}
              </View>
            )}

            <Text style={styles.sectionTitle}>Etapas ({form.steps.length}) *</Text>

            {form.steps.map((step, index) => (
              <StepEditor
                key={step.key}
                step={step}
                index={index}
                team={assignableTeam}
                currentUserId={managerId}
                canRemove={form.steps.length > 1}
                expanded={expandedStepKey === step.key}
                onToggleExpand={() =>
                  setExpandedStepKey((current) => (current === step.key ? null : step.key))
                }
                onChange={(patch) => updateStep(step.key, patch)}
                onRemove={() => removeStep(step.key)}
                onToggleAssignee={(memberId) => toggleStepAssignee(step.key, memberId)}
              />
            ))}

            <Pressable onPress={addStep} style={styles.addStepLarge}>
              <MaterialCommunityIcons name="plus-circle-outline" size={22} color={colors.indigo} />
              <Text style={styles.addStepLargeText}>Adicionar etapa</Text>
            </Pressable>
          </ScrollView>

          <View style={styles.actions}>
            <Button mode="outlined" onPress={onDismiss} style={styles.actionButton}>
              Cancelar
            </Button>
            <Button mode="contained" onPress={handleSave} style={styles.actionButton}>
              {mode === 'create' ? 'Criar processo' : 'Salvar alterações'}
            </Button>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Portal>
  );
}

function StepEditor({
  step,
  index,
  team,
  currentUserId,
  canRemove,
  expanded,
  onToggleExpand,
  onChange,
  onRemove,
  onToggleAssignee,
}: {
  step: ProcessFormStep;
  index: number;
  team: User[];
  currentUserId?: string;
  canRemove: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
  onChange: (patch: Partial<ProcessFormStep>) => void;
  onRemove: () => void;
  onToggleAssignee: (memberId: string) => void;
}) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.processFormModalStyles;
  const effort = useEffortUnit();
  const assigneeLabel =
    step.assigneeIds.length === 0
      ? 'Sem responsável'
      : step.assigneeIds.length === 1
        ? team.find((m) => m.id === step.assigneeIds[0])?.name ?? '1 pessoa'
        : `${step.assigneeIds.length} pessoas`;
  const hasEstimate = step.hasTimeEstimate !== false;

  return (
    <View style={styles.stepCard}>
      <View style={styles.stepCardHeader}>
        <Text style={styles.stepCardTitle}>Etapa {index + 1}</Text>
        {canRemove && (
          <Pressable onPress={onRemove} hitSlop={8}>
            <MaterialCommunityIcons name="trash-can-outline" size={18} color={colors.red} />
          </Pressable>
        )}
      </View>
      <TextInput
        label="Título da etapa *"
        value={step.title}
        onChangeText={(title) => onChange({ title })}
        mode="outlined"
        dense
      />
      <TextInput
        label="Como realizar *"
        value={step.description}
        onChangeText={(description) => onChange({ description })}
        mode="outlined"
        multiline
        numberOfLines={2}
        dense
      />
      <Pressable
        onPress={() =>
          onChange({
            hasTimeEstimate: !hasEstimate,
            estimatedHours: hasEstimate ? '' : step.estimatedHours,
          })
        }
        style={styles.relativeToggle}
      >
        <MaterialCommunityIcons
          name={hasEstimate ? 'checkbox-blank-outline' : 'checkbox-marked'}
          size={20}
          color={hasEstimate ? colors.muted : colors.indigo}
        />
        <Text style={styles.relativeLabel}>Não tenho estimativa para esta etapa</Text>
      </Pressable>
      {hasEstimate ? (
        <TextInput
          label={`Estimativa (${effort.label}) *`}
          value={step.estimatedHours}
          onChangeText={(estimatedHours) => onChange({ estimatedHours })}
          mode="outlined"
          dense
          keyboardType="decimal-pad"
        />
      ) : (
        <Text style={styles.sectionHint}>
          Sem estimativa: esta etapa não gera urgência, não soma carga e não entra na avaliação de
          eficiência. O restante do processo continua igual.
        </Text>
      )}
      <Pressable onPress={onToggleExpand} style={styles.stepAssigneeToggle}>
        <MaterialCommunityIcons name="account-outline" size={16} color={colors.indigo} />
        <Text style={styles.stepAssigneeLabel}>Responsáveis: {assigneeLabel}</Text>
        <MaterialCommunityIcons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={colors.muted}
        />
      </Pressable>
      {expanded && (
        <View style={styles.stepAssigneeList}>
          {team.map((member) => {
            const selected = step.assigneeIds.includes(member.id);
            return (
              <Pressable
                key={member.id}
                onPress={() => onToggleAssignee(member.id)}
                style={[styles.teamChip, selected && styles.teamChipActive]}
              >
                <Avatar
                  name={member.name}
                  colorIndex={getTeamMemberColorIndex(team, member.id)}
                  size="sm"
                />
                <Text style={styles.teamChipName}>
                  {formatAssignableMemberName(member, currentUserId)}
                </Text>
                <MaterialCommunityIcons
                  name={selected ? 'checkbox-marked' : 'checkbox-blank-outline'}
                  size={18}
                  color={selected ? colors.indigo : colors.muted}
                />
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
