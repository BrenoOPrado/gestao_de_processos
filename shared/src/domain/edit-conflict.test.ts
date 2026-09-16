import { describe, expect, it } from 'vitest';
import { EDIT_CONFLICT_MESSAGE, hasEditConflict, editConflictMessage } from '../index';

describe('hasEditConflict', () => {
  it('detects when the stored timestamp differs from the expected one', () => {
    expect(hasEditConflict('2026-09-16T10:00:00Z', '2026-09-16T10:01:00Z')).toBe(true);
  });

  it('allows confirm when timestamps match', () => {
    expect(hasEditConflict('2026-09-16T10:00:00Z', '2026-09-16T10:00:00Z')).toBe(false);
  });

  it('does not block when the client has no expected timestamp', () => {
    expect(hasEditConflict(undefined, '2026-09-16T10:00:00Z')).toBe(false);
  });

  it('exposes the user-facing conflict message', () => {
    expect(editConflictMessage()).toBe(EDIT_CONFLICT_MESSAGE);
  });
});
