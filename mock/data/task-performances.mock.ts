import { TaskPerformance } from '@/types';
import { calculateTaskEfficiency } from '@/domain/workload-engine';
import { MOCK_INDIVIDUAL_RECORDS } from './individual-records.mock';
import { MOCK_ASSIGNMENTS } from './assignments.mock';

/** Desempenho calculado a partir dos registros individuais e atribuições concluídas. */
export const MOCK_TASK_PERFORMANCES: TaskPerformance[] = MOCK_INDIVIDUAL_RECORDS.map((record) => {
  const assignment = MOCK_ASSIGNMENTS.find(
    (a) => a.stepId === record.stepId && a.assigneeId === record.userId,
  );

  return {
    id: `perf-${record.id}`,
    assignmentId: assignment?.id ?? `assign-hist-${record.id}`,
    userId: record.userId,
    category: record.category,
    estimatedHours: record.estimatedHours,
    actualHours: record.actualHours,
    efficiency: calculateTaskEfficiency(record.estimatedHours, record.actualHours),
    completedAt: record.completedAt,
  };
});
