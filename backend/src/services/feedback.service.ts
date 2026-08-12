import {
  ActivityFeedback,
  StepCauseAttribution,
  StepImpactCause,
  buildActivityFeedback,
  getStepAssigneeIds,
  stepsToFeedbackInput,
} from '@ascendra/shared';
import * as db from '../db';
import { badRequest, notFound } from '../errors';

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

  db.pushNotification({
    id: `notif-${Date.now()}`,
    type: 'validation',
    title: input.decision === 'confirmed' ? 'Impedimento confirmado' : 'Impedimento rejeitado',
    body:
      input.decision === 'confirmed'
        ? 'O gestor confirmou o problema na etapa anterior.'
        : 'O gestor rejeitou o impedimento reportado.',
    read: false,
    createdAt: new Date().toISOString(),
    metadata: { claimId: claim.id, processId: claim.processId },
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

  const negativeWithoutComment = input.attributions.some(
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
    steps: stepsToFeedbackInput(processData.steps),
    attributions: input.attributions,
    optionalNotes: input.optionalNotes,
    confirmedInheritedProblems: confirmedProblems,
  });

  return db.addActivityFeedback(feedback);
}

export function getFeedbackContextForProcess(processId: string) {
  const process = db.findProcessWithSteps(processId);
  if (!process) throw notFound('Processo não encontrado.');

  const inheritedProblems = db.listInheritedProblems(processId);
  const existingFeedback = db.listActivityFeedbacks(processId)[0];

  return {
    process,
    inheritedProblems,
    existingFeedback,
    steps: process.steps.map((step) => ({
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
