import { randomUUID } from 'crypto';
import { StepComment, canMutateStepComment, getStepAssigneeIds } from '@ascendra/shared';
import * as db from '../db';
import { badRequest, forbidden, notFound } from '../errors';
import { assigneesOfSteps, notifyRecipients, userDisplayName } from './notifications.service';

function processParticipants(processId: string): string[] {
  const process = db.findProcessById(processId);
  const steps = db.listSteps(processId);
  return [...new Set([process?.managerId, process?.createdBy, ...assigneesOfSteps(steps)].filter(Boolean) as string[])];
}

function assertProcessAccess(processId: string, userId: string) {
  const actor = db.findUserById(userId);
  const process = db.findProcessById(processId);
  if (!actor || !process || process.organizationId !== actor.organizationId) {
    throw notFound('Processo não encontrado.');
  }
  const involved =
    actor.role === 'manager' ||
    process.managerId === userId ||
    process.createdBy === userId ||
    db.listSteps(processId).some((step) => getStepAssigneeIds(step).includes(userId));
  if (!involved) throw forbidden('Você não participa deste processo.');
  return { actor, process };
}

export function listStepComments(processId: string, stepId: string, userId: string) {
  assertProcessAccess(processId, userId);
  const step = db.listSteps(processId).find((item) => item.id === stepId);
  if (!step) throw notFound('Etapa não encontrada.');
  return db.listStepComments(processId, stepId);
}

export function createStepComment(input: {
  processId: string;
  stepId: string;
  userId: string;
  content: string;
}) {
  const { process } = assertProcessAccess(input.processId, input.userId);
  const step = db.listSteps(input.processId).find((item) => item.id === input.stepId);
  if (!step) throw notFound('Etapa não encontrada.');
  const content = input.content.trim();
  if (!content) throw badRequest('Escreva um comentário.');

  const comment: StepComment = {
    id: `comment-${randomUUID()}`,
    processId: input.processId,
    stepId: input.stepId,
    authorId: input.userId,
    content,
    createdAt: new Date().toISOString(),
  };
  db.addStepComment(comment);

  notifyRecipients(processParticipants(input.processId), {
    type: 'comment',
    title: 'Novo comentário',
    body: `${userDisplayName(input.userId)} comentou em "${step.title}" de "${process.title}".`,
    metadata: { processId: input.processId, stepId: input.stepId, commentId: comment.id },
    actorId: input.userId,
  });

  return db.listStepComments(input.processId, input.stepId);
}

export function updateStepComment(input: { commentId: string; userId: string; content: string }) {
  const existing = db.findStepComment(input.commentId);
  if (!existing) throw notFound('Comentário não encontrado.');
  assertProcessAccess(existing.processId, input.userId);
  if (!canMutateStepComment(existing, input.userId)) {
    throw forbidden('Este comentário não pode mais ser editado.');
  }
  const content = input.content.trim();
  if (!content) throw badRequest('Escreva um comentário.');
  db.replaceStepComment({
    ...existing,
    content,
    editedAt: new Date().toISOString(),
  });
  return db.listStepComments(existing.processId, existing.stepId);
}

export function deleteStepComment(input: { commentId: string; userId: string }) {
  const existing = db.findStepComment(input.commentId);
  if (!existing) throw notFound('Comentário não encontrado.');
  assertProcessAccess(existing.processId, input.userId);
  if (!canMutateStepComment(existing, input.userId)) {
    throw forbidden('Este comentário não pode mais ser apagado.');
  }
  db.replaceStepComment({
    ...existing,
    deletedAt: new Date().toISOString(),
  });
  return db.listStepComments(existing.processId, existing.stepId);
}
