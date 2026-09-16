import { describe, expect, it } from 'vitest';
import { COMMENT_EDIT_WINDOW_MS, canMutateStepComment, StepComment } from '../index';

function comment(overrides: Partial<StepComment> = {}): StepComment {
  return {
    id: 'c1',
    processId: 'p1',
    stepId: 's1',
    authorId: 'user-a',
    content: 'olá',
    createdAt: new Date('2026-09-16T12:00:00Z').toISOString(),
    ...overrides,
  };
}

describe('canMutateStepComment', () => {
  it('allows the author to edit within the 3-hour window', () => {
    const created = Date.parse('2026-09-16T12:00:00Z');
    expect(canMutateStepComment(comment(), 'user-a', created + COMMENT_EDIT_WINDOW_MS - 1)).toBe(true);
  });

  it('blocks edits after the window', () => {
    const created = Date.parse('2026-09-16T12:00:00Z');
    expect(canMutateStepComment(comment(), 'user-a', created + COMMENT_EDIT_WINDOW_MS + 1)).toBe(false);
  });

  it('blocks other authors and deleted comments', () => {
    expect(canMutateStepComment(comment(), 'user-b')).toBe(false);
    expect(
      canMutateStepComment(comment({ deletedAt: '2026-09-16T12:10:00Z' }), 'user-a', Date.parse('2026-09-16T12:20:00Z')),
    ).toBe(false);
  });
});
