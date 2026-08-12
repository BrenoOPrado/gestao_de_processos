/**
 * Camada de feedback/impedimentos no app — delega tudo ao back-end via `api.ts`.
 */
import { StepCauseAttribution, StepImpactCause } from '@/types';
import { api } from '@/services/api';

export const listPendingInheritedProblems = () => api.feedback.pendingInherited();

export const listInheritedProblemsForProcess = (processId: string) =>
  api.feedback.inheritedForProcess(processId);

export const listActivityFeedbacks = (processId: string) => api.feedback.feedbacks(processId);

export const listProcessesPendingFeedback = (managerId: string) =>
  api.feedback.pendingFeedback(managerId);

export const getFeedbackContextForProcess = (processId: string) =>
  api.feedback.context(processId);

export const listUserFeedbackAudit = (userId: string) => api.feedback.audit(userId);

export const resolveInheritedProblem = (input: {
  claimId: string;
  managerId: string;
  decision: 'confirmed' | 'rejected';
  managerNote?: string;
}) =>
  api.feedback.resolveInherited(input.claimId, {
    managerId: input.managerId,
    decision: input.decision,
    managerNote: input.managerNote,
  });

export const submitActivityFeedback = (input: {
  processId: string;
  managerId: string;
  overallScore: number;
  attributions: StepCauseAttribution[];
  optionalNotes?: string;
}) =>
  api.feedback.submit(input.processId, {
    managerId: input.managerId,
    overallScore: input.overallScore,
    attributions: input.attributions,
    optionalNotes: input.optionalNotes,
  });

/** Helper puro para montar atribuições padrão (usado por telas de avaliação). */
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
