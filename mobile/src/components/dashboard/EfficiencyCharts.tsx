import React, { memo, useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, Platform } from 'react-native';
import { BarChart, LineChart } from 'react-native-chart-kit';
import { Card } from '@/components/ui/Card';
import { hexToRgba, washColor } from '@/config/theme';
import { monthShortLabel, useI18n } from '@/i18n';
import { listMonthlyEfficiency } from '@/services/processes.service';
import { useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';
import { useAppTheme } from '@/theme';

type CategoryKey = 'general' | 'active' | 'reactive' | 'preventive';

function monthChipLabel(t: (key: string) => string, month: string): string {
  const [year] = month.split('-');
  return `${monthShortLabel(t, month)}/${year.slice(2)}`;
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

function EfficiencyChartsComponent() {
  const { colors, categoryColors, styles: __appStyles, isDark, fontScale } = useAppTheme();
  const styles = __appStyles.managerDashboardStyles;
  const { t } = useI18n();
  const CATEGORY_OPTIONS = useMemo(
    () =>
      [
        { key: 'general' as const, label: t('domain.category.general'), color: colors.indigo },
        { key: 'active' as const, label: t('domain.category.active'), color: categoryColors.active },
        { key: 'reactive' as const, label: t('domain.category.reactive'), color: categoryColors.reactive },
        { key: 'preventive' as const, label: t('domain.category.preventive'), color: categoryColors.preventive },
      ],
    [t, colors.indigo, categoryColors.active, categoryColors.reactive, categoryColors.preventive],
  );
  const buildChartConfig = useMemo(
    () => (accent: string) => ({
      backgroundGradientFrom: colors.surface,
      backgroundGradientTo: colors.surface,
      decimalPlaces: 0,
      color: (opacity = 1) => hexToRgba(accent, opacity),
      labelColor: (opacity = 1) => hexToRgba(colors.darkGray, opacity),
      propsForBackgroundLines: { stroke: hexToRgba(colors.border, isDark ? 0.85 : 0.55) },
      propsForLabels: { fontSize: Math.round(10 * fontScale) },
      barPercentage: 0.6,
      fillShadowGradient: accent,
      fillShadowGradientOpacity: isDark ? 0.28 : 0.55,
      paddingRight: Y_AXIS_GUTTER,
    }),
    [colors.surface, colors.darkGray, colors.border, isDark, fontScale],
  );
  const version = useProcessesStore((state) => state.version);
  const { data: monthly = [] } = useAsyncData(() => listMonthlyEfficiency(), [version]);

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
    <View style={styles.chartsBlock}>
      <Card style={styles.chartCard}>
        <Text style={styles.chartTitle}>{t('charts.teamTitle')}</Text>
        <Text style={styles.chartHint}>{t('charts.teamHint')}</Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {months.map((month) => {
            const selected = month === effectiveMonth;
            return (
              <Pressable
                key={month}
                onPress={() => setSelectedMonth(month)}
                style={({ pressed }) => [
                  styles.chip,
                  selected && styles.chipActive,
                  pressed && !selected && { backgroundColor: colors.surfaceHover },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                  {monthChipLabel(t, month)}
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
            {Platform.OS === 'web' ? (
              <View style={styles.webBarRow}>
                {teamEntries.map((entry) => {
                  const { first, last } = personNameParts(entry.userName);
                  const height = Math.max(4, Math.min(100, entry.general));
                  return (
                    <View key={entry.userId} style={styles.webBarCol}>
                      <Text style={styles.webBarValue}>{Math.round(entry.general)}%</Text>
                      <View style={styles.webBarTrack}>
                        <View
                          style={[
                            styles.webBarFill,
                            { height: `${height}%`, backgroundColor: colors.indigo },
                          ]}
                        />
                      </View>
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
            ) : (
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
            )}
          </ScrollView>
        ) : (
          <Text style={styles.chartEmpty}>{t('charts.emptyMonth')}</Text>
        )}
      </Card>

      <Card style={styles.chartCard}>
        <Text style={styles.chartTitle}>{t('charts.userTitle')}</Text>
        <Text style={styles.chartHint}>{t('charts.userHint')}</Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {collaborators.map((collaborator) => {
            const selected = collaborator.id === effectiveUserId;
            return (
              <Pressable
                key={collaborator.id}
                onPress={() => setSelectedUserId(collaborator.id)}
                style={({ pressed }) => [
                  styles.chip,
                  selected && styles.chipActive,
                  pressed && !selected && { backgroundColor: colors.surfaceHover },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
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
                style={({ pressed }) => [
                  styles.categoryChip,
                  selected && {
                    backgroundColor: washColor(option.color, '18', isDark),
                    borderColor: option.color,
                  },
                  pressed && !selected && { backgroundColor: colors.surfaceHover },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Text style={[styles.categoryChipText, selected && { color: option.color }]}>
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
            {Platform.OS === 'web' ? (
              <View style={styles.webLineRow}>
                {userEntries.map((entry) => {
                  const value = Number(entry[category]);
                  const height = Math.max(4, Math.min(100, value));
                  return (
                    <View key={entry.month} style={styles.webLineCol}>
                      <Text style={[styles.webLineValue, { color: activeCategory.color }]}>
                        {Math.round(value)}%
                      </Text>
                      <View style={styles.webLineTrack}>
                        <View
                          style={[
                            styles.webLineFill,
                            { height: `${height}%`, backgroundColor: activeCategory.color },
                          ]}
                        />
                      </View>
                      <Text style={styles.barLabelText}>{monthShortLabel(t, entry.month)}</Text>
                    </View>
                  );
                })}
              </View>
            ) : (
              <LineChart
                data={{
                  labels: userEntries.map((entry) => monthShortLabel(t, entry.month)),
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
                withDots
              />
            )}
          </ScrollView>
        ) : (
          <Text style={styles.chartEmpty}>{t('charts.emptyUser')}</Text>
        )}
      </Card>
    </View>
  );
}

export const EfficiencyCharts = memo(EfficiencyChartsComponent);
