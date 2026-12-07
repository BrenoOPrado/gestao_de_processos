import { Process, Step, User, InheritedProblemClaim, MonthlyEfficiencyEntry, ProcessFormValues, ProcessDeletionMode, StepLabelInfo, analyzeProcessSteps, calculateCapacityPercentage, calculateWeightedStepHours, canStartOrCompleteStep, canUserActivateReactiveTemplate, canReceiveActivityEvaluation, cloneStepsForProcess, computeStepDisplayLabels, editConflictMessage, effortVariancePercent, effortVariesFromEstimate, formatEffortValue, getInitialActivationForCategory, getPreviousStepCandidates, getStepAssigneeIds, getStepHoursPerAssignee, hasStepTimeEstimate, hasEditConflict, hasAssigneeCompletedStep, isProcessInWorkload, isReactiveTemplate, isStepFullyCompletedByAssignees, isUserAssignedToStep, upsertStepCompletion, averageActualHours, parseEstimatedHours, processHasCompletedSteps, resolveDeletionMode, resolveProcessDeadline, uniqueAssigneesOfCompletedSteps, validateDistribution, validateOverloadConsentMessage, validateProcessForm, assignmentRequiresOverloadConsent, validateReactiveActivationInput, validateUniqueInstanceDescription, usesTimeEffortMetric, type OverloadAssignmentConsent, type OverloadAssignmentConsentView, type OverloadConsentDecision } from '@ascendra/shared';
import { randomUUID } from 'crypto';
import * as db from '../db';
import { badRequest, conflict, forbidden, notFound } from '../errors';
import { assigneesOfSteps, notifyRecipients, userDisplayName } from './notifications.service';
import { efficiencyFromVerifiedRecords } from './integrity-query';
import {
  assertAssigneesInOrganization,
  assertProcessInOrganization,
  evaluableUserIds,
  membersInOrganization,
} from '../security/tenant';

function organizationAppliesTimeUrgency(organizationId: string): boolean {
  return usesTimeEffortMetric(db.findOrganizationById(organizationId));
}

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

export function getProcessWithSteps(id: string, organizationId: string) {
  reconcileOverloadConsents();
  const data = db.findProcessWithSteps(id);
  if (!data || data.organizationId !== organizationId) throw notFound('Processo não encontrado.');
  return data;
}

export function listProcessesWithProgress(
  organizationId: string,
  actor?: { id: string; role: string },
) {
  db.expireDeletionConsents();
  reconcileOverloadConsents();
  const all = db.listProcessesWithSteps().filter((process) => process.organizationId === organizationId);
  if (!actor || actor.role === 'manager') return all;
  return all.filter((process) => (process.createdBy ?? process.managerId) === actor.id);
}

export function getTeam(organizationId: string): User[] {
  return membersInOrganization(organizationId);
}

export function getTeamEfficiency(userId: string) {
  return efficiencyFromVerifiedRecords(userId);
}

/**
 * Eficiência mensal por colaborador (achatada) para os gráficos de análise do
 * gestor: valor geral (média das categorias com dados) + por categoria.
 */
export function listMonthlyEfficiency(organizationId: string): MonthlyEfficiencyEntry[] {
  const orgUsers = db.listUsers().filter(
    (user) => user.organizationId === organizationId && user.role === 'employee',
  );
  const nameById = new Map(orgUsers.map((user) => [user.id, user.name]));
  const orgUserIds = new Set(orgUsers.map((user) => user.id));

  return db.listMonthlyHistory().filter((entry) => orgUserIds.has(entry.userId)).map((entry) => {
    const profile = entry.efficiencyProfile;
    const categoryValues = [
      profile.activeEfficiency,
      profile.reactiveEfficiency,
      profile.preventiveEfficiency,
    ];
    const withData = categoryValues.filter((value) => value > 0);
    const general = withData.length
      ? Math.round(withData.reduce((sum, value) => sum + value, 0) / withData.length)
      : 0;

    return {
      userId: entry.userId,
      userName: nameById.get(entry.userId) ?? entry.userId,
      month: entry.month,
      general,
      active: profile.activeEfficiency,
      reactive: profile.reactiveEfficiency,
      preventive: profile.preventiveEfficiency,
      completedTasks: profile.totalCompletedTasks,
    };
  });
}

export function getProcessDistributionAnalysis(processId: string, organizationId: string) {
  assertProcessInOrganization(processId, organizationId);
  return analyzeProcessSteps(db.listSteps(processId));
}

export function validateProcessDistribution(processId: string, organizationId: string) {
  const process = assertProcessInOrganization(processId, organizationId);
  const steps = db.listSteps(processId);
  const assigneesByStep = Object.fromEntries(
    steps.map((step) => [step.id, getStepAssigneeIds(step)]),
  );
  return validateDistribution(
    steps,
    assigneesByStep,
    membersInOrganization(organizationId),
    process.urgency ?? 0,
    organizationAppliesTimeUrgency(organizationId),
  );
}

/**
 * Persiste a distribuição de responsáveis por etapa de um processo.
 * `assignees` mapeia stepId → lista de ids de pessoas da organização.
 */
export function applyDistribution(
  processId: string,
  assignees: Record<string, string[]>,
  organizationId: string,
  requestedBy: string,
  expectedUpdatedAt?: string,
) {
  const process = assertProcessInOrganization(processId, organizationId);
  if (hasEditConflict(expectedUpdatedAt, process.updatedAt)) {
    throw conflict(editConflictMessage());
  }
  const allAssigneeIds = Object.values(assignees).flat();
  assertAssigneesInOrganization(allAssigneeIds, organizationId);

  const previousByStep = new Map(
    db.listSteps(processId).map((step) => [step.id, new Set(getStepAssigneeIds(step))]),
  );

  db.listSteps(processId).forEach((step) => {
    if (!Object.prototype.hasOwnProperty.call(assignees, step.id)) return;
    if (step.status === 'completed' || step.status === 'completed_with_caveat') return;

    const ids = [...new Set(assignees[step.id] ?? [])];
    db.updateStep(step.id, {
      assigneeIds: ids.length > 0 ? ids : undefined,
      assigneeId: ids[0],
      status:
        ids.length > 0
          ? step.status === 'pending'
            ? 'assigned'
            : step.status
          : 'pending',
    });
  });

  const added = new Set<string>();
  const removed = new Set<string>();
  db.listSteps(processId).forEach((step) => {
    const next = new Set(getStepAssigneeIds(step));
    const previous = previousByStep.get(step.id) ?? new Set<string>();
    next.forEach((id) => {
      if (!previous.has(id)) added.add(id);
    });
    previous.forEach((id) => {
      if (!next.has(id)) removed.add(id);
    });
  });

  const consentUserIds = syncOverloadConsents({
    processId,
    organizationId,
    requestedBy,
    previousByStep,
  });

  notifyRecipients(
    [...added].filter((id) => !consentUserIds.has(id)),
    {
      type: 'info',
      title: 'Você foi designado',
      body: `Você passou a ser responsável por etapa(s) em "${process.title}".`,
      metadata: { processId },
      actorId: requestedBy,
    },
  );
  notifyRecipients([...consentUserIds], {
    type: 'overload',
    title: 'Atribuição acima da capacidade',
    body: `Você foi indicado em "${process.title}" acima da sua capacidade. Aceite ou recuse em Tarefas, com uma mensagem.`,
    metadata: { processId },
    actorId: requestedBy,
  });
  notifyRecipients([...removed], {
    type: 'info',
    title: 'Atribuição atualizada',
    body: `Sua responsabilidade em "${process.title}" foi alterada.`,
    metadata: { processId },
    actorId: requestedBy,
  });

  return db.findProcessWithSteps(processId);
}

function syncOverloadConsents(input: {
  processId: string;
  organizationId: string;
  requestedBy: string;
  previousByStep: Map<string, Set<string>>;
}): Set<string> {
  const consentUserIds = new Set<string>();
  const steps = db.listSteps(input.processId);
  const teamById = new Map(membersInOrganization(input.organizationId).map((member) => [member.id, member]));
  const now = new Date().toISOString();

  steps.forEach((step) => {
    if (step.status === 'completed' || step.status === 'completed_with_caveat') return;
    const next = new Set(getStepAssigneeIds(step));
    const previous = input.previousByStep.get(step.id) ?? new Set<string>();

    previous.forEach((userId) => {
      if (!next.has(userId)) {
        db.cancelPendingOverloadConsent(input.processId, step.id, userId);
      }
    });

    next.forEach((userId) => {
      if (previous.has(userId)) return;
      const member = teamById.get(userId);
      if (!member) return;
      if (member.role === 'manager') return;
      const pct = calculateCapacityPercentage(member.currentLoadHours, member.maxCapacityHours);
      if (!assignmentRequiresOverloadConsent(pct)) return;

      db.upsertOverloadConsent({
        id: `overload-${step.id}-${userId}-${Date.now().toString(36)}`,
        organizationId: input.organizationId,
        processId: input.processId,
        stepId: step.id,
        userId,
        requestedBy: input.requestedBy,
        projectedPercentage: pct,
        decision: 'pending',
        createdAt: now,
      });
      consentUserIds.add(userId);
    });
  });

  return consentUserIds;
}

/**
 * Um pedido de aceite de sobrecarga só vale enquanto a etapa continua com a
 * pessoa, a etapa não foi concluída, o processo segue ativo e a pessoa continua
 * acima do limite de sobrecarga.
 */
function isOverloadConsentStillValid(consent: OverloadAssignmentConsent): boolean {
  const member = db.findUserById(consent.userId);
  const process = db.findProcessById(consent.processId);
  const step = db.listSteps(consent.processId).find((item) => item.id === consent.stepId);
  if (!member || !process || !step) return false;
  if (step.status === 'completed' || step.status === 'completed_with_caveat') return false;
  if (!isUserAssignedToStep(step, consent.userId)) return false;
  if (!isProcessInWorkload(process)) return false;
  const pct = calculateCapacityPercentage(member.currentLoadHours, member.maxCapacityHours);
  return assignmentRequiresOverloadConsent(pct);
}

/** Cancela os pedidos pendentes que deixaram de valer. Chamada antes de qualquer leitura de pedidos. */
export function reconcileOverloadConsents(): void {
  db.listAllPendingOverloadConsents().forEach((consent) => {
    if (!isOverloadConsentStillValid(consent)) {
      db.cancelPendingOverloadConsent(consent.processId, consent.stepId, consent.userId);
    }
  });
}

// ---------------------------------------------------------------------------
// Carga de trabalho
// ---------------------------------------------------------------------------

function isStepInActiveWorkload(step: Step): boolean {
  const process = db.findProcessById(step.processId);
  return process ? isProcessInWorkload(process) : false;
}

export function listActiveStepsForUser(userId: string): Step[] {
  reconcileOverloadConsents();
  const pendingStepIds = new Set(
    db.listPendingOverloadConsentsForUser(userId).map((consent) => consent.stepId),
  );
  return db.listSteps().filter(
    (step) =>
      isStepInActiveWorkload(step) &&
      isUserAssignedToStep(step, userId) &&
      step.status !== 'completed' &&
      step.status !== 'completed_with_caveat' &&
      step.status !== 'blocked' &&
      !pendingStepIds.has(step.id),
  );
}

/** Visão do colaborador: etapas ativas sem tempo estimado. */
export function listActiveStepsForUserView(userId: string): Step[] {
  return listActiveStepsForUser(userId).map(omitStepTimeEstimates);
}

export function getUserWorkloadByProcess(userId: string) {
  const activeSteps = listActiveStepsForUser(userId);
  const grouped = new Map<string, { hours: number; count: number }>();

  activeSteps.forEach((step) => {
    const current = grouped.get(step.processId) ?? { hours: 0, count: 0 };
    grouped.set(step.processId, {
      hours: current.hours + getStepHoursPerAssignee(step),
      count: current.count + 1,
    });
  });

  return Array.from(grouped.entries()).map(([processId, data]) => {
    const process = db.findProcessById(processId);
    const urgency = process?.urgency ?? 0;
    return {
      processId,
      processTitle: process?.title ?? processId,
      estimatedHours: Number(data.hours.toFixed(2)),
      weightedHours: calculateWeightedStepHours(
        data.hours,
        urgency,
        organizationAppliesTimeUrgency(process?.organizationId ?? ''),
      ),
      urgency,
      stepCount: data.count,
    };
  });
}

export interface UserWorkloadStepDetail {
  stepId: string;
  title: string;
  status: Step['status'];
  estimatedHours: number;
  hoursShare: number;
  weightedHours: number;
  assigneeCount: number;
}

export interface UserWorkloadProcessDetail {
  processId: string;
  processTitle: string;
  urgency: number;
  steps: UserWorkloadStepDetail[];
  totalWeightedHours: number;
}

export function getUserWorkloadDetail(userId: string): UserWorkloadProcessDetail[] {
  const activeSteps = listActiveStepsForUser(userId);
  const applyUrgency = organizationAppliesTimeUrgency(db.findUserById(userId)?.organizationId ?? '');
  const urgencyMap = Object.fromEntries(db.listProcesses().map((p) => [p.id, p.urgency]));
  const byProcess = new Map<string, UserWorkloadStepDetail[]>();

  activeSteps.forEach((step) => {
    const hoursShare = getStepHoursPerAssignee(step);
    const urgency = urgencyMap[step.processId] ?? 0;
    const assigneeCount = getStepAssigneeIds(step).length;
    const detail: UserWorkloadStepDetail = {
      stepId: step.id,
      title: step.title,
      status: step.status,
      estimatedHours: step.estimatedHours,
      hoursShare,
      weightedHours: calculateWeightedStepHours(hoursShare, urgency, applyUrgency),
      assigneeCount,
    };
    const list = byProcess.get(step.processId) ?? [];
    list.push(detail);
    byProcess.set(step.processId, list);
  });

  return Array.from(byProcess.entries()).map(([processId, processSteps]) => {
    const process = db.findProcessById(processId);
    const urgency = process?.urgency ?? 0;
    const totalWeightedHours = Number(
      processSteps.reduce((sum, step) => sum + step.weightedHours, 0).toFixed(2),
    );
    return {
      processId,
      processTitle: process?.title ?? processId,
      urgency,
      steps: processSteps,
      totalWeightedHours,
    };
  });
}

export function listAvailableTeamMembers(
  organizationId: string,
  excludeUserId?: string,
  threshold = 75,
): User[] {
  return membersInOrganization(organizationId).filter((member) => {
    if (member.id === excludeUserId) return false;
    const pct = calculateCapacityPercentage(member.currentLoadHours, member.maxCapacityHours);
    return pct < threshold;
  });
}

// ---------------------------------------------------------------------------
// Visão do colaborador
// ---------------------------------------------------------------------------

function omitStepTimeEstimates(step: Step): Step {
  return { ...step, estimatedHours: 0, hasTimeEstimate: false };
}

function omitProcessTimeEstimates<T extends { steps: Step[]; totalEstimatedHours: number }>(process: T): T {
  return {
    ...process,
    totalEstimatedHours: 0,
    steps: process.steps.map(omitStepTimeEstimates),
  };
}

export function listReactiveTemplatesForUser(userId: string) {
  const user = db.findUserById(userId);
  if (!user) return [];
  return db
    .listProcessesWithSteps()
    .filter((process) => process.organizationId === user.organizationId)
    .filter((process) => isReactiveTemplate(process))
    .filter((template) => canUserActivateReactiveTemplate(user, template))
    .map(omitProcessTimeEstimates);
}

export function listRelatedProcessesForUser(userId: string) {
  db.expireDeletionConsents();
  const user = db.findUserById(userId);
  if (!user) return [];
  return db
    .listProcessesWithSteps()
    .filter((process) => process.organizationId === user.organizationId)
    .filter((process) => {
      if (isReactiveTemplate(process)) return false;
      if (process.activationStatus === 'dormant') return false;
      if (process.status === 'cancelled' && process.deletionMode === 'immediate') return false;
      if (process.status === 'cancelled' && !process.deletedAt) return false;
      return process.steps.some((step) => isUserAssignedToStep(step, userId));
    })
    .map(omitProcessTimeEstimates);
}

export interface ProcessDetailForUser {
  process: ReturnType<typeof db.findProcessWithSteps>;
  labels: Record<string, StepLabelInfo>;
  userStepIds: string[];
}

export function getProcessDetailForUser(processId: string, userId: string): ProcessDetailForUser {
  const user = db.findUserById(userId);
  const process = db.findProcessWithSteps(processId);
  if (!user || !process || process.organizationId !== user.organizationId || isReactiveTemplate(process)) {
    throw notFound('Processo não encontrado.');
  }

  const steps = process.steps;
  const labelMap = computeStepDisplayLabels(steps);
  const labels: Record<string, StepLabelInfo> = {};
  labelMap.forEach((value, key) => {
    labels[key] = value;
  });

  return {
    process: omitProcessTimeEstimates(process),
    labels,
    userStepIds: steps.filter((step) => isUserAssignedToStep(step, userId)).map((step) => step.id),
  };
}

export function getPreviousStepsForReport(stepId: string, organizationId: string) {
  const step = db.listSteps().find((item) => item.id === stepId);
  if (!step) return [];
  const process = db.findProcessById(step.processId);
  if (!process || process.organizationId !== organizationId) return [];
  const processSteps = db.listSteps(step.processId);
  return getPreviousStepCandidates(step, processSteps).map(omitStepTimeEstimates);
}

// ---------------------------------------------------------------------------
// Criação / edição
// ---------------------------------------------------------------------------

function generateProcessId(): string {
  return `proc-${Date.now()}`;
}

function generateStepId(processId: string, index: number): string {
  return `step-${processId}-${index}-${Date.now().toString(36)}`;
}

function buildStepsFromForm(
  processId: string,
  form: ProcessFormValues,
  processDeadline: string | undefined,
  existingSteps: Step[] = [],
): Step[] {
  const existingById = Object.fromEntries(existingSteps.map((step) => [step.id, step]));
  const now = new Date().toISOString();

  return form.steps.map((formStep, index) => {
    const existing = formStep.id ? existingById[formStep.id] : undefined;
    const assigneeIds =
      formStep.assigneeIds.length > 0
        ? [...new Set(formStep.assigneeIds)]
        : form.processAssigneeIds.length > 0
          ? [...new Set(form.processAssigneeIds)]
          : [];

    const hasTimeEstimate = formStep.hasTimeEstimate !== false;
    const estimatedHours = hasTimeEstimate ? parseEstimatedHours(formStep.estimatedHours) : 0;

    return {
      id: formStep.id ?? generateStepId(processId, index),
      processId,
      title: formStep.title.trim(),
      description: formStep.description.trim(),
      estimatedHours,
      hasTimeEstimate,
      deadline: processDeadline,
      weight: existing?.weight ?? 0,
      status: existing?.status ?? (assigneeIds.length > 0 ? 'assigned' : 'pending'),
      assigneeIds: assigneeIds.length > 0 ? assigneeIds : undefined,
      assigneeId: assigneeIds[0],
      dependsOn: existing?.dependsOn ?? [],
      actualHours: existing?.actualHours,
      completedAt: existing?.completedAt,
      completedBy: existing?.completedBy,
      completions: existing?.completions,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
  });
}

function buildProcessFromForm(
  form: ProcessFormValues,
  context: {
    organizationId: string;
    managerId: string;
    createdBy: string;
    processId: string;
    existing?: Process;
  },
): Process {
  const now = new Date().toISOString();
  const activation = getInitialActivationForCategory(form.category);
  const relativeValue = Number(form.deadlineRelativeValue);
  const hasRelative =
    form.hasRelativeDeadline &&
    form.deadlineRelativeValue.trim() !== '' &&
    !Number.isNaN(relativeValue) &&
    relativeValue > 0;

  return {
    id: context.processId,
    organizationId: context.organizationId,
    title: form.title.trim(),
    description: form.description.trim(),
    category: form.category,
    scheduleMode: form.scheduleMode,
    recurrence: form.scheduleMode === 'recurring' ? form.recurrence || undefined : undefined,
    status: context.existing?.status ?? activation.status,
    managerId: context.existing?.managerId ?? context.managerId,
    createdBy: context.existing?.createdBy ?? context.createdBy,
    deadline:
      form.category === 'active' || form.deadline.trim()
        ? form.deadline.trim() || undefined
        : undefined,
    deadlineRelativeValue: hasRelative ? relativeValue : undefined,
    deadlineRelativeUnit: hasRelative ? form.deadlineRelativeUnit : undefined,
    urgency: 0,
    totalEstimatedHours: 0,
    activationStatus: context.existing?.activationStatus ?? activation.activationStatus,
    isReactiveTemplate:
      context.existing?.isReactiveTemplate ??
      (form.category === 'reactive' && !context.existing?.templateId),
    activatorIds:
      form.category === 'reactive' && !context.existing?.templateId
        ? form.activatorIds.length > 0
          ? [...form.activatorIds]
          : undefined
        : context.existing?.activatorIds,
    templateId: context.existing?.templateId,
    instanceDescription: context.existing?.instanceDescription,
    activatedAt: context.existing?.activatedAt ?? activation.activatedAt,
    startedAt: context.existing?.startedAt ?? activation.startedAt,
    createdAt: context.existing?.createdAt ?? now,
    updatedAt: now,
  };
}

export function saveProcessForm(
  form: ProcessFormValues,
  context: {
    organizationId: string;
    managerId: string;
    createdBy?: string;
    processId?: string;
    expectedUpdatedAt?: string;
  },
): Process {
  // A validação do formulário também roda no servidor: o app não é a única porta de entrada.
  const formErrors = validateProcessForm(form);
  if (formErrors.length > 0) {
    throw badRequest(formErrors.join(' '));
  }
  const isUpdate = Boolean(context.processId);
  const processId = context.processId ?? generateProcessId();
  const existing = isUpdate ? db.findProcessById(processId) : undefined;
  if (isUpdate && (!existing || existing.organizationId !== context.organizationId)) {
    throw notFound('Processo não encontrado.');
  }
  if (isUpdate && hasEditConflict(context.expectedUpdatedAt, existing?.updatedAt)) {
    throw conflict(editConflictMessage());
  }

  const assigneeIds = [
    ...new Set([
      ...form.processAssigneeIds,
      ...form.steps.flatMap((step) => step.assigneeIds),
      ...form.activatorIds,
    ]),
  ];
  assertAssigneesInOrganization(assigneeIds, context.organizationId);

  const existingSteps = isUpdate ? db.listSteps(processId) : [];
  const previousByStep = new Map(
    existingSteps.map((step) => [step.id, new Set(getStepAssigneeIds(step))]),
  );

  const process = buildProcessFromForm(form, {
    organizationId: context.organizationId,
    managerId: context.managerId,
    createdBy: context.createdBy ?? context.managerId,
    processId,
    existing,
  });

  const effectiveDeadline =
    resolveProcessDeadline(process) ?? (form.deadline.trim() || undefined);
  const steps = buildStepsFromForm(processId, form, effectiveDeadline, existingSteps);
  const saved = isUpdate ? db.replaceProcess(process, steps) : db.insertProcess(process, steps);
  const actorId = context.createdBy ?? context.managerId;
  const consentUserIds = syncOverloadConsents({
    processId: saved.id,
    organizationId: context.organizationId,
    requestedBy: actorId,
    previousByStep,
  });

  notifyRecipients(
    assigneesOfSteps(steps).filter((id) => !consentUserIds.has(id)),
    {
      type: 'info',
      title: isUpdate ? 'Processo atualizado' : 'Novo processo',
      body: isUpdate
        ? `"${saved.title}" foi atualizado.`
        : `Você foi incluído no processo "${saved.title}".`,
      metadata: { processId: saved.id },
      actorId,
    },
  );
  notifyRecipients([...consentUserIds], {
    type: 'overload',
    title: 'Atribuição acima da capacidade',
    body: `Você foi indicado em "${saved.title}" acima da sua capacidade. Aceite ou recuse em Tarefas, com uma mensagem.`,
    metadata: { processId: saved.id },
    actorId,
  });

  return saved;
}

export function activateReactiveProcess(input: {
  templateId: string;
  title: string;
  instanceDescription: string;
  deadline?: string;
  assigneeIds?: string[];
  userId: string;
}): Process {
  const user = db.findUserById(input.userId);
  const template = db.findProcessWithSteps(input.templateId);
  if (!user || !template || !isReactiveTemplate(template) || template.organizationId !== user.organizationId) {
    throw notFound('Modelo reativo não encontrado.');
  }
  if (!canUserActivateReactiveTemplate(user, template)) {
    throw forbidden('Você não tem permissão para ativar este processo reativo.');
  }

  const activationDeadline = input.deadline?.trim() || undefined;

  const validationErrors = [
    ...validateReactiveActivationInput({
      title: input.title,
      description: input.instanceDescription,
      deadline: activationDeadline,
    }),
  ];
  const uniqueError = validateUniqueInstanceDescription(
    input.templateId,
    input.instanceDescription,
    db.listProcesses().filter((process) => process.organizationId === user.organizationId),
  );
  if (uniqueError) validationErrors.push(uniqueError);
  if (validationErrors.length > 0) {
    throw badRequest(validationErrors.join(' '));
  }

  const now = new Date().toISOString();
  const instanceId = `proc-inst-${Date.now()}`;
  const templateAssignees = [
    ...new Set(template.steps.flatMap((step) => getStepAssigneeIds(step))),
  ];
  const assigneeIds =
    input.assigneeIds && input.assigneeIds.length > 0 ? input.assigneeIds : templateAssignees;
  assertAssigneesInOrganization(assigneeIds, user.organizationId);

  const instance: Process = {
    ...template,
    id: instanceId,
    templateId: template.id,
    title: input.title.trim(),
    instanceDescription: input.instanceDescription.trim(),
    isReactiveTemplate: false,
    activatorIds: undefined,
    activationStatus: 'active',
    status: 'in_progress',
    activatedAt: now,
    startedAt: now,
    deadline: activationDeadline ?? template.deadline,
    deadlineRelativeValue: activationDeadline ? undefined : template.deadlineRelativeValue,
    deadlineRelativeUnit: activationDeadline ? undefined : template.deadlineRelativeUnit,
    createdAt: now,
    updatedAt: now,
    urgency: 0,
    totalEstimatedHours: 0,
  };

  const effectiveDeadline = resolveProcessDeadline(instance);
  const steps = cloneStepsForProcess(template.steps, instanceId, assigneeIds, effectiveDeadline);
  const saved = db.insertProcess(instance, steps);
  const consentUserIds = syncOverloadConsents({
    processId: saved.id,
    organizationId: user.organizationId,
    requestedBy: input.userId,
    previousByStep: new Map(),
  });

  notifyRecipients(
    [template.managerId, ...assigneeIds.filter((id) => !consentUserIds.has(id))],
    {
      type: 'info',
      title: 'Processo reativo ativado',
      body: `${userDisplayName(input.userId)} ativou "${saved.title}".`,
      metadata: { processId: saved.id, templateId: template.id },
      actorId: input.userId,
    },
  );
  notifyRecipients([...consentUserIds], {
    type: 'overload',
    title: 'Atribuição acima da capacidade',
    body: `Você foi indicado em "${saved.title}" acima da sua capacidade. Aceite ou recuse em Tarefas, com uma mensagem.`,
    metadata: { processId: saved.id, templateId: template.id },
    actorId: input.userId,
  });

  return saved;
}

// ---------------------------------------------------------------------------
// Execução / conclusão de etapas
// ---------------------------------------------------------------------------

function maybeCompleteProcess(processId: string) {
  const steps = db.listSteps(processId);
  const allDone = steps.length > 0 && steps.every((step) => step.status === 'completed');
  if (!allDone) return;

  const process = db.findProcessById(processId);
  if (!process || process.status === 'completed' || process.status === 'cancelled') return;

  db.updateProcessFields(processId, {
    status: 'completed',
    activationStatus: 'completed',
    updatedAt: new Date().toISOString(),
  });
}

function assertCompletableStep(input: {
  stepId: string;
  actorId: string;
  actualHours: number;
  expectedUpdatedAt?: string;
}) {
  const allSteps = db.listSteps();
  const step = allSteps.find((item) => item.id === input.stepId);
  if (!step) throw notFound('Etapa não encontrada.');

  const actor = db.findUserById(input.actorId);
  const process = db.findProcessById(step.processId);
  if (!actor || !process || process.organizationId !== actor.organizationId) {
    throw notFound('Etapa não encontrada.');
  }

  if (hasEditConflict(input.expectedUpdatedAt, step.updatedAt)) {
    throw conflict(editConflictMessage());
  }

  if (process.status === 'cancelled' || process.deletedAt) {
    throw badRequest('Este processo foi cancelado e não aceita novas conclusões.');
  }

  if (input.actualHours <= 0) {
    throw badRequest('Informe a quantidade realizada (maior que 0).');
  }

  const gate = canStartOrCompleteStep(
    step,
    allSteps.filter((item) => item.processId === step.processId),
  );
  if (!gate.allowed) {
    throw badRequest(gate.reason ?? 'Não é possível concluir esta etapa.');
  }

  return { step, actor, process, allSteps };
}

function persistAssigneeCompletion(input: {
  step: Step;
  userId: string;
  actualHours: number;
  completedBy: string;
  onBehalf?: boolean;
}) {
  const now = new Date().toISOString();
  const completions = upsertStepCompletion(input.step, {
    userId: input.userId,
    actualHours: input.actualHours,
    completedAt: now,
    completedBy: input.completedBy,
    onBehalf: input.onBehalf,
  });
  const fullyDone = isStepFullyCompletedByAssignees({ ...input.step, completions });
  db.updateStep(input.step.id, {
    completions,
    actualHours: averageActualHours(completions),
    completedAt: now,
    completedBy: input.completedBy,
    status: fullyDone ? 'completed' : 'in_progress',
  });
  if (fullyDone) maybeCompleteProcess(input.step.processId);
  return { now, fullyDone };
}

function notifyEffortVarianceIfNeeded(input: {
  process: Process;
  step: Step;
  actor: User;
  actualHours: number;
}) {
  if (input.actor.role !== 'employee') return;
  if (!hasStepTimeEstimate(input.step)) return;
  const expected = getStepHoursPerAssignee(input.step);
  if (!effortVariesFromEstimate(expected, input.actualHours)) return;

  const organization = db.findOrganizationById(input.process.organizationId);
  const unit = organization?.effortUnitLabel;
  const percent = effortVariancePercent(expected, input.actualHours);
  const direction = input.actualHours > expected ? 'acima' : 'abaixo';
  notifyRecipients([input.process.managerId], {
    type: 'effort_variance',
    title: 'Desvio de esforço',
    body: `${userDisplayName(input.actor.id)} informou ${formatEffortValue(input.actualHours, unit)} em "${input.step.title}" de "${input.process.title}" (esperado: ${formatEffortValue(expected, unit)}, ${percent}% ${direction}).`,
    metadata: { processId: input.process.id, stepId: input.step.id },
    actorId: input.actor.id,
  });
}

function notifyStepCompletion(input: {
  processId: string;
  stepTitle: string;
  actorId: string;
  fullyDone: boolean;
}) {
  const process = db.findProcessById(input.processId);
  if (!process) return;
  const processSteps = db.listSteps(input.processId);
  notifyRecipients([process.managerId, ...assigneesOfSteps(processSteps)], {
    type: 'success',
    title: 'Etapa concluída',
    body: `${userDisplayName(input.actorId)} concluiu "${input.stepTitle}" em "${process.title}".`,
    metadata: { processId: process.id, stepId: processSteps.find((item) => item.title === input.stepTitle)?.id ?? '' },
    actorId: input.actorId,
  });
  if (process.status === 'completed' || input.fullyDone) {
    const updatedProcess = db.findProcessById(input.processId);
    if (updatedProcess?.status === 'completed') {
      notifyRecipients([updatedProcess.managerId, ...assigneesOfSteps(processSteps)], {
        type: 'success',
        title: 'Processo concluído',
        body: `"${updatedProcess.title}" foi concluído e aguarda avaliação.`,
        metadata: { processId: updatedProcess.id },
        actorId: input.actorId,
      });
    }
  }
}

export function completeStep(input: {
  stepId: string;
  userId: string;
  actualHours: number;
  expectedUpdatedAt?: string;
  inheritedProblem?: {
    attributedStepId: string;
    description: string;
  };
}) {
  const { step, actor, process, allSteps } = assertCompletableStep({
    stepId: input.stepId,
    actorId: input.userId,
    actualHours: input.actualHours,
    expectedUpdatedAt: input.expectedUpdatedAt,
  });

  if (!isUserAssignedToStep(step, input.userId)) {
    throw forbidden('Você não é responsável por esta etapa.');
  }
  if (hasAssigneeCompletedStep(step, input.userId)) {
    throw badRequest('Você já concluiu esta etapa.');
  }
  if (db.findPendingOverloadConsent(input.userId, input.stepId)) {
    throw badRequest('Aceite ou recuse esta atribuição em Tarefas, com uma mensagem, antes de concluir a etapa.');
  }

  const now = new Date().toISOString();

  if (input.inheritedProblem) {
    if (!input.inheritedProblem.description.trim()) {
      throw badRequest('Descreva o problema encontrado na etapa anterior.');
    }

    const claim: InheritedProblemClaim = {
      id: `claim-${Date.now()}`,
      processId: step.processId,
      stepId: step.id,
      reporterId: input.userId,
      attributedStepId: input.inheritedProblem.attributedStepId,
      description: input.inheritedProblem.description.trim(),
      status: 'pending',
      createdAt: now,
    };

    const completions = upsertStepCompletion(step, {
      userId: input.userId,
      actualHours: input.actualHours,
      completedAt: now,
      completedBy: input.userId,
    });
    db.updateStep(step.id, {
      status: 'completed_with_caveat',
      actualHours: input.actualHours,
      completedAt: now,
      completedBy: input.userId,
      completions,
    });

    db.addInheritedProblem(claim);

    const reporter = db.findUserById(input.userId);
    notifyRecipients([process.managerId], {
      type: 'validation',
      title: 'Impedimento reportado',
      body: `${reporter?.name ?? 'Colaborador'} reportou problema na etapa anterior em "${process.title}".`,
      metadata: { claimId: claim.id, processId: process.id, stepId: step.id },
      actorId: input.userId,
    });

    const attributed = allSteps.find((item) => item.id === input.inheritedProblem!.attributedStepId);
    notifyRecipients(getStepAssigneeIds(attributed ?? step), {
      type: 'step_issue',
      title: 'Problema reportado em etapa anterior',
      body: `Um impedimento foi reportado relacionado à sua etapa em "${process.title}".`,
      metadata: { claimId: claim.id, processId: process.id },
      actorId: input.userId,
    });
  } else {
    persistAssigneeCompletion({
      step,
      userId: input.userId,
      actualHours: input.actualHours,
      completedBy: input.userId,
    });
  }

  notifyStepCompletion({
    processId: step.processId,
    stepTitle: step.title,
    actorId: input.userId,
    fullyDone: isStepFullyCompletedByAssignees(db.listSteps(step.processId).find((item) => item.id === step.id) ?? step),
  });
  notifyEffortVarianceIfNeeded({
    process,
    step,
    actor,
    actualHours: input.actualHours,
  });

  return db.findProcessWithSteps(step.processId);
}

export function completeStepOnBehalf(input: {
  stepId: string;
  actorId: string;
  onBehalfUserId: string;
  actualHours: number;
  expectedUpdatedAt?: string;
}) {
  const { step, actor, process } = assertCompletableStep({
    stepId: input.stepId,
    actorId: input.actorId,
    actualHours: input.actualHours,
    expectedUpdatedAt: input.expectedUpdatedAt,
  });

  if (actor.role !== 'manager') {
    throw forbidden('Somente o gestor pode concluir a etapa no lugar de um colaborador.');
  }
  if (!isUserAssignedToStep(step, input.onBehalfUserId)) {
    throw badRequest('Esta pessoa não é responsável pela etapa.');
  }
  if (hasAssigneeCompletedStep(step, input.onBehalfUserId)) {
    throw badRequest('Esta pessoa já concluiu esta etapa.');
  }

  persistAssigneeCompletion({
    step,
    userId: input.onBehalfUserId,
    actualHours: input.actualHours,
    completedBy: input.actorId,
    onBehalf: true,
  });

  const consent = db.addProxyConsent({
    id: `proxy-${randomUUID()}`,
    processId: process.id,
    stepId: step.id,
    userId: input.onBehalfUserId,
    completedBy: input.actorId,
    actualHours: input.actualHours,
    decision: 'pending',
    createdAt: new Date().toISOString(),
  });

  notifyRecipients([input.onBehalfUserId], {
    type: 'proxy_completion',
    title: 'Etapa concluída em seu nome',
    body: `${userDisplayName(input.actorId)} concluiu "${step.title}" em "${process.title}" em seu nome. Concordar ou discordar.`,
    metadata: { consentId: consent.id, processId: process.id, stepId: step.id },
    actorId: input.actorId,
  });

  notifyStepCompletion({
    processId: step.processId,
    stepTitle: step.title,
    actorId: input.actorId,
    fullyDone: isStepFullyCompletedByAssignees(db.listSteps(step.processId).find((item) => item.id === step.id) ?? step),
  });

  return db.findProcessWithSteps(step.processId);
}

export function listProxyConsentsForUser(userId: string) {
  return db.listPendingProxyConsentsForUser(userId).map((consent) => {
    const process = db.findProcessById(consent.processId);
    const step = db.listSteps(consent.processId).find((item) => item.id === consent.stepId);
    return {
      ...consent,
      processTitle: process?.title ?? consent.processId,
      stepTitle: step?.title ?? consent.stepId,
      completedByName: userDisplayName(consent.completedBy),
    };
  });
}

export function respondProxyCompletion(
  consentId: string,
  userId: string,
  decision: 'agreed' | 'disagreed',
) {
  try {
    const updated = db.respondProxyConsent(consentId, userId, decision);
    const process = db.findProcessById(updated.processId);
    notifyRecipients([updated.completedBy, process?.managerId].filter(Boolean) as string[], {
      type: 'proxy_completion',
      title: decision === 'agreed' ? 'Conclusão em seu nome aceita' : 'Conclusão em seu nome recusada',
      body:
        decision === 'agreed'
          ? `${userDisplayName(userId)} concordou com a conclusão em seu nome em "${process?.title ?? updated.processId}".`
          : `${userDisplayName(userId)} discordou da conclusão em seu nome em "${process?.title ?? updated.processId}". Essa etapa não terá impacto na avaliação.`,
      metadata: { consentId, processId: updated.processId, stepId: updated.stepId },
      actorId: userId,
    });
    return updated;
  } catch (error) {
    throw badRequest(error instanceof Error ? error.message : 'Não foi possível registrar a resposta.');
  }
}

export function deleteProcess(
  processId: string,
  actorId: string,
  organizationId: string,
  requestedMode?: ProcessDeletionMode,
) {
  const process = db.findProcessWithSteps(processId);
  if (!process || process.organizationId !== organizationId) throw notFound('Processo não encontrado.');
  if (process.deletedAt) throw badRequest('Este processo já está em exclusão.');

  const hasCompleted = processHasCompletedSteps(process.steps);
  let mode: ProcessDeletionMode;
  try {
    mode = resolveDeletionMode(hasCompleted, requestedMode);
  } catch (error) {
    throw badRequest(error instanceof Error ? error.message : 'Informe o modo de exclusão.');
  }

  const updated = db.deleteProcess(processId, mode);
  const assigneeIds = assigneesOfSteps(process.steps);

  if (mode === 'immediate') {
    notifyRecipients(assigneeIds, {
      type: 'deletion',
      title: 'Processo excluído',
      body: `"${process.title}" foi excluído.`,
      metadata: { processId },
      actorId,
    });
  }

  if (mode === 'disregard') {
    notifyRecipients(evaluableUserIds(uniqueAssigneesOfCompletedSteps(process.steps)), {
      type: 'deletion',
      title: 'Processo cancelado',
      body: `"${process.title}" foi cancelado. As etapas feitas serão desconsideradas, salvo se você solicitar avaliação em até 7 dias.`,
      metadata: { processId },
      actorId,
    });
  }

  if (mode === 'evaluate') {
    notifyRecipients([process.managerId], {
      type: 'deletion',
      title: 'Avaliação parcial pendente',
      body: `"${process.title}" foi encerrado. Avalie apenas as etapas já iniciadas.`,
      metadata: { processId, managerId: process.managerId },
      actorId,
    });
    notifyRecipients(assigneeIds, {
      type: 'deletion',
      title: 'Processo encerrado',
      body: `"${process.title}" foi encerrado. O gestor avaliará as etapas já iniciadas.`,
      metadata: { processId },
      actorId,
    });
  }

  return db.findProcessWithSteps(updated.id) ?? updated;
}

export function restoreProcess(processId: string, managerId: string, organizationId: string) {
  const process = db.findProcessById(processId);
  if (!process || process.organizationId !== organizationId) throw notFound('Processo não encontrado.');

  try {
    const restored = db.restoreProcess(processId);
    const withSteps = db.findProcessWithSteps(restored.id);
    notifyRecipients(assigneesOfSteps(withSteps?.steps ?? db.listSteps(processId)), {
      type: 'info',
      title: 'Processo restaurado',
      body: `"${restored.title}" voltou a ficar ativo.`,
      metadata: { processId },
      actorId: managerId,
    });
    return withSteps ?? restored;
  } catch (error) {
    throw badRequest(error instanceof Error ? error.message : 'Não foi possível restaurar.');
  }
}

export function listDeletionConsentsForUser(userId: string) {
  return db.listDeletionConsentsForUser(userId);
}

export function listOverloadConsentsForUser(userId: string): OverloadAssignmentConsentView[] {
  reconcileOverloadConsents();
  return db
    .listPendingOverloadConsentsForUser(userId)
    .map((consent) => toOverloadConsentView(consent));
}

function toOverloadConsentView(consent: OverloadAssignmentConsent): OverloadAssignmentConsentView {
  const process = db.findProcessById(consent.processId);
  const step = db.listSteps(consent.processId).find((item) => item.id === consent.stepId);
  return {
    ...consent,
    processTitle: process?.title ?? 'Processo',
    stepTitle: step?.title ?? 'Etapa',
  };
}

export function respondOverloadConsent(
  consentId: string,
  userId: string,
  decision: Extract<OverloadConsentDecision, 'accepted' | 'declined'>,
  message: string,
) {
  const messageError = validateOverloadConsentMessage(message, decision === 'declined');
  if (messageError) throw badRequest(messageError);
  reconcileOverloadConsents();
  if (!db.listPendingOverloadConsentsForUser(userId).some((item) => item.id === consentId)) {
    throw badRequest('Este pedido de aceite não está mais disponível.');
  }

  try {
    const consent = db.respondOverloadConsent(consentId, userId, decision, message.trim());
    const process = db.findProcessById(consent.processId);
    const step = db.listSteps(consent.processId).find((item) => item.id === consent.stepId);
    if (process) {
      const note = message.trim();
      notifyRecipients([process.managerId, process.createdBy].filter(Boolean) as string[], {
        type: 'overload',
        title: decision === 'accepted' ? 'Atribuição aceita' : 'Atribuição recusada',
        body:
          decision === 'accepted'
            ? `${userDisplayName(userId)} aceitou a etapa "${step?.title ?? consent.stepId}" em "${process.title}"${note ? `: ${note}` : '.'}`
            : `${userDisplayName(userId)} recusou a etapa "${step?.title ?? consent.stepId}" em "${process.title}": ${note}`,
        metadata: { processId: consent.processId, stepId: consent.stepId },
        actorId: userId,
      });
    }
    return toOverloadConsentView(consent);
  } catch (error) {
    throw badRequest(error instanceof Error ? error.message : 'Não foi possível registrar a resposta.');
  }
}

export function respondDeletionConsent(
  consentId: string,
  userId: string,
  decision: 'request_evaluation' | 'agree_disregard',
  processId?: string,
) {
  const actor = db.findUserById(userId);
  if (actor && !canReceiveActivityEvaluation(actor) && decision === 'request_evaluation') {
    throw badRequest('Gestores não pedem nem recebem avaliação de eficiência.');
  }
  const processHint = processId ? db.findProcessById(processId) : undefined;
  if (processHint && (!processHint.deletedAt || processHint.status !== 'cancelled')) {
    throw badRequest('Este processo foi restaurado pelo gestor.');
  }

  try {
    const consent = db.respondDeletionConsent(consentId, userId, decision);
    const process = db.findProcessById(consent.processId);
    if (process) {
      notifyRecipients([process.managerId], {
        type: 'deletion',
        title:
          decision === 'request_evaluation' ? 'Avaliação solicitada' : 'Desconsideração aceita',
        body:
          decision === 'request_evaluation'
            ? `${userDisplayName(userId)} pediu avaliação das etapas feitas em "${process.title}".`
            : `${userDisplayName(userId)} concordou em desconsiderar as etapas de "${process.title}".`,
        metadata: { processId: consent.processId, managerId: process.managerId },
        actorId: userId,
      });
    }
    return consent;
  } catch (error) {
    if (processHint && (!processHint.deletedAt || processHint.status !== 'cancelled')) {
      throw badRequest('Este processo foi restaurado pelo gestor.');
    }
    throw badRequest(error instanceof Error ? error.message : 'Não foi possível registrar a resposta.');
  }
}
