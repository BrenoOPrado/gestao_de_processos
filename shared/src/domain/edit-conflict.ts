import { EDIT_CONFLICT_MESSAGE } from '../types';

export function hasEditConflict(expectedUpdatedAt: string | undefined, actualUpdatedAt: string | undefined): boolean {
  if (!expectedUpdatedAt || !actualUpdatedAt) return false;
  return expectedUpdatedAt !== actualUpdatedAt;
}

export function editConflictMessage(): string {
  return EDIT_CONFLICT_MESSAGE;
}
