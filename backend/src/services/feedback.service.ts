import {
  ActivityFeedback,
  StepCauseAttribution,
  StepImpactCause,
  buildActivityFeedback,
  getStepAssigneeIds,
  stepsToFeedbackInput,
  stepsEligibleForDeletionEvaluation,
} from '@ascendra/shared';
import * as db from '../db';
import { badRequest, notFound } from '../errors';
import { notifyRecipients } from './notifications.service';

export function listPendingInheritedProblems() {
  return db.listPendingInheritedProblems();
}

export function listInheritedProblemsForProcess(processId: string) {
  return db.listInheritedProblems(processId);
}

export function listActivityFeedbacks(processId?: string) {
  return db.listActivityFeedbacks(processId);
}

export function listProcessesPendingFeedback(managerId: string) {
  return db.listProcessesAwaitingFeedback(managerId);
}

export function resolveInheritedProblem(input: {
  claimId: string;
  managerId: string;
  decision: 'confirmed' | 'rejected';
  managerNote?: string;
}) {
  const claim = db.resolveInheritedProblemRecord(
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

  return claim;
}

export function submitActivityFeedback(input: {
  processId: string;
  managerId: string;
  overallScore: number;
  attributions: StepCauseAttribution[];
  optionalNotes?: string;
}) {
  const processData = db.findProcessWithSteps(input.processId);
  if (!processData) throw notFound('Processo não encontrado.');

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
    steps: stepsToFeedbackInput(evaluableSteps),
    attributions,
    optionalNotes: input.optionalNotes,
    confirmedInheritedProblems: confirmedProblems,
  });

  const saved = db.addActivityFeedback(feedback);
  const evaluatedIds = [
    ...new Set(feedback.derivedStepScores.flatMap((derived) => derived.assigneeIds)),
  ];
  notifyRecipients(evaluatedIds, {
    type: 'feedback',
    title: 'Avaliação registrada',
    body: `Sua atuação em "${processData.title}" foi avaliada. Nota geral: ${input.overallScore}.`,
    metadata: { processId: processData.id, feedbackId: saved.id },
    actorId: input.managerId,
  });

  return saved;
}

export function getFeedbackContextForProcess(processId: string) {
  const process = db.findProcessWithSteps(processId);
  if (!process) throw notFound('Processo não encontrado.');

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
    existingFeedback,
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
  return db.listFeedbackAuditRecords(userId);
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
