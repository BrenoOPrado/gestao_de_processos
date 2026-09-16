import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, Pressable, Alert, KeyboardAvoidingView } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Modal, Portal, SegmentedButtons, TextInput } from 'react-native-paper';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { useAppTheme } from '@/theme';
import {
  CATEGORY_LABELS,
  EMPTY_CATEGORY_EFFICIENCY,
  EMPTY_USER_PERMISSIONS,
  INVITE_STATUS_COLORS,
  INVITE_STATUS_LABELS,
  PROCESS_PERMISSION_LABELS,
  OrganizationInviteView,
  TaskCategory,
  User,
  UserPermissions,
  UserRole,
  averageCategoryEfficiency,
  getEfficiencyPresentation,
  resolveUserPermissions,
} from '@/types';
import { listDemoTeam, getTeamEfficiency } from '@/services/processes.service';
import { listManagementTeamEfficiency } from '@/services/management-review.service';
import { api } from '@/services/api';
import { copyText } from '@/utils/clipboard';
import { modalKeyboardBehavior } from '@/utils/keyboard';
import { useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';

export default function TeamScreen() {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.managerTeamStyles;
  const version = useProcessesStore((state) => state.version);
  const [inviteOpen, setInviteOpen] = useState(false);
  const { data: team = [] } = useAsyncData(() => listDemoTeam(), [version]);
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
            <Text style={styles.title}>Eficiência da Equipe</Text>
            <Text style={styles.subtitle}>
              Perfis de eficiência e acessos de criação, edição e exclusão de processos
            </Text>
          </View>
          <Pressable
            onPress={() => setInviteOpen(true)}
            style={styles.inviteIconButton}
            accessibilityLabel="Convidar pessoas"
          >
            <MaterialCommunityIcons name="account-plus" size={22} color={colors.onIndigo} />
          </Pressable>
        </View>

        {team.map((member, index) => (
          <TeamMemberCard
            key={member.id}
            member={member}
            index={index}
            version={version}
            managementEfficiency={managementById[member.id]?.efficiency ?? 0}
          />
        ))}
      </ScrollView>

      <InviteModal visible={inviteOpen} onDismiss={() => setInviteOpen(false)} />
    </View>
  );
}

function InviteModal({ visible, onDismiss }: { visible: boolean; onDismiss: () => void }) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.managerTeamStyles;
  const [email, setEmail] = useState('');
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
      const created = await api.organizations.createInvite(email.trim(), role);
      setLastSentTo(created.email);
      setLastLink(created.acceptUrl ?? null);
      setEmail('');
      setTick((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o convite.');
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
      setError(err instanceof Error ? err.message : 'Não foi possível reenviar o convite.');
    }
  };

  const handleCopy = async (url: string) => {
    const copied = await copyText(url);
    Alert.alert(
      copied ? 'Link copiado' : 'Copie o link',
      copied
        ? 'O convite vale 12 horas e só pode ser usado uma vez. Se perder, envie novamente.'
        : 'Selecione o texto abaixo e copie. O convite vale 12 horas e só pode ser usado uma vez.',
    );
  };

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.inviteModal}>
        <KeyboardAvoidingView behavior={modalKeyboardBehavior}>
          <View style={styles.inviteModalBody}>
            <View style={styles.inviteModalHeader}>
            <View style={styles.titleBlock}>
              <Text style={styles.inviteTitle}>Convidar para a organização</Text>
              <Text style={styles.inviteHint}>
                Informe o e-mail, escolha o papel e envie o convite. O link vale 12 horas e só pode
                ser usado uma vez.
              </Text>
            </View>
            <Pressable onPress={onDismiss} style={styles.inviteClose} accessibilityLabel="Fechar">
              <MaterialCommunityIcons name="close" size={20} color={colors.darkGray} />
            </Pressable>
          </View>

          <TextInput
            label="E-mail"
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
              { value: 'employee', label: 'Colaborador' },
              { value: 'manager', label: 'Gestor' },
            ]}
          />

          {error ? <Text style={styles.inviteError}>{error}</Text> : null}

          <Pressable
            onPress={handleCreate}
            disabled={sending || !email.trim()}
            style={[styles.inviteSubmit, (sending || !email.trim()) && styles.inviteSubmitDisabled]}
          >
            <Text style={styles.inviteSubmitText}>{sending ? 'Enviando…' : 'Enviar convite'}</Text>
          </Pressable>

          {lastSentTo ? (
            <View style={styles.linkBox}>
              <Text style={styles.linkLabel}>Convite enviado para {lastSentTo}</Text>
              <Text style={styles.linkText}>
                Peça para conferir a caixa de entrada e o spam. O link vale 12 horas e só pode ser
                usado uma vez.
              </Text>
              {lastLink ? (
                <>
                  <Text selectable style={styles.linkText}>
                    {lastLink}
                  </Text>
                  <Pressable onPress={() => handleCopy(lastLink)} style={styles.copyButton}>
                    <Text style={styles.copyButtonText}>Copiar link</Text>
                  </Pressable>
                </>
              ) : null}
            </View>
          ) : null}

          {invites.length > 0 ? (
            <ScrollView nestedScrollEnabled style={styles.inviteList}>
              {invites.map((invite) => (
                <View key={invite.id} style={styles.inviteRow}>
                  <View style={styles.inviteRowInfo}>
                    <Text style={styles.inviteEmail}>{invite.email}</Text>
                    <Text style={[styles.inviteStatus, { color: INVITE_STATUS_COLORS[invite.status] }]}>
                      {invite.role === 'manager' ? 'Gestor' : 'Colaborador'} ·{' '}
                      {INVITE_STATUS_LABELS[invite.status]}
                    </Text>
                  </View>
                  {invite.status !== 'used' ? (
                    <Pressable onPress={() => handleResend(invite)} style={styles.resendButton}>
                      <Text style={styles.resendText}>Enviar novamente</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </ScrollView>
          ) : null}
          </View>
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
      setAccessError(err instanceof Error ? err.message : 'Não foi possível atualizar o acesso.');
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
                  <Text style={[styles.avgBandLabel, { color: avgBand.color }]}>{avgBand.label}</Text>
                ) : (
                  <>
                    <Text style={[styles.avg, { color: avgBand.color }]}>{avg}%</Text>
                    <Text style={[styles.avgBandLabel, { color: avgBand.color }]}>{avgBand.label}</Text>
                  </>
                )}
              </View>
            ) : (
              <View style={styles.avgBlock}>
                {managementBand.band === 'none' ? (
                  <Text style={[styles.avgBandLabel, { color: managementBand.color }]}>
                    {managementBand.label}
                  </Text>
                ) : (
                  <>
                    <Text style={[styles.avg, { color: managementBand.color }]}>
                      {managementEfficiency}%
                    </Text>
                    <Text style={[styles.avgBandLabel, { color: managementBand.color }]}>
                      {managementBand.label}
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
                  {band.band === 'none' ? band.label : `${effMap[cat]}%`}
                </Text>
                <Text style={styles.catLabel}>{CATEGORY_LABELS[cat]}</Text>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={styles.managerEvalHint}>
          Eficiência em gestão — avaliação coletiva anônima dos colaboradores.
        </Text>
      )}

      {member.role === 'employee' ? (
        <View style={styles.accessBox}>
          <Pressable
            onPress={() => setAccessOpen((open) => !open)}
            style={styles.accessToggle}
            accessibilityLabel="Acessos do colaborador"
          >
            <MaterialCommunityIcons name="shield-account-outline" size={18} color={colors.indigo} />
            <Text style={styles.accessTitle}>Acessos do colaborador</Text>
            <MaterialCommunityIcons
              name={accessOpen ? 'chevron-up' : 'chevron-down'}
              size={20}
              color={colors.muted}
            />
          </Pressable>
          {accessOpen ? (
            <View style={styles.accessOptions}>
              <Text style={styles.accessHint}>
                Liberar permite que esta pessoa gerencie só o que ela mesma criar. Sem acesso, a aba
                Gestão fica só para consulta dos processos que ela já tenha criado.
              </Text>
              {(Object.keys(PROCESS_PERMISSION_LABELS) as (keyof UserPermissions)[]).map((key) => {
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
                    <Text style={styles.accessLabel}>{PROCESS_PERMISSION_LABELS[key]}</Text>
                  </Pressable>
                );
              })}
              {accessError ? <Text style={styles.inviteError}>{accessError}</Text> : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}
