import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { Button, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { colors } from '@/config/theme';
import { profileScreenStyles as styles } from '@/config/styles';
import { useAuthStore, useCurrentUser, useCurrentOrganization, useProcessesStore } from '@/stores';
import { api } from '@/services/api';
import {
  addManagementReviewTopic,
  getManagementReviewDashboard,
  removeManagementReviewTopic,
  requestManagementReview,
  updateManagementReviewFrequency,
  updateManagementReviewTopic,
} from '@/services/management-review.service';
import { useAsyncData } from '@/hooks/useApi';
import {
  MANAGEMENT_REVIEW_FREQUENCIES,
  MANAGEMENT_REVIEW_FREQUENCY_LABELS,
  ManagementReviewAnonymousTopicResult,
  ManagementReviewTopic,
  canEditOrganizationEffortUnit,
  getEfficiencyPresentation,
  normalizeEffortUnitLabel,
} from '@/types';

export default function ProfileScreen() {
  const user = useCurrentUser();
  const organization = useCurrentOrganization();
  const logout = useAuthStore((s) => s.logout);
  const refreshUser = useAuthStore((s) => s.refreshUser);
  const notifyChange = useProcessesStore((s) => s.notifyChange);
  const [tick, setTick] = useState(0);
  const { data: dashboard, error, refetch } = useAsyncData(
    () => getManagementReviewDashboard(),
    [tick],
  );

  if (!user) return null;

  const efficiencyBand = getEfficiencyPresentation(dashboard?.efficiency ?? 0);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Card style={styles.headerCard}>
        <Avatar name={user.name} size="lg" />
        <View>
          <Text style={styles.name}>{user.name}</Text>
          <Text style={styles.role}>{user.jobTitle}</Text>
        </View>
      </Card>

      {organization ? (
        <EffortUnitSettings
          canEdit={canEditOrganizationEffortUnit(user, organization)}
          currentLabel={normalizeEffortUnitLabel(organization.effortUnitLabel)}
          onSaved={refreshUser}
        />
      ) : null}

      <Card style={[styles.scoreCard, { borderColor: `${efficiencyBand.color}55` }]}>
        <Text style={styles.scoreLabel}>EFICIÊNCIA EM GESTÃO</Text>
        <Text style={[styles.scoreValue, { color: efficiencyBand.color }]}>
          {efficiencyBand.band === 'none'
            ? efficiencyBand.label
            : `${dashboard?.efficiency ?? 0}%`}
        </Text>
        <Text style={styles.scoreHint}>
          {efficiencyBand.band === 'none'
            ? 'Ainda sem respostas anônimas da equipe'
            : `${efficiencyBand.label} · ${dashboard?.responseCount ?? 0} resposta${
                (dashboard?.responseCount ?? 0) === 1 ? '' : 's'
              } anônima${(dashboard?.responseCount ?? 0) === 1 ? '' : 's'}`}
        </Text>
      </Card>

      {error ? <Text style={styles.effortError}>{error}</Text> : null}

      {dashboard ? (
        <ManagementReviewSettings
          dashboard={dashboard}
          onChanged={() => {
            setTick((value) => value + 1);
            notifyChange();
            refetch();
          }}
        />
      ) : null}

      <Button mode="outlined" onPress={logout} textColor={colors.red}>
        Sair da conta
      </Button>
    </ScrollView>
  );
}

function ManagementReviewSettings({
  dashboard,
  onChanged,
}: {
  dashboard: Awaited<ReturnType<typeof getManagementReviewDashboard>>;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingPrompt, setEditingPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const topics = useMemo(() => sortReviewTopics(dashboard.topics), [dashboard.topics]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setPrompt('');
      setAdding(false);
      setEditingId(null);
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {dashboard.history.length > 0 ? (
        <View style={styles.historyGroup}>
          <Pressable onPress={() => setHistoryOpen((visible) => !visible)} style={styles.historyToggle}>
            <View style={styles.historyToggleCopy}>
              <Text style={styles.historyToggleTitle}>Histórico anônimo</Text>
              <Text style={styles.historyToggleHint}>
                {dashboard.history.length} ciclo{dashboard.history.length === 1 ? '' : 's'} encerrado
                {dashboard.history.length === 1 ? '' : 's'}
              </Text>
            </View>
            <MaterialCommunityIcons
              name={historyOpen ? 'chevron-up' : 'chevron-down'}
              size={20}
              color={colors.muted}
            />
          </Pressable>
          {historyOpen
            ? dashboard.history.map((item) => (
                <Card key={item.cycleId} style={styles.historyCard}>
                  <Text style={styles.historyProcessMeta}>
                    {item.responseCount} resposta{item.responseCount === 1 ? '' : 's'} · média{' '}
                    {(item.averageScore ?? 0).toFixed(1)}/10
                  </Text>
                  <TopicResults topics={item.topics} />
                </Card>
              ))
            : null}
        </View>
      ) : null}

      {!open ? (
        <Button
          mode="contained"
          icon="star-outline"
          onPress={() => setOpen(true)}
          contentStyle={styles.reviewOpenButton}
        >
          Avaliação
        </Button>
      ) : (
        <Card style={styles.effortCard}>
          <Text style={styles.effortTitle}>Avaliação</Text>

          <View style={styles.reviewTheme}>
            <View style={styles.reviewThemeHeader}>
              <MaterialCommunityIcons name="progress-clock" size={16} color={colors.indigo} />
              <Text style={styles.reviewThemeTitle}>Avaliação em andamento</Text>
            </View>
            {dashboard.openCycle ? (
              <>
                <Text style={styles.reviewMeta}>
                  {dashboard.openCycle.responseCount} de {dashboard.openCycle.expectedCount} colaborador
                  {dashboard.openCycle.expectedCount === 1 ? '' : 'es'} responderam. As respostas não
                  identificam quem enviou.
                </Text>
                <TopicResults topics={dashboard.openCycle.topics} />
              </>
            ) : (
              <Text style={styles.reviewMeta}>Nenhuma avaliação em andamento.</Text>
            )}
          </View>

          <View style={styles.reviewTheme}>
            <View style={styles.reviewThemeHeader}>
              <MaterialCommunityIcons name="calendar-month-outline" size={16} color={colors.indigo} />
              <Text style={styles.reviewThemeTitle}>Frequência</Text>
            </View>
            <View style={styles.freqWrap}>
              {MANAGEMENT_REVIEW_FREQUENCIES.map((frequency) => {
                const active = dashboard.settings.frequency === frequency;
                return (
                  <Pressable
                    key={frequency}
                    onPress={() => void run(() => updateManagementReviewFrequency(frequency))}
                    style={[styles.freqChip, active && styles.freqChipActive]}
                  >
                    <Text style={[styles.freqChipText, active && styles.freqChipTextActive]}>
                      {MANAGEMENT_REVIEW_FREQUENCY_LABELS[frequency]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Button
              mode="contained"
              onPress={() => void run(() => requestManagementReview())}
              loading={busy}
              disabled={busy || Boolean(dashboard.openCycle)}
            >
              Solicitar avaliação
            </Button>
            {dashboard.openCycle ? (
              <Text style={styles.effortHint}>
                Há um ciclo aberto. As novas solicitações esperam ele terminar.
              </Text>
            ) : null}
          </View>

          <View style={styles.reviewTheme}>
            <View style={styles.reviewThemeHeader}>
              <MaterialCommunityIcons name="format-list-bulleted" size={16} color={colors.indigo} />
              <Text style={styles.reviewThemeTitle}>Tópicos</Text>
            </View>
            <View style={styles.reviewTopicList}>
              {topics.map((topic, index) => (
                <View key={topic.id} style={styles.reviewTopicCard}>
                  {editingId === topic.id ? (
                    <View style={styles.reviewEditBox}>
                      <TextInput
                        value={editingPrompt}
                        onChangeText={setEditingPrompt}
                        mode="outlined"
                        dense
                      />
                      <View style={styles.effortActions}>
                        <Button
                          mode="outlined"
                          onPress={() => setEditingId(null)}
                          style={styles.effortActionButton}
                        >
                          Cancelar
                        </Button>
                        <Button
                          mode="contained"
                          onPress={() => void run(() => updateManagementReviewTopic(topic.id, editingPrompt))}
                          loading={busy}
                          style={styles.effortActionButton}
                        >
                          Confirmar
                        </Button>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewTopicIndex}>{index + 1}</Text>
                      <Text style={styles.reviewTopicPrompt}>{topic.prompt}</Text>
                      {topic.isDefault ? (
                        <Text style={styles.reviewTopicBadge}>Padrão</Text>
                      ) : (
                        <View style={styles.reviewTopicActions}>
                          <Pressable
                            onPress={() => {
                              setEditingId(topic.id);
                              setEditingPrompt(topic.prompt);
                            }}
                            style={styles.reviewIconBtn}
                            accessibilityLabel="Editar tópico"
                          >
                            <MaterialCommunityIcons name="pencil-outline" size={18} color={colors.indigo} />
                          </Pressable>
                          <Pressable
                            onPress={() => void run(() => removeManagementReviewTopic(topic.id))}
                            style={styles.reviewIconBtn}
                            accessibilityLabel="Excluir tópico"
                          >
                            <MaterialCommunityIcons name="delete-outline" size={18} color={colors.red} />
                          </Pressable>
                        </View>
                      )}
                    </View>
                  )}
                </View>
              ))}
            </View>

            {adding ? (
              <>
                <TextInput
                  label="Novo tópico"
                  value={prompt}
                  onChangeText={setPrompt}
                  mode="outlined"
                  dense
                />
                <View style={styles.effortActions}>
                  <Button
                    mode="outlined"
                    onPress={() => {
                      setAdding(false);
                      setPrompt('');
                    }}
                    style={styles.effortActionButton}
                  >
                    Cancelar
                  </Button>
                  <Button
                    mode="contained"
                    onPress={() => void run(() => addManagementReviewTopic(prompt))}
                    loading={busy}
                    disabled={busy || !prompt.trim()}
                    style={styles.effortActionButton}
                  >
                    Confirmar
                  </Button>
                </View>
              </>
            ) : (
              <Pressable
                onPress={() => setAdding(true)}
                style={styles.reviewAddButton}
                accessibilityLabel="Adicionar tópico"
              >
                <MaterialCommunityIcons name="plus" size={24} color={colors.white} />
              </Pressable>
            )}
          </View>

          {error ? <Text style={styles.effortError}>{error}</Text> : null}
          <Button mode="text" onPress={() => setOpen(false)}>
            Fechar
          </Button>
        </Card>
      )}
    </>
  );
}

function sortReviewTopics(topics: ManagementReviewTopic[]): ManagementReviewTopic[] {
  return [...topics].sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

function TopicResults({ topics }: { topics: ManagementReviewAnonymousTopicResult[] }) {
  return (
    <View style={styles.reviewTopicList}>
      {topics.map((topic, index) => (
        <View key={topic.topicId} style={styles.reviewTopicCard}>
          <View style={styles.reviewRow}>
            <Text style={styles.reviewTopicIndex}>{index + 1}</Text>
            <Text style={styles.reviewTopicPrompt}>{topic.prompt}</Text>
          </View>
          <Text style={styles.reviewAvg}>
            {topic.averageScore === null
              ? 'Sem notas ainda'
              : `Média ${topic.averageScore.toFixed(1)}/10 · ${topic.responseCount} nota${
                  topic.responseCount === 1 ? '' : 's'
                }`}
          </Text>
          {topic.justificationsHidden ? (
            <Text style={styles.effortHint}>
              As justificativas aparecem a partir de 2 respostas, para preservar o anonimato.
            </Text>
          ) : (
            (topic.justifications ?? []).map((text, justificationIndex) => (
              <Text key={`${topic.topicId}-${justificationIndex}`} style={styles.reviewJust}>
                “{text}”
              </Text>
            ))
          )}
        </View>
      ))}
    </View>
  );
}

function EffortUnitSettings({
  canEdit,
  currentLabel,
  onSaved,
}: {
  canEdit: boolean;
  currentLabel: string;
  onSaved: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(currentLabel);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) setLabel(currentLabel);
  }, [currentLabel, editing]);

  const handleOpen = () => {
    setLabel(currentLabel);
    setError(null);
    setEditing(true);
  };

  const handleCancel = () => {
    setLabel(currentLabel);
    setError(null);
    setEditing(false);
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.organizations.update({ effortUnitLabel: label });
      await onSaved();
      setEditing(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card style={styles.effortCard}>
      <Text style={styles.effortTitle}>Unidade de eficiência</Text>
      {canEdit ? (
        editing ? (
          <>
            <Text style={styles.effortHint}>
              Os números das etapas (estimativa, realizado e carga) usam este texto ao lado.
              Exemplos: h, min, cliques, atendimentos.
            </Text>
            <TextInput
              label="Unidade"
              value={label}
              onChangeText={setLabel}
              mode="outlined"
              dense
              maxLength={24}
              placeholder="h, min, cliques..."
            />
            {error ? <Text style={styles.effortError}>{error}</Text> : null}
            <View style={styles.effortActions}>
              <Button
                mode="outlined"
                onPress={handleCancel}
                disabled={saving}
                style={styles.effortActionButton}
              >
                Cancelar
              </Button>
              <Button
                mode="contained"
                onPress={handleSave}
                loading={saving}
                disabled={saving}
                style={styles.effortActionButton}
              >
                Confirmar
              </Button>
            </View>
          </>
        ) : (
          <>
            <Text style={styles.effortReadonly}>
              Valor atual: <Text style={styles.effortReadonlyValue}>{currentLabel}</Text>
            </Text>
            <Button mode="contained" onPress={handleOpen}>
              Alterar
            </Button>
          </>
        )
      ) : (
        <Text style={styles.effortReadonly}>
          Esta organização mede em <Text style={styles.effortReadonlyValue}>{currentLabel}</Text>.
          Só o gestor que criou a organização pode alterar.
        </Text>
      )}
    </Card>
  );
}
