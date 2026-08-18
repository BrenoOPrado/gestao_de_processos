import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { BarChart, LineChart } from 'react-native-chart-kit';
import { Card } from '@/components/ui/Card';
import { CategoryTag } from '@/components/ui/CategoryTag';
import { colors, categoryColors } from '@/config/theme';
import { managerAnalyticsStyles as styles } from '@/config/styles';
import { listMonthlyEfficiency, listProcessesWithProgress } from '@/services/processes.service';
import { useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';

type CategoryKey = 'general' | 'active' | 'reactive' | 'preventive';

const CATEGORY_OPTIONS: { key: CategoryKey; label: string; color: string }[] = [
  { key: 'general', label: 'Geral', color: colors.indigo },
  { key: 'active', label: 'Ativa', color: categoryColors.active },
  { key: 'reactive', label: 'Reativa', color: categoryColors.reactive },
  { key: 'preventive', label: 'Preventiva', color: categoryColors.preventive },
];

const MONTH_NAMES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function monthShort(month: string): string {
  const [, m] = month.split('-');
  const index = Number(m) - 1;
  return MONTH_NAMES[index] ?? month;
}

function monthChipLabel(month: string): string {
  const [year, m] = month.split('-');
  return `${monthShort(month)}/${year.slice(2)}`;
}

function personLabel(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return name;
  return `${parts[0]} ${parts[parts.length - 1]}`;
}

function personNameParts(name: string): { first: string; last: string } {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return { first: name, last: '' };
  return { first: parts[0] ?? name, last: parts[parts.length - 1] ?? '' };
}

const Y_AXIS_GUTTER = 56;
const BAR_SLOT_WIDTH = 104;
const LINE_SLOT_WIDTH = 96;
const TEAM_CHART_HEIGHT = 220;
const LINE_CHART_HEIGHT = 220;

function chartCanvasWidth(slotCount: number, slotWidth: number): number {
  return Y_AXIS_GUTTER + Math.max(slotCount, 1) * slotWidth;
}

function formatProcessDate(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const year = date.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

function hexToRgba(hex: string, opacity: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

export default function AnalyticsScreen() {
  const version = useProcessesStore((state) => state.version);
  const { data: monthly = [] } = useAsyncData(() => listMonthlyEfficiency(), [version]);
  const { data: allProcesses = [] } = useAsyncData(() => listProcessesWithProgress(), [version]);

  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [category, setCategory] = useState<CategoryKey>('general');

  const months = useMemo(
    () => Array.from(new Set(monthly.map((entry) => entry.month))).sort(),
    [monthly],
  );
  const collaborators = useMemo(
    () =>
      Array.from(new Map(monthly.map((entry) => [entry.userId, entry.userName])).entries()).map(
        ([id, name]) => ({ id, name }),
      ),
    [monthly],
  );

  const completed = useMemo(
    () =>
      allProcesses
        .filter((process) => process.status === 'completed' && !process.isReactiveTemplate)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [allProcesses],
  );

  const effectiveMonth = selectedMonth ?? months[months.length - 1];
  const effectiveUserId = selectedUserId ?? collaborators[0]?.id;
  const activeCategory = CATEGORY_OPTIONS.find((option) => option.key === category)!;

  const teamEntries = useMemo(
    () =>
      monthly
        .filter((entry) => entry.month === effectiveMonth)
        .sort((a, b) => b.general - a.general),
    [monthly, effectiveMonth],
  );

  const userEntries = useMemo(
    () =>
      monthly
        .filter((entry) => entry.userId === effectiveUserId)
        .sort((a, b) => a.month.localeCompare(b.month)),
    [monthly, effectiveUserId],
  );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.title}>Análises</Text>
        <Text style={styles.subtitle}>Histórico e evolução de eficiência da equipe</Text>
      </View>

      {/* ─── Eficiência da equipe (por mês) ─────────────────────────────── */}
      <Card style={styles.card}>
        <Text style={styles.sectionTitle}>Eficiência da equipe</Text>
        <Text style={styles.sectionHint}>Nota geral por colaborador no mês selecionado</Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow}>
          {months.map((month) => {
            const selected = month === effectiveMonth;
            return (
              <Pressable
                key={month}
                onPress={() => setSelectedMonth(month)}
                style={[styles.chip, selected && styles.chipActive]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                  {monthChipLabel(month)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {teamEntries.length > 0 ? (
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator
            style={styles.chartScroll}
            contentContainerStyle={styles.chartScrollContent}
          >
            <View
              style={[
                styles.chartCanvas,
                { width: chartCanvasWidth(teamEntries.length, BAR_SLOT_WIDTH) },
              ]}
            >
              <BarChart
                data={{
                  labels: teamEntries.map((entry) => personLabel(entry.userName)),
                  datasets: [{ data: teamEntries.map((entry) => entry.general) }],
                }}
                width={chartCanvasWidth(teamEntries.length, BAR_SLOT_WIDTH)}
                height={TEAM_CHART_HEIGHT}
                fromZero
                showValuesOnTopOfBars
                withVerticalLabels={false}
                yAxisLabel=""
                yAxisSuffix="%"
                chartConfig={{
                  ...buildChartConfig(colors.indigo),
                  barPercentage: BAR_SLOT_WIDTH / 2 / 32,
                }}
                style={styles.chart}
              />
              <View pointerEvents="none" style={[styles.barLabelsOverlay, { left: Y_AXIS_GUTTER }]}>
                {teamEntries.map((entry) => {
                  const { first, last } = personNameParts(entry.userName);
                  return (
                    <View key={entry.userId} style={[styles.barLabelCell, { width: BAR_SLOT_WIDTH }]}>
                      <Text style={styles.barLabelText} numberOfLines={1}>
                        {first}
                      </Text>
                      {last ? (
                        <Text style={styles.barLabelText} numberOfLines={1}>
                          {last}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </View>
          </ScrollView>
        ) : (
          <Text style={styles.emptyText}>Sem dados para este mês.</Text>
        )}
      </Card>

      {/* ─── Evolução do colaborador ────────────────────────────────────── */}
      <Card style={styles.card}>
        <Text style={styles.sectionTitle}>Evolução do colaborador</Text>
        <Text style={styles.sectionHint}>Eficiência mês a mês para acompanhar o progresso</Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow}>
          {collaborators.map((collaborator) => {
            const selected = collaborator.id === effectiveUserId;
            return (
              <Pressable
                key={collaborator.id}
                onPress={() => setSelectedUserId(collaborator.id)}
                style={[styles.chip, selected && styles.chipActive]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                  {personLabel(collaborator.name)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.categoryRow}>
          {CATEGORY_OPTIONS.map((option) => {
            const selected = option.key === category;
            return (
              <Pressable
                key={option.key}
                onPress={() => setCategory(option.key)}
                style={[
                  styles.categoryChip,
                  selected && { backgroundColor: option.color, borderColor: option.color },
                ]}
              >
                <Text
                  style={[styles.categoryChipText, selected && styles.categoryChipTextActive]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {userEntries.length > 0 ? (
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator
            style={styles.chartScroll}
            contentContainerStyle={styles.chartScrollContent}
          >
            <LineChart
              data={{
                labels: userEntries.map((entry) => monthShort(entry.month)),
                datasets: [
                  {
                    data: userEntries.map((entry) => Number(entry[category])),
                    color: (opacity = 1) => hexToRgba(activeCategory.color, opacity),
                    strokeWidth: 2,
                  },
                ],
              }}
              width={chartCanvasWidth(userEntries.length, LINE_SLOT_WIDTH)}
              height={LINE_CHART_HEIGHT}
              fromZero
              bezier
              yAxisLabel=""
              yAxisSuffix="%"
              chartConfig={buildChartConfig(activeCategory.color)}
              style={styles.chart}
            />
          </ScrollView>
        ) : (
          <Text style={styles.emptyText}>Sem dados para este colaborador.</Text>
        )}
      </Card>

      {/* ─── Processos finalizados (histórico) ──────────────────────────── */}
      <View style={styles.group}>
        <Text style={styles.sectionTitle}>Processos finalizados</Text>
        <Text style={styles.sectionHint}>{completed.length} processo(s) no histórico</Text>
        {completed.length === 0 ? (
          <Card>
            <Text style={styles.emptyText}>Nenhum processo finalizado ainda.</Text>
          </Card>
        ) : (
          completed.map((process) => (
            <Card key={process.id} style={styles.historyCard}>
              <View style={styles.historyHeader}>
                <Text style={styles.historyTitle}>{process.title}</Text>
                <CategoryTag category={process.category} />
              </View>
              <View style={styles.historyMeta}>
                <Text style={styles.historyMetaText}>
                  {process.steps.length} etapas
                  {formatProcessDate(process.updatedAt) ? ` · ${formatProcessDate(process.updatedAt)}` : ''}
                </Text>
                <Text style={styles.historyBadge}>Finalizado</Text>
              </View>
            </Card>
          ))
        )}
      </View>
    </ScrollView>
  );
}

function buildChartConfig(accent: string) {
  return {
    backgroundGradientFrom: colors.white,
    backgroundGradientTo: colors.white,
    decimalPlaces: 0,
    color: (opacity = 1) => hexToRgba(accent, opacity),
    labelColor: (opacity = 1) => hexToRgba(colors.darkGray, opacity),
    propsForBackgroundLines: { stroke: `${colors.midGray}80` },
    propsForLabels: { fontSize: 10 },
    barPercentage: 0.6,
    fillShadowGradient: accent,
    fillShadowGradientOpacity: 0.6,
    paddingRight: Y_AXIS_GUTTER,
  };
}
