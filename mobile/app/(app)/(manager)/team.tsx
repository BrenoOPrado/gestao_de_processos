import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, Pressable, Alert, KeyboardAvoidingView, useWindowDimensions } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Button, Modal, Portal, SegmentedButtons, TextInput } from 'react-native-paper';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Avatar } from '@/components/ui/Avatar';
import { useAppTheme } from '@/theme';
import { translateKnownError, useI18n } from '@/i18n';
import {
  CAPACITY_PERIODS,
  CapacityPeriod,
  EMPTY_CATEGORY_EFFICIENCY,
  EMPTY_USER_PERMISSIONS,
  INVITE_STATUS_COLORS,
  OrganizationInviteView,
  TaskCategory,
  User,
  UserPermissions,
  UserRole,
  averageCategoryEfficiency,
  getEfficiencyPresentation,
  resolveUserPermissions,
} from '@/types';
import { listTeam, getTeamEfficiency } from '@/services/processes.service';
import { listManagementTeamEfficiency } from '@/services/management-review.service';
import { api } from '@/services/api';
import { copyText } from '@/utils/clipboard';
import { modalKeyboardBehavior } from '@/utils/keyboard';
import { useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';
import { useEffortUnit } from '@/hooks/useEffortUnit';

export default function TeamScreen() {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.managerTeamStyles;
  const { t } = useI18n();
  const version = useProcessesStore((state) => state.version);
  const [inviteOpen, setInviteOpen] = useState(false);
  const { data: team = [] } = useAsyncData(() => listTeam(), [version]);
  const { data: managementEfficiency } = useAsyncData(
    () => listManagementTeamEfficiency(),
    [version],
  );
  const managementRows = Array.isArray(managementEfficiency) ? managementEfficiency : [];
  const managementById = Object.fromEntries(
    managementRows.map((item) => [item.managerId, item]),
  );

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.titleRow}>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>{t('team.title')}</Text>
            <Text style={styles.subtitle}>{t('team.subtitle')}</Text>
          </View>
          <Pressable
            onPress={() => setInviteOpen(true)}
            style={styles.inviteIconButton}
            accessibilityLabel={t('team.invitePeople')}
          >
            <MaterialCommunityIcons name="account-plus" size={22} color={colors.onIndigo} />
          </Pressable>
        </View>

        {team.length === 0 ? (
          <EmptyState icon="account-plus-outline" title={t('team.emptyTitle')} text={t('team.emptyHint')}>
            <Pressable onPress={() => setInviteOpen(true)} style={styles.inviteSubmit}>
              <Text style={styles.inviteSubmitText}>{t('team.invitePeople')}</Text>
            </Pressable>
          </EmptyState>
        ) : (
          team.map((member, index) => (
            <TeamMemberCard
              key={member.id}
              member={member}
              index={index}
              version={version}
              managementEfficiency={managementById[member.id]?.efficiency ?? 0}
            />
          ))
        )}
      </ScrollView>

      <InviteModal visible={inviteOpen} onDismiss={() => setInviteOpen(false)} />
    </View>
  );
}

function InviteModal({ visible, onDismiss }: { visible: boolean; onDismiss: () => void }) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.managerTeamStyles;
  const { t } = useI18n();
  // A área de rolagem precisa de altura limitada em pixels: com porcentagem, o
  // conteúdo ficava mais alto que o cartão e saía pelas bordas da tela.
  const { height: windowHeight } = useWindowDimensions();
  const scrollMaxHeight = Math.floor(windowHeight * 0.88) - 32;
  const effort = useEffortUnit();
  const [email, setEmail] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [weeklyCapacity, setWeeklyCapacity] = useState('');
  const [capacityPeriod, setCapacityPeriod] = useState<CapacityPeriod>('week');
  const [role, setRole] = useState<UserRole>('employee');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSentTo, setLastSentTo] = useState<string | null>(null);
  const [lastLink, setLastLink] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const { data: invites = [] } = useAsyncData(
    () => (visible ? api.organizations.listInvites() : Promise.resolve([])),
    [tick, visible],
  );

  useEffect(() => {
    if (!visible) return;
    setEmail('');
    setJobTitle('');
    setWeeklyCapacity('');
    setCapacityPeriod('week');
    setRole('employee');
    setError(null);
    setLastSentTo(null);
    setLastLink(null);
    setTick((value) => value + 1);
  }, [visible]);

  const handleCreate = async () => {
    setError(null);
    setSending(true);
    try {
      const created = await api.organizations.createInvite(
        email.trim(),
        role,
        jobTitle.trim(),
        Number(weeklyCapacity.replace(',', '.')),
        capacityPeriod,
      );
      setLastSentTo(created.email);
      setLastLink(created.acceptUrl ?? null);
      setEmail('');
      setJobTitle('');
      setWeeklyCapacity('');
      setCapacityPeriod('week');
      setTick((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.invite'));
    } finally {
      setSending(false);
    }
  };

  const handleResend = async (invite: OrganizationInviteView) => {
    setError(null);
    try {
      const created = await api.organizations.resendInvite(invite.id);
      setLastSentTo(created.email);
      setLastLink(created.acceptUrl ?? null);
      setTick((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.inviteResend'));
    }
  };

  const handleCopy = async (url: string) => {
    const copied = await copyText(url);
    Alert.alert(
      copied ? t('team.copiedTitle') : t('team.copyTitle'),
      copied ? t('team.copiedBody') : t('team.copyBody'),
    );
  };

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.inviteModal}>
        <KeyboardAvoidingView behavior={modalKeyboardBehavior}>
          <ScrollView
            style={[styles.inviteModalScroll, { maxHeight: scrollMaxHeight }]}
            contentContainerStyle={styles.inviteModalBody}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
          >
            <View style={styles.inviteModalHeader}>
            <View style={styles.titleBlock}>
              <Text style={styles.inviteTitle}>{t('team.inviteTitle')}</Text>
              <Text style={styles.inviteHint}>{t('team.inviteHint')}</Text>
            </View>
            <Pressable onPress={onDismiss} style={styles.inviteClose} accessibilityLabel={t('common.close')}>
              <MaterialCommunityIcons name="close" size={20} color={colors.darkGray} />
            </Pressable>
          </View>

          <TextInput
            label={t('auth.email')}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            mode="outlined"
            dense
          />
          <SegmentedButtons
            value={role}
            onValueChange={(value) => setRole(value as UserRole)}
            buttons={[
              { value: 'employee', label: t('domain.role.employee') },
              { value: 'manager', label: t('domain.role.manager') },
            ]}
          />
          <TextInput
            label={t('team.inviteJobTitle')}
            value={jobTitle}
            onChangeText={setJobTitle}
            mode="outlined"
            dense
          />
          <View style={styles.capacityField}>
            <Text style={styles.capacityFieldLabel}>{t('team.capacityBlock')}</Text>
            <View style={styles.capacityPeriodRow}>
              {CAPACITY_PERIODS.map((period) => {
                const active = capacityPeriod === period;
                return (
                  <Pressable
                    key={period}
                    onPress={() => setCapacityPeriod(period)}
                    style={[styles.capacityPeriodChip, active && styles.capacityPeriodChipActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <Text
                      style={[
                        styles.capacityPeriodChipText,
                        active && styles.capacityPeriodChipTextActive,
                      ]}
                    >
                      {t(`domain.capacityPeriod.${period}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              label={t('team.inviteCapacity', {
                unit: effort.label,
                period: t(`domain.capacityPeriod.${capacityPeriod}`),
              })}
              value={weeklyCapacity}
              onChangeText={setWeeklyCapacity}
              keyboardType="decimal-pad"
              mode="outlined"
              dense
            />
          </View>

          {error ? <Text style={styles.inviteError}>{translateKnownError(t, error)}</Text> : null}

          <Pressable
            onPress={handleCreate}
            disabled={sending || !email.trim() || !jobTitle.trim() || !weeklyCapacity.trim()}
            style={[
              styles.inviteSubmit,
              (sending || !email.trim() || !jobTitle.trim() || !weeklyCapacity.trim()) &&
                styles.inviteSubmitDisabled,
            ]}
          >
            <Text style={styles.inviteSubmitText}>{sending ? t('team.sending') : t('team.sendInvite')}</Text>
          </Pressable>

          {lastSentTo ? (
            <View style={styles.linkBox}>
              <Text style={styles.linkLabel}>{t('team.sentTo', { email: lastSentTo })}</Text>
              <Text style={styles.linkText}>{t('team.sentHint')}</Text>
              {lastLink ? (
                <>
                  <Text selectable style={styles.linkText}>
                    {lastLink}
                  </Text>
                  <Pressable onPress={() => handleCopy(lastLink)} style={styles.copyButton}>
                    <Text style={styles.copyButtonText}>{t('team.copyLink')}</Text>
                  </Pressable>
                </>
              ) : null}
            </View>
          ) : null}

          {invites.length > 0 ? (
            <View style={styles.inviteList}>
              {invites.map((invite) => (
                <View key={invite.id} style={styles.inviteRow}>
                  <View style={styles.inviteRowInfo}>
                    <Text style={styles.inviteEmail}>{invite.email}</Text>
                    <Text style={[styles.inviteStatus, { color: INVITE_STATUS_COLORS[invite.status] }]}>
                      {t(`domain.role.${invite.role}`)}
                      {invite.jobTitle ? ` · ${invite.jobTitle}` : ''}
                      {invite.weeklyCapacityHours != null
                        ? ` · ${effort.formatCapacity(invite.weeklyCapacityHours, invite.capacityPeriod)}`
                        : ''}{' '}
                      · {t(`domain.inviteStatus.${invite.status}`)}
                    </Text>
                  </View>
                  {invite.status !== 'used' ? (
                    <Pressable onPress={() => handleResend(invite)} style={styles.resendButton}>
                      <Text style={styles.resendText}>{t('team.resend')}</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </Portal>
  );
}

function TeamMemberCard({
  member,
  index,
  version,
  managementEfficiency,
}: {
  member: User;
  index: number;
  version: number;
  managementEfficiency: number;
}) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.managerTeamStyles;
  const { t } = useI18n();
  const notifyChange = useProcessesStore((state) => state.notifyChange);
  const { data: effMap = EMPTY_CATEGORY_EFFICIENCY } = useAsyncData(
    () =>
      member.role === 'employee'
        ? getTeamEfficiency(member.id)
        : Promise.resolve(EMPTY_CATEGORY_EFFICIENCY),
    [member.id, member.role, version],
  );
  const avg = averageCategoryEfficiency(effMap);
  const avgBand = getEfficiencyPresentation(avg);
  const managementBand = getEfficiencyPresentation(managementEfficiency);
  const resolved = resolveUserPermissions(member);
  const [permissions, setPermissions] = useState<UserPermissions>(resolved);
  const [accessOpen, setAccessOpen] = useState(false);
  const [savingKey, setSavingKey] = useState<keyof UserPermissions | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);

  useEffect(() => {
    setPermissions(resolved);
  }, [resolved.createProcesses, resolved.editOwnProcesses, resolved.deleteOwnProcesses]);

  const offboardMember = async () => {
    try {
      await api.team.offboard(member.id);
      notifyChange();
      Alert.alert(t('offboarding.done'));
    } catch (err) {
      Alert.alert(
        t('offboarding.errorDefault'),
        err instanceof Error ? translateKnownError(t, err.message) : undefined,
      );
    }
  };

  const confirmOffboard = () => {
    Alert.alert(t('offboarding.confirmTitle'), t('offboarding.confirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('offboarding.confirmAction'), style: 'destructive', onPress: () => void offboardMember() },
    ]);
  };

  const toggleAccess = async (key: keyof UserPermissions) => {
    setAccessError(null);
    setSavingKey(key);
    const next: UserPermissions = { ...EMPTY_USER_PERMISSIONS, ...permissions, [key]: !permissions[key] };
    setPermissions(next);
    try {
      await api.team.updatePermissions(member.id, next);
      notifyChange();
    } catch (err) {
      setPermissions(resolved);
      setAccessError(err instanceof Error ? err.message : t('errors.access'));
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Avatar name={member.name} colorIndex={index} />
        <View style={styles.headerInfo}>
          <View style={styles.headerTop}>
            <Text style={styles.name}>{member.name}</Text>
            {member.role === 'employee' ? (
              <View style={styles.avgBlock}>
                {avgBand.band === 'none' ? (
                  <Text style={[styles.avgBandLabel, { color: avgBand.color }]}>{t(`domain.efficiency.${avgBand.band}`)}</Text>
                ) : (
                  <>
                    <Text style={[styles.avg, { color: avgBand.color }]}>{avg}%</Text>
                    <Text style={[styles.avgBandLabel, { color: avgBand.color }]}>{t(`domain.efficiency.${avgBand.band}`)}</Text>
                  </>
                )}
              </View>
            ) : (
              <View style={styles.avgBlock}>
                {managementBand.band === 'none' ? (
                  <Text style={[styles.avgBandLabel, { color: managementBand.color }]}>
                    {t(`domain.efficiency.${managementBand.band}`)}
                  </Text>
                ) : (
                  <>
                    <Text style={[styles.avg, { color: managementBand.color }]}>
                      {managementEfficiency}%
                    </Text>
                    <Text style={[styles.avgBandLabel, { color: managementBand.color }]}>
                      {t(`domain.efficiency.${managementBand.band}`)}
                    </Text>
                  </>
                )}
              </View>
            )}
          </View>
          <Text style={styles.role}>{member.jobTitle}</Text>
        </View>
      </View>

      {member.role === 'employee' ? (
        <View style={styles.categories}>
          {(Object.keys(effMap) as TaskCategory[]).map((cat) => {
            const band = getEfficiencyPresentation(effMap[cat]);
            return (
              <View
                key={cat}
                style={[styles.catBox, { backgroundColor: `${band.color}12`, borderColor: `${band.color}30` }]}
              >
                <Text style={[styles.catValue, { color: band.color }]}>
                  {band.band === 'none' ? t(`domain.efficiency.${band.band}`) : `${effMap[cat]}%`}
                </Text>
                <Text style={styles.catLabel}>{t(`domain.category.${cat}`)}</Text>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={styles.managerEvalHint}>{t('team.managerEvalHint')}</Text>
      )}

      {member.role === 'employee' ? (
        <View style={styles.accessBox}>
          <Pressable
            onPress={() => setAccessOpen((open) => !open)}
            style={styles.accessToggle}
            accessibilityLabel={t('team.memberAccess')}
          >
            <MaterialCommunityIcons name="shield-account-outline" size={18} color={colors.indigo} />
            <Text style={styles.accessTitle}>{t('team.memberAccess')}</Text>
            <MaterialCommunityIcons
              name={accessOpen ? 'chevron-up' : 'chevron-down'}
              size={20}
              color={colors.muted}
            />
          </Pressable>
          {accessOpen ? (
            <View style={styles.accessOptions}>
              <Text style={styles.accessHint}>{t('team.accessHint')}</Text>
              {(Object.keys(EMPTY_USER_PERMISSIONS) as (keyof UserPermissions)[]).map((key) => {
                const enabled = permissions[key];
                return (
                  <Pressable
                    key={key}
                    onPress={() => void toggleAccess(key)}
                    disabled={savingKey !== null}
                    style={styles.accessRow}
                  >
                    <MaterialCommunityIcons
                      name={enabled ? 'checkbox-marked' : 'checkbox-blank-outline'}
                      size={20}
                      color={enabled ? colors.indigo : colors.muted}
                    />
                    <Text style={styles.accessLabel}>{t(`domain.permission.${key}`)}</Text>
                  </Pressable>
                );
              })}
              {accessError ? <Text style={styles.inviteError}>{translateKnownError(t, accessError)}</Text> : null}
            </View>
          ) : null}
        </View>
      ) : null}
      {member.role === 'employee' ? (
        <Button mode="text" icon="account-off-outline" textColor={colors.red} onPress={confirmOffboard}>
          {t('offboarding.manageButton')}
        </Button>
      ) : null}
    </Card>
  );
}
