import { MonthlyHistory, EfficiencyProfile, TaskCategory } from '@/types';
import { aggregateEfficiencyByCategory, isProfileAvailable, tasksRemainingForProfile } from '@/domain/workload-engine';
import { MOCK_TASK_PERFORMANCES } from './task-performances.mock';

function buildProfile(userId: string, month: string): EfficiencyProfile {
  const performances = MOCK_TASK_PERFORMANCES.filter((p) => p.userId === userId);
  const byCategory = aggregateEfficiencyByCategory(performances);
  const total = performances.length;

  return {
    userId,
    activeEfficiency: byCategory.active,
    reactiveEfficiency: byCategory.reactive,
    preventiveEfficiency: byCategory.preventive,
    totalCompletedTasks: total,
    isAvailable: isProfileAvailable(total),
    tasksRemaining: tasksRemainingForProfile(total),
    periodStart: '2026-01',
    periodEnd: month,
    updatedAt: `${month}-30T00:00:00Z`,
  };
}

export const MOCK_MONTHLY_HISTORY: MonthlyHistory[] = [
  'user-nayra',
  'user-anabelle',
  'user-felipe',
  'user-rosolen',
  'user-bruno',
].map((userId) => ({
  id: `history-${userId}-2026-06`,
  userId,
  month: '2026-06',
  completedSteps: MOCK_TASK_PERFORMANCES.filter((p) => p.userId === userId).map((p) => p.id),
  efficiencyProfile: buildProfile(userId, '2026-06'),
  assignmentsCount: MOCK_TASK_PERFORMANCES.filter((p) => p.userId === userId).length,
  createdAt: '2026-06-30T23:59:00Z',
}));

export function getEfficiencyByCategory(userId: string): Record<TaskCategory, number> {
  const performances = MOCK_TASK_PERFORMANCES.filter((p) => p.userId === userId);
  return aggregateEfficiencyByCategory(performances);
}
