import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, Pressable, Alert } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { TextInput, SegmentedButtons } from 'react-native-paper';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { colors, categoryColors, getEfficiencyColor } from '@/config/theme';
import { managerTeamStyles as styles } from '@/config/styles';
import {
  CATEGORY_LABELS,
  EMPTY_USER_PERMISSIONS,
  PROCESS_PERMISSION_LABELS,
  OrganizationInviteStatus,
  OrganizationInviteView,
  TaskCategory,
  User,
  UserPermissions,
  UserRole,
  resolveUserPermissions,
} from '@/types';
import { listDemoTeam, getTeamEfficiency } from '@/services/processes.service';
import { api } from '@/services/api';
import { useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';

const EMPTY_EFFICIENCY: Record<TaskCategory, number> = { active: 0, reactive: 0, preventive: 0 };

const STATUS_LABEL: Record<OrganizationInviteStatus, string> = {
  pending: 'Pendente',
  used: 'Usado',
  expired: 'Expirado',
  revoked: 'Substituído',
};

const STATUS_COLOR: Record<OrganizationInviteStatus, string> = {
  pending: colors.gold,
  used: colors.green,
  expired: colors.red,
  revoked: colors.muted,
};

function averageEfficiency(map: Record<TaskCategory, number>): number {
  const values = Object.values(map);
  return values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0;
}

async function copyText(value: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // o campo abaixo permanece visível para copiar manualmente
  }
  return false;
}

export default function TeamScreen() {
  const version = useProcessesStore((state) => state.version);
  const { data: team = [] } = useAsyncData(() => listDemoTeam(), [version]);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.title}>Eficiência da Equipe</Text>
        <Text style={styles.subtitle}>
          Perfis de eficiência e acessos de criação, edição e exclusão de processos
        </Text>
      </View>

      <InvitePanel />

      {team.map((member, index) => (
        <TeamMemberCard key={member.id} member={member} index={index} version={version} />
      ))}
    </ScrollView>
  );
}

function InvitePanel() {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('employee');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSentTo, setLastSentTo] = useState<string | null>(null);
  const [lastLink, setLastLink] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const { data: invites = [] } = useAsyncData(() => api.organizations.listInvites(), [tick]);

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
    <Card style={styles.inviteCard}>
      <Text style={styles.inviteTitle}>Convidar para a organização</Text>
      <Text style={styles.inviteHint}>
        Enviamos o convite para o e-mail informado. O link vale 12 horas e só pode ser usado uma
        vez. Se expirar ou não chegar, envie novamente.
      </Text>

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
            Peça para conferir a caixa de entrada e o spam. O link vale 12 horas e só pode ser usado
            uma vez.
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

      {invites.map((invite) => (
        <View key={invite.id} style={styles.inviteRow}>
          <View style={styles.inviteRowInfo}>
            <Text style={styles.inviteEmail}>{invite.email}</Text>
            <Text style={[styles.inviteStatus, { color: STATUS_COLOR[invite.status] }]}>
              {invite.role === 'manager' ? 'Gestor' : 'Colaborador'} · {STATUS_LABEL[invite.status]}
            </Text>
          </View>
          {invite.status !== 'used' ? (
            <Pressable onPress={() => handleResend(invite)} style={styles.resendButton}>
              <Text style={styles.resendText}>Enviar novamente</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </Card>
  );
}

function TeamMemberCard({
  member,
  index,
  version,
}: {
  member: User;
  index: number;
  version: number;
}) {
  const notifyChange = useProcessesStore((state) => state.notifyChange);
  const { data: effMap = EMPTY_EFFICIENCY } = useAsyncData(
    () => getTeamEfficiency(member.id),
    [member.id, version],
  );
  const avg = averageEfficiency(effMap);
  const avgColor = getEfficiencyColor(avg);
  const resolved = resolveUserPermissions(member);
  const [permissions, setPermissions] = useState<UserPermissions>(resolved);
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
            <Text style={[styles.avg, { color: avgColor }]}>{avg}%</Text>
          </View>
          <Text style={styles.role}>{member.jobTitle}</Text>
        </View>
      </View>

      <View style={styles.categories}>
        {(Object.keys(effMap) as TaskCategory[]).map((cat) => (
          <View
            key={cat}
            style={[styles.catBox, { backgroundColor: `${categoryColors[cat]}12`, borderColor: `${categoryColors[cat]}30` }]}
          >
            <Text style={[styles.catValue, { color: categoryColors[cat] }]}>{effMap[cat]}%</Text>
            <Text style={styles.catLabel}>{CATEGORY_LABELS[cat]}</Text>
          </View>
        ))}
      </View>

      {member.role === 'employee' ? (
        <View style={styles.accessBox}>
          <Text style={styles.accessTitle}>Acessos de processos</Text>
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
    </Card>
  );
}
