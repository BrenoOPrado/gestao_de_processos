/**
 * Camada de acesso a processos/equipe no app.
 *
 * Tudo o que envolve dados/persistência é delegado ao back-end via `api.ts`.
 * Cálculos puros de exibição (rótulos, agrupamentos, validação de prévia)
 * continuam disponíveis via `@ascendra/shared` e são aplicados nas telas sobre
 * os dados já carregados da API.
 */
import { api } from '@/services/api';
import { getStepAssigneeIds, getProcessAssigneeSummary } from '@ascendra/shared';
import { ProcessFormValues } from '@/domain/process-form';

// ── Leitura ──────────────────────────────────────────────────────────────────

export const getProcessWithSteps = (id: string) => api.processes.get(id);
export const getProcessById = (id: string) => api.processes.get(id);
export const listProcessesWithProgress = () => api.processes.list();
export const listTeam = () => api.team.list();
export const getTeamEfficiency = (userId: string) => api.team.efficiency(userId);

export const listMonthlyEfficiency = () => api.analytics.monthlyEfficiency();

export const listActiveStepsForUser = (userId: string) => api.team.activeSteps(userId);
export const getUserWorkloadByProcess = (userId: string) => api.team.workload(userId);
export const getUserWorkloadDetail = (userId: string) => api.team.workloadDetail(userId);
export const listAvailableTeamMembers = (excludeUserId?: string, threshold = 75) =>
  api.team.available(excludeUserId, threshold);

export const listReactiveTemplatesForUser = (userId: string) =>
  api.team.reactiveTemplates(userId);
export const listRelatedProcessesForUser = (userId: string) =>
  api.team.relatedProcesses(userId);
export const getProcessDetailForUser = (processId: string, userId: string) =>
  api.team.processDetail(userId, processId);

export const getPreviousStepsForReport = (stepId: string) => api.processes.previousSteps(stepId);

/** Rótulo de responsáveis do processo (cálculo puro sobre etapas já carregadas). */
export function buildProcessAssigneeLabel(
  steps: { id: string; assigneeIds?: string[]; assigneeId?: string }[],
  teamById: Record<string, string>,
): string {
  const assigneesByStep = Object.fromEntries(
    steps.map((step) => [step.id, getStepAssigneeIds(step as never)]),
  );
  return getProcessAssigneeSummary(steps as never, assigneesByStep, teamById);
}

// ── Mutações (delegadas ao back-end) ─────────────────────────────────────────

export const completeStep = (input: {
  stepId: string;
  userId: string;
  actualHours: number;
  expectedUpdatedAt?: string;
  inheritedProblem?: { attributedStepId: string; description: string };
}) =>
  api.processes.completeStep(input.stepId, {
    userId: input.userId,
    actualHours: input.actualHours,
    expectedUpdatedAt: input.expectedUpdatedAt,
    inheritedProblem: input.inheritedProblem,
  });

export const completeStepOnBehalf = (input: {
  stepId: string;
  onBehalfUserId: string;
  actualHours: number;
  expectedUpdatedAt?: string;
}) => api.processes.completeStepOnBehalf(input.stepId, input);

export const listStepComments = (processId: string, stepId: string) =>
  api.processes.listStepComments(processId, stepId);
export const createStepComment = (processId: string, stepId: string, content: string) =>
  api.processes.createStepComment(processId, stepId, content);
export const updateStepComment = (commentId: string, content: string) =>
  api.processes.updateStepComment(commentId, content);
export const deleteStepComment = (commentId: string) => api.processes.deleteStepComment(commentId);

export const listProxyConsentsForUser = (userId: string) => api.team.proxyConsents(userId);
export const respondProxyConsent = (consentId: string, decision: 'agreed' | 'disagreed') =>
  api.team.respondProxyConsent(consentId, decision);

export const activateReactiveProcess = (input: {
  templateId: string;
  title: string;
  instanceDescription: string;
  deadline?: string;
  assigneeIds?: string[];
  userId: string;
}) => api.processes.activateReactive(input);

export const saveProcessForm = (
  form: ProcessFormValues,
  context: { organizationId: string; managerId: string; processId?: string; expectedUpdatedAt?: string },
) =>
  context.processId
    ? api.processes.update(
        context.processId,
        form,
        context.organizationId,
        context.managerId,
        context.expectedUpdatedAt,
      )
    : api.processes.create(form, context.organizationId, context.managerId);

export const applyDistribution = (
  processId: string,
  assignees: Record<string, string[]>,
  expectedUpdatedAt?: string,
) => api.processes.applyDistribution(processId, assignees, expectedUpdatedAt);

export const deleteProcess = (
  processId: string,
  managerId: string,
  mode?: 'evaluate' | 'disregard',
) => api.processes.delete(processId, managerId, mode);

export const restoreProcess = (processId: string, managerId: string) =>
  api.processes.restore(processId, managerId);

export const listDeletionConsentsForUser = (userId: string) =>
  api.team.deletionConsents(userId);

export const respondDeletionConsent = (
  consentId: string,
  userId: string,
  decision: 'request_evaluation' | 'agree_disregard',
  processId?: string,
) => api.team.respondDeletionConsent(consentId, userId, decision, processId);

export const listOverloadConsentsForUser = (userId: string) =>
  api.team.overloadConsents(userId);

export const respondOverloadConsent = (
  consentId: string,
  decision: 'accepted' | 'declined',
  message: string,
) => api.team.respondOverloadConsent(consentId, decision, message);

// ── Construção de formulário a partir de processo existente ───────────────────

export async function buildProcessFormFromExisting(
  processId: string,
): Promise<ProcessFormValues | null> {
  const data = await api.processes.get(processId).catch(() => null);
  if (!data) return null;

  const steps = data.steps.map((step) => ({
    key: step.id,
    id: step.id,
    title: step.title,
    description: step.description ?? '',
    estimatedHours: step.hasTimeEstimate === false ? '' : String(step.estimatedHours),
    hasTimeEstimate: step.hasTimeEstimate !== false,
    assigneeIds: getStepAssigneeIds(step),
    status: step.status,
  }));

  const firstIds = [...(steps[0]?.assigneeIds ?? [])].sort().join(',');
  const sharedAssignees = steps.every(
    (step) => [...step.assigneeIds].sort().join(',') === firstIds,
  )
    ? [...(steps[0]?.assigneeIds ?? [])]
    : [];

  return {
    title: data.title,
    description: data.description ?? '',
    category: data.category,
    scheduleMode: data.scheduleMode,
    recurrence: data.recurrence ?? '',
    deadline: data.deadline ?? '',
    hasRelativeDeadline: Boolean(data.deadlineRelativeValue),
    deadlineRelativeValue: data.deadlineRelativeValue ? String(data.deadlineRelativeValue) : '',
    deadlineRelativeUnit: data.deadlineRelativeUnit ?? 'days',
    status: data.status,
    steps,
    processAssigneeIds: sharedAssignees,
    activatorIds: data.activatorIds ?? [],
  };
}
