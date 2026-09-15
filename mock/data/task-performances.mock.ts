import { TaskPerformance } from '@/types';
import { calculateTaskEfficiency } from '@/domain/workload-engine';
import { MOCK_INDIVIDUAL_RECORDS } from './individual-records.mock';

/** Desempenho calculado a partir dos registros individuais. */
export const MOCK_TASK_PERFORMANCES: TaskPerformance[] = MOCK_INDIVIDUAL_RECORDS.map((record) => ({
  id: `perf-${record.id}`,
  assignmentId: `assign-hist-${record.id}`,
  userId: record.userId,
  category: record.category,
  estimatedHours: record.estimatedHours,
  actualHours: record.actualHours,
  efficiency: calculateTaskEfficiency(record.estimatedHours, record.actualHours),
  completedAt: record.completedAt,
}));
