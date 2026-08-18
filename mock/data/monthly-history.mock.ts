import { MonthlyHistory, EfficiencyProfile, TaskCategory } from '@/types';
import { isProfileAvailable, tasksRemainingForProfile } from '@/domain/workload-engine';
import { computeNormalizedEfficiency, computeWeightedEfficiency } from '@/domain/feedback-engine';
import { IndividualProcessRecord } from '../types';
import { MOCK_INDIVIDUAL_RECORDS } from './individual-records.mock';

const HISTORY_USER_IDS = [
  'user-nayra',
  'user-anabelle',
  'user-felipe',
  'user-rosolen',
  'user-bruno',
];

/** Três meses de operação simulada, alinhados aos processos finalizados. */
export const HISTORY_MONTHS = ['2026-04', '2026-05', '2026-06'] as const;

function monthEndIso(month: string): string {
  const [year, monthPart] = month.split('-');
  const lastDay = new Date(Number(year), Number(monthPart), 0).getDate();
  return `${month}-${String(lastDay).padStart(2, '0')}T23:59:59Z`;
}

function recordsUpToMonth(records: IndividualProcessRecord[], month: string): IndividualProcessRecord[] {
  const cutoff = monthEndIso(month);
  return records.filter((record) => record.completedAt <= cutoff);
}

export function efficiencyFromRecords(
  userId: string,
  records: IndividualProcessRecord[],
): Record<TaskCategory, number> {
  const userRecords = records.filter((record) => record.userId === userId);

  const categoryAvgWeight = (category: TaskCategory) => {
    const weights = records
      .filter((record) => record.category === category)
      .map((record) => record.estimatedHours);
    if (weights.length === 0) return 1;
    return weights.reduce((sum, weight) => sum + weight, 0) / weights.length;
  };

  const buildForCategory = (category: TaskCategory): number => {
    const categoryRecords = userRecords.filter((record) => record.category === category);
    if (categoryRecords.length === 0) return 0;

    const raw = computeWeightedEfficiency(
      categoryRecords.map((record) => ({
        score: record.evaluationScore,
        weightHours: record.estimatedHours,
      })),
    );
    const userAvgWeight =
      categoryRecords.reduce((sum, record) => sum + record.estimatedHours, 0) / categoryRecords.length;

    return computeNormalizedEfficiency(raw, userAvgWeight, categoryAvgWeight(category));
  };

  return {
    active: buildForCategory('active'),
    reactive: buildForCategory('reactive'),
    preventive: buildForCategory('preventive'),
  };
}

function buildProfile(
  userId: string,
  month: string,
  records: IndividualProcessRecord[],
): EfficiencyProfile {
  const scoped = recordsUpToMonth(records, month);
  const userRecords = scoped.filter((record) => record.userId === userId);
  const byCategory = efficiencyFromRecords(userId, scoped);

  return {
    userId,
    activeEfficiency: byCategory.active,
    reactiveEfficiency: byCategory.reactive,
    preventiveEfficiency: byCategory.preventive,
    totalCompletedTasks: userRecords.length,
    isAvailable: isProfileAvailable(userRecords.length),
    tasksRemaining: tasksRemainingForProfile(userRecords.length),
    periodStart: HISTORY_MONTHS[0],
    periodEnd: month,
    updatedAt: monthEndIso(month),
  };
}

export function buildMonthlyHistoryFromRecords(
  records: IndividualProcessRecord[],
  userIds: string[] = HISTORY_USER_IDS,
): MonthlyHistory[] {
  return userIds.flatMap((userId) =>
    HISTORY_MONTHS.map((month) => {
      const scoped = recordsUpToMonth(records, month).filter((record) => record.userId === userId);
      return {
        id: `history-${userId}-${month}`,
        userId,
        month,
        completedSteps: scoped.map((record) => record.stepId),
        efficiencyProfile: buildProfile(userId, month, records),
        assignmentsCount: scoped.length,
        createdAt: monthEndIso(month),
      };
    }),
  );
}

export const MOCK_MONTHLY_HISTORY: MonthlyHistory[] = buildMonthlyHistoryFromRecords(MOCK_INDIVIDUAL_RECORDS);

export function getEfficiencyByCategory(userId: string): Record<TaskCategory, number> {
  return efficiencyFromRecords(userId, MOCK_INDIVIDUAL_RECORDS);
}
