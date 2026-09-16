import { describe, expect, it } from 'vitest';
import {
  hasAssigneeCompletedStep,
  isStepFullyCompletedByAssignees,
  remainingAssigneesForStep,
  upsertStepCompletion,
  averageActualHours,
  Step,
} from '../index';

function step(overrides: Partial<Step> = {}): Step {
  return {
    id: 's1',
    processId: 'p1',
    title: 'Etapa compartilhada',
    estimatedHours: 4,
    weight: 1,
    status: 'assigned',
    assigneeIds: ['user-a', 'user-b'],
    dependsOn: [],
    createdAt: '2026-09-16T10:00:00Z',
    updatedAt: '2026-09-16T10:00:00Z',
    ...overrides,
  };
}

describe('shared step completion', () => {
  it('keeps the step open until every assignee has completed', () => {
    const first = upsertStepCompletion(step(), {
      userId: 'user-a',
      actualHours: 2,
      completedAt: '2026-09-16T11:00:00Z',
      completedBy: 'user-a',
    });
    const partial = step({ completions: first });
    expect(hasAssigneeCompletedStep(partial, 'user-a')).toBe(true);
    expect(remainingAssigneesForStep(partial)).toEqual(['user-b']);
    expect(isStepFullyCompletedByAssignees(partial)).toBe(false);

    const both = upsertStepCompletion(partial, {
      userId: 'user-b',
      actualHours: 3,
      completedAt: '2026-09-16T12:00:00Z',
      completedBy: 'user-manager',
      onBehalf: true,
    });
    expect(isStepFullyCompletedByAssignees(step({ completions: both }))).toBe(true);
    expect(averageActualHours(both)).toBe(2.5);
  });
});
