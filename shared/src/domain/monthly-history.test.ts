import { describe, expect, it } from 'vitest';
import { currentYearMonth, upsertCurrentMonthHistory, MonthlyHistory } from '../index';

function entry(month: string, id: string): MonthlyHistory {
  return {
    id,
    userId: 'user-a',
    month,
    completedSteps: [],
    efficiencyProfile: {
      userId: 'user-a',
      activeEfficiency: 1,
      reactiveEfficiency: 0,
      preventiveEfficiency: 0,
      totalCompletedTasks: 1,
      isAvailable: false,
      tasksRemaining: 9,
      periodStart: month,
      periodEnd: month,
      updatedAt: `${month}-01T00:00:00Z`,
    },
    assignmentsCount: 1,
    createdAt: `${month}-01T00:00:00Z`,
  };
}

describe('monthly history', () => {
  it('formats the current calendar month', () => {
    expect(currentYearMonth(new Date(2026, 8, 16))).toBe('2026-09');
  });

  it('keeps closed months and replaces only the current month', () => {
    const existing = [entry('2026-07', 'old-july'), entry('2026-09', 'stale-sept')];
    const next = upsertCurrentMonthHistory(existing, [entry('2026-09', 'fresh-sept')], '2026-09');
    expect(next.map((item) => item.id).sort()).toEqual(['fresh-sept', 'old-july']);
  });
});
