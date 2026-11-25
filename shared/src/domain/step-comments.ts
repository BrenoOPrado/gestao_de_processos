import { COMMENT_EDIT_WINDOW_MS, StepComment } from '../types';

export function canMutateStepComment(comment: StepComment, authorId: string, now = Date.now()): boolean {
  if (comment.authorId !== authorId) return false;
  if (comment.deletedAt) return false;
  return now - new Date(comment.createdAt).getTime() <= COMMENT_EDIT_WINDOW_MS;
}
