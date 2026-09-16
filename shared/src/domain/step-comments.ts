import { COMMENT_EDIT_WINDOW_MS, StepComment } from '../types';

export function canMutateStepComment(comment: StepComment, authorId: string, now = Date.now()): boolean {
  if (comment.authorId !== authorId) return false;
  if (comment.deletedAt) return false;
  return now - new Date(comment.createdAt).getTime() <= COMMENT_EDIT_WINDOW_MS;
}

export function isStepCommentVisibleHistory(comment: StepComment): boolean {
  return Boolean(comment.deletedAt) || comment.content.length > 0;
}
