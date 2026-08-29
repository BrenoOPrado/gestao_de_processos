import {
  ActivityFeedback,
  StepCauseAttribution,
  StepImpactCause,
  buildActivityFeedback,
  canReceiveActivityEvaluation,
  getStepAssigneeIds,
  stepsToFeedbackInput,
  stepsEligibleForDeletionEvaluation,
} from '@ascendra/shared';
import * as db from '../db';
import { badRequest, notFound } from '../errors';
import { notifyRecipients } from './notifications.service';
import { publicRecord, sealFeedback, sealRecordComment, unsealFeedback } from '../security/feedback-crypto';
import { signRecord } from '../security/integrity';
import { listVerifiedRecordsForUser } from './integrity-query';
import { assertProcessInOrganization, evaluableUserIds } from '../security/tenant';

export function listPendingInheritedProblems(organizationId: string) {
  return db.listPendingInheritedProblems().filter((claim) => {
    const process = db.findProcessById(claim.processId);
    return process?.organizationId === organizationId;
  });
}

export function listInheritedProblemsForProcess(processId: string, organizationId: string) {
  assertProcessInOrganization(processId, organizationId);
  return db.listInheritedProblems(processId);
}

export function listActivityFeedbacks(processId: string | undefined, organizationId: string) {
  if (processId) assertProcessInOrganization(processId, organizationId);
  return db.listActivityFeedbacks(processId).map(unsealFeedback);
}

export function listProcessesPendingFeedback(organizationId: string) {
  return db.listProcessesAwaitingFeedback(organizationId);
}

export function resolveInheritedProblem(input: {
  claimId: string;
  managerId: string;
  organizationId: string;
  decision: 'confirmed' | 'rejected';
  managerNote?: string;
}) {
  const claim = db.listInheritedProblems().find((item) => item.id === input.claimId);
  if (!claim) throw notFound('Registro de impedimento não encontrado.');
  assertProcessInOrganization(claim.processId, input.organizationId);

  const resolved = db.resolveInheritedProblemRecord(
    input.claimId,
    input.decision,
    input.managerId,
    input.managerNote,
  );

  const process = db.findProcessById(claim.processId);
  const attributed = db
    .listSteps(claim.processId)
    .find((step) => step.id === claim.attributedStepId);
  notifyRecipients([claim.reporterId, ...(attributed ? getStepAssigneeIds(attributed) : [])], {
    type: 'validation',
    title: input.decision === 'confirmed' ? 'Impedimento confirmado' : 'Impedimento rejeitado',
    body:
      input.decision === 'confirmed'
        ? `O gestor confirmou o impedimento em "${process?.title ?? 'um processo'}".`
        : `O gestor rejeitou o impedimento reportado em "${process?.title ?? 'um processo'}".`,
    metadata: { claimId: claim.id, processId: claim.processId },
    actorId: input.managerId,
  });

  return resolved;
}

export function submitActivityFeedback(input: {
  processId: string;
  managerId: string;
  organizationId: string;
  overallScore: number;
  attributions: StepCauseAttribution[];
  optionalNotes?: string;
}) {
  const processData = db.findProcessWithSteps(input.processId);
  if (!processData || processData.organizationId !== input.organizationId) {
    throw notFound('Processo não encontrado.');
  }

  const evaluableSteps =
    processData.status === 'cancelled' &&
    (processData.deletionMode === 'evaluate' || processData.deletionMode === 'disregard')
      ? stepsEligibleForDeletionEvaluation(processData.steps)
      : processData.steps;

  const allowedIds = new Set(evaluableSteps.map((step) => step.id));
  const attributions = input.attributions.filter((item) => allowedIds.has(item.stepId));

  const negativeWithoutComment = attributions.some(
    (item) => item.impact === 'negative' && !item.comment?.trim(),
  );
  if (negativeWithoutComment) {
    throw badRequest('Comentário obrigatório para etapas com impacto negativo.');
  }

  const confirmedProblems = db
    .listInheritedProblems(input.processId)
    .filter((claim) => claim.status === 'confirmed')
    .map((claim) => claim.attributedStepId);

  const feedback: ActivityFeedback = buildActivityFeedback({
    processId: input.processId,
    managerId: input.managerId,
    category: processData.category,
    overallScore: input.overallScore,
    steps: stepsToFeedbackInput(evaluableSteps).map((step) => ({
      ...step,
      assigneeIds: evaluableUserIds(step.assigneeIds),
    })),
    attributions,
    optionalNotes: input.optionalNotes,
    confirmedInheritedProblems: confirmedProblems,
  });

  const saved = db.addActivityFeedback(feedback);
  sealFeedback(saved);
  db.listAllIndividualRecords()
    .filter((record) => record.feedbackId === saved.id)
    .forEach((record) => {
      sealRecordComment(record);
      signRecord(record);
    });

  const evaluatedIds = evaluableUserIds([
    ...new Set(feedback.derivedStepScores.flatMap((derived) => derived.assigneeIds)),
  ]);
  notifyRecipients(evaluatedIds, {
    type: 'feedback',
    title: 'Avaliação registrada',
    body: `Sua atuação em "${processData.title}" foi avaliada.`,
    metadata: { processId: processData.id, feedbackId: saved.id },
    actorId: input.managerId,
  });

  return unsealFeedback(saved);
}

export function getFeedbackContextForProcess(processId: string, organizationId: string) {
  const process = db.findProcessWithSteps(processId);
  if (!process || process.organizationId !== organizationId) throw notFound('Processo não encontrado.');

  const inheritedProblems = db.listInheritedProblems(processId);
  const existingFeedback = db.listActivityFeedbacks(processId)[0];

  const evaluableSteps =
    process.status === 'cancelled' &&
    (process.deletionMode === 'evaluate' || process.deletionMode === 'disregard')
      ? stepsEligibleForDeletionEvaluation(process.steps)
      : process.steps;

  return {
    process: { ...process, steps: evaluableSteps },
    inheritedProblems,
    existingFeedback: existingFeedback ? unsealFeedback(existingFeedback) : undefined,
    steps: evaluableSteps.map((step) => ({
      stepId: step.id,
      title: step.title,
      estimatedHours: step.estimatedHours,
      actualHours: step.actualHours,
      assigneeIds: getStepAssigneeIds(step),
      assigneeNames: getStepAssigneeIds(step)
        .map((id) => db.findUserById(id)?.name ?? id)
        .join(', '),
    })),
  };
}

export function listUserFeedbackAudit(userId: string) {
  const user = db.findUserById(userId);
  if (user && !canReceiveActivityEvaluation(user)) return [];
  return listVerifiedRecordsForUser(userId)
    .filter((record) => record.feedbackId)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
    .map(publicRecord);
}

export function buildDefaultAttributions(
  stepIds: string[],
  positive: string[] = [],
  negative: string[] = [],
  comments: Record<string, string> = {},
): StepCauseAttribution[] {
  return stepIds.map((stepId) => {
    let impact: StepImpactCause = 'neutral';
    if (positive.includes(stepId)) impact = 'positive';
    if (negative.includes(stepId)) impact = 'negative';
    return {
      stepId,
      impact,
      comment: impact === 'negative' ? comments[stepId] : undefined,
    };
  });
}
