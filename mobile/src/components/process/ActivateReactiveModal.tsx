import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { Button, Modal, Portal, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Avatar } from '@/components/ui/Avatar';
import { DateInputField } from '@/components/ui/DateInputField';
import { User, REACTIVE_INSTANCE_MIN_DESCRIPTION, ProcessWithSteps } from '@/types';
import { validateReactiveActivationInput } from '@/domain/process-form';
import { filterTeamBySearch, getTeamMemberColorIndex, sortAssignableMembers } from '@/domain/step-assignees';
import { activateReactiveProcess } from '@/services/processes.service';
import { useAppTheme } from '@/theme';
import { formatMemberYou, translateKnownError, useI18n } from '@/i18n';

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
  const { t } = useI18n();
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
    const unit =
      template.deadlineRelativeUnit === 'months' ? t('domain.unit.monthsLower') : t('domain.unit.daysLower');
    return t('activate.relativeHint', {
      value: template.deadlineRelativeValue,
      unit,
    });
  }, [template, t]);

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
      setErrors([error instanceof Error ? error.message : t('errors.activate')]);
    }
  };

  if (!template) return null;

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.shell}>
        <Text style={styles.title}>{t('activate.title')}</Text>
        <Text style={styles.subtitle}>{t('activate.model', { title: template.title })}</Text>

        <ScrollView style={styles.scroll} nestedScrollEnabled keyboardShouldPersistTaps="handled">
          {errors.length > 0 && (
            <View style={styles.errorBox}>
              {errors.map((error) => (
                <Text key={error} style={styles.errorText}>
                  • {translateKnownError(t, error)}
                </Text>
              ))}
            </View>
          )}

          <TextInput
            label={t('activate.processTitle')}
            value={title}
            onChangeText={setTitle}
            mode="outlined"
            dense
          />

          <TextInput
            label={t('activate.occurrence', { count: REACTIVE_INSTANCE_MIN_DESCRIPTION })}
            value={description}
            onChangeText={setDescription}
            mode="outlined"
            multiline
            numberOfLines={4}
          />
          <Text style={styles.charCount}>
            {t('activate.chars', {
              current: description.trim().length,
              min: REACTIVE_INSTANCE_MIN_DESCRIPTION,
            })}
          </Text>

          <DateInputField
            label={t('activate.deadlineOptional', { format: t('dates.formatLabel') })}
            value={deadline}
            onChange={setDeadline}
          />
          {relativeDeadlineHint ? (
            <Text style={styles.hint}>{relativeDeadlineHint}</Text>
          ) : null}

          <Pressable onPress={() => setShowAssignees((v) => !v)} style={styles.assignToggle}>
            <MaterialCommunityIcons name="account-multiple-outline" size={18} color={colors.indigo} />
            <Text style={styles.assignToggleText}>
              {assigneeIds.length > 0
                ? t('activate.assignCount', { count: assigneeIds.length })
                : t('activate.assign')}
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
                placeholder={t('form.searchTeam')}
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
                      {formatMemberYou(t, member, userId)}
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
            {t('common.cancel')}
          </Button>
          <Button mode="contained" onPress={handleActivate} style={styles.actionBtn}>
            {t('activate.action')}
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}