import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { Button, Modal, Portal, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Avatar } from '@/components/ui/Avatar';
import { DateInputField } from '@/components/ui/DateInputField';
import { User, REACTIVE_INSTANCE_MIN_DESCRIPTION, ProcessWithSteps } from '@/types';
import { validateReactiveActivationInput } from '@/domain/process-form';
import { DATE_FORMAT_LABEL } from '@/domain/date-format';
import { filterTeamBySearch, getTeamMemberColorIndex, sortAssignableMembers, formatAssignableMemberName } from '@/domain/step-assignees';
import { activateReactiveProcess } from '@/services/processes.service';
import { useAppTheme } from '@/theme';

interface ActivateReactiveModalProps {
  template: ProcessWithSteps | null;
  team: User[];
  userId: string;
  visible: boolean;
  onDismiss: () => void;
  onActivated?: (instanceId: string) => void;
}

export function ActivateReactiveModal({
  template,
  team,
  userId,
  visible,
  onDismiss,
  onActivated,
}: ActivateReactiveModalProps) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.activateReactiveModalStyles;
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('');
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [showAssignees, setShowAssignees] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    if (!visible || !template) return;
    setTitle(template.title);
    setDescription('');
    setDeadline(template.deadline ?? '');
    setSearchQuery('');
    setErrors([]);
    setShowAssignees(false);
    const preset = [
      ...new Set(
        template.steps.flatMap((step) => step.assigneeIds ?? (step.assigneeId ? [step.assigneeId] : [])),
      ),
    ];
    setAssigneeIds(preset);
  }, [visible, template]);

  const assignableTeam = useMemo(
    () => sortAssignableMembers(team, userId),
    [team, userId],
  );
  const filteredTeam = useMemo(
    () => filterTeamBySearch(assignableTeam, searchQuery),
    [assignableTeam, searchQuery],
  );

  const relativeDeadlineHint = useMemo(() => {
    if (!template?.deadlineRelativeValue) return null;
    const unit = template.deadlineRelativeUnit === 'months' ? 'meses' : 'dias';
    return `Se não informar prazo, será aplicado o do modelo: ${template.deadlineRelativeValue} ${unit} após a ativação.`;
  }, [template]);

  const toggleAssignee = (memberId: string) => {
    setAssigneeIds((current) =>
      current.includes(memberId)
        ? current.filter((id) => id !== memberId)
        : [...current, memberId],
    );
  };

  const handleActivate = async () => {
    if (!template) return;
    const validationErrors = validateReactiveActivationInput({
      title,
      description,
      deadline: deadline.trim() || undefined,
    });
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    try {
      const instance = await activateReactiveProcess({
        templateId: template.id,
        title,
        instanceDescription: description,
        deadline: deadline.trim() || undefined,
        assigneeIds: assigneeIds.length > 0 ? assigneeIds : undefined,
        userId,
      });
      onActivated?.(instance.id);
      onDismiss();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : 'Falha ao ativar processo.']);
    }
  };

  if (!template) return null;

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.shell}>
        <Text style={styles.title}>Ativar processo reativo</Text>
        <Text style={styles.subtitle}>Modelo: {template.title}</Text>

        <ScrollView style={styles.scroll} nestedScrollEnabled keyboardShouldPersistTaps="handled">
          {errors.length > 0 && (
            <View style={styles.errorBox}>
              {errors.map((error) => (
                <Text key={error} style={styles.errorText}>
                  • {error}
                </Text>
              ))}
            </View>
          )}

          <TextInput
            label="Título do processo *"
            value={title}
            onChangeText={setTitle}
            mode="outlined"
            dense
          />

          <TextInput
            label={`Descrição da ocorrência (mín. ${REACTIVE_INSTANCE_MIN_DESCRIPTION} caracteres) *`}
            value={description}
            onChangeText={setDescription}
            mode="outlined"
            multiline
            numberOfLines={4}
          />
          <Text style={styles.charCount}>
            {description.trim().length}/{REACTIVE_INSTANCE_MIN_DESCRIPTION} caracteres
          </Text>

          <DateInputField
            label={`Prazo (${DATE_FORMAT_LABEL}) — opcional`}
            value={deadline}
            onChange={setDeadline}
          />
          {relativeDeadlineHint ? (
            <Text style={styles.hint}>{relativeDeadlineHint}</Text>
          ) : null}

          <Pressable onPress={() => setShowAssignees((v) => !v)} style={styles.assignToggle}>
            <MaterialCommunityIcons name="account-multiple-outline" size={18} color={colors.indigo} />
            <Text style={styles.assignToggleText}>
              Atribuir responsáveis {assigneeIds.length > 0 ? `(${assigneeIds.length})` : ''}
            </Text>
            <MaterialCommunityIcons
              name={showAssignees ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={colors.muted}
            />
          </Pressable>

          {showAssignees && (
            <View style={styles.assignList}>
              <TextInput
                mode="outlined"
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Buscar na equipe..."
                dense
                style={styles.search}
              />
              {filteredTeam.map((member) => {
                const selected = assigneeIds.includes(member.id);
                return (
                  <Pressable
                    key={member.id}
                    onPress={() => toggleAssignee(member.id)}
                    style={[styles.chip, selected && styles.chipActive]}
                  >
                    <Avatar
                      name={member.name}
                      colorIndex={getTeamMemberColorIndex(team, member.id)}
                      size="sm"
                    />
                    <Text style={styles.chipName}>
                      {formatAssignableMemberName(member, userId)}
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
        </ScrollView>

        <View style={styles.actions}>
          <Button mode="outlined" onPress={onDismiss} style={styles.actionBtn}>
            Cancelar
          </Button>
          <Button mode="contained" onPress={handleActivate} style={styles.actionBtn}>
            Ativar
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}