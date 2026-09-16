import { Process, Step, TaskCategory, User, WEEKLY_WORK_HOURS, AppNotification, InheritedProblemClaim, ActivityFeedback, TaskPerformance, ProcessDeletionConsent, OverloadAssignmentConsent, ProcessDeletionMode, Organization, OrganizationInvite, EMPTY_USER_PERMISSIONS, ManagementReviewTopic, ManagementReviewSettings, ManagementReviewCycle, ManagementReviewResponse } from '@/types';
import {
  calculateProcessEstimatedHours,
  calculateProcessProgress,
  calculateProcessUrgency,
  calculateUserLoadHours,
  calculateWeightedStepHours,
  calculateStepWeight,
} from '@/domain/workload-engine';
import {
  IndividualProcessRecord,
  IndividualRecordsByCategory,
  MockDatabase,
  MockUser,
  ProcessWithSteps,
} from './types';
import { MOCK_ORGANIZATION } from './data/organization.mock';
import { MOCK_USERS } from './data/users.mock';
import { MOCK_PROCESSES } from './data/processes.mock';
import { MOCK_STEPS } from './data/steps.mock';
import { MOCK_INDIVIDUAL_RECORDS } from './data/individual-records.mock';
import { MOCK_TASK_PERFORMANCES } from './data/task-performances.mock';
import { MOCK_MONTHLY_HISTORY, buildMonthlyHistoryFromRecords } from './data/monthly-history.mock';
import { MOCK_NOTIFICATIONS } from './data/notifications.mock';
import { MOCK_INHERITED_PROBLEMS } from './data/inherited-problems.mock';
import { MOCK_ACTIVITY_FEEDBACKS } from './data/activity-feedbacks.mock';
import {
  MOCK_MANAGEMENT_REVIEW_CYCLES,
  MOCK_MANAGEMENT_REVIEW_RESPONSES,
  MOCK_MANAGEMENT_REVIEW_SETTINGS,
  MOCK_MANAGEMENT_REVIEW_TOPICS,
} from './data/management-reviews.mock';
import { resolveProcessDeadline, isProcessInWorkload } from '@/domain/process-instance';
import { getStepAssigneeIds } from '@/domain/step-assignees';
import {
  computeRestoreUntil,
  isPendingDeletion,
  isRestoreWindowOpen,
  uniqueAssigneesOfCompletedSteps,
} from '@/domain/process-deletion';
import {
  computeNormalizedEfficiency,
  computeWeightedEfficiency,
  canReceiveActivityEvaluation,
} from '@/domain/feedback-engine';

export interface UserProcessLoad {
  processId: string;
  processTitle: string;
  /** Horas brutas das etapas ativas. */
  estimatedHours: number;
  /** Horas efetivas após ponderar pela urgência do processo. */
  weightedHours: number;
  urgency: number;
  stepCount: number;
}

function hydrateProcesses(steps: Step[]): Process[] {
  const referenceDate = new Date('2026-06-30');

  return MOCK_PROCESSES.map((process) => {
    const processSteps = steps.filter((s) => s.processId === process.id);
    const totalEstimatedHours = calculateProcessEstimatedHours(processSteps);
    const effectiveDeadline = resolveProcessDeadline(process, referenceDate);
    const urgency = isProcessInWorkload(process)
      ? calculateProcessUrgency({
          deadline: effectiveDeadline,
          steps: processSteps,
          referenceDate,
        })
      : 0;

    return {
      ...process,
      createdBy: process.createdBy ?? process.managerId,
      urgency,
      totalEstimatedHours,
    };
  });
}

function hydrateUsers(steps: Step[], processUrgencyById: Record<string, number>): MockUser[] {
  return MOCK_USERS.map((user) => ({
    ...user,
    permissions: user.role === 'manager' ? user.permissions : { ...EMPTY_USER_PERMISSIONS, ...user.permissions },
    maxCapacityHours: WEEKLY_WORK_HOURS,
    currentLoadHours: calculateUserLoadHours(steps, user.id, processUrgencyById),
  }));
}

function buildProcessWithSteps(process: Process, steps: Step[]): ProcessWithSteps {
  const processSteps = steps.filter((s) => s.processId === process.id);
  const progressPercentage = calculateProcessProgress(processSteps);

  return { ...process, steps: processSteps, progressPercentage };
}

const HYDRATED_PROCESSES = hydrateProcesses(MOCK_STEPS);
const PROCESS_URGENCY_MAP = Object.fromEntries(
  HYDRATED_PROCESSES.map((process) => [process.id, process.urgency]),
);
const HYDRATED_USERS = hydrateUsers(MOCK_STEPS, PROCESS_URGENCY_MAP);

/** Working set em memória, persistido no SQLite. */
export const MOCK_DATABASE: MockDatabase = {
  organizations: [MOCK_ORGANIZATION],
  invites: [],
  users: HYDRATED_USERS,
  processes: HYDRATED_PROCESSES,
  steps: MOCK_STEPS,
  assignments: [],
  individualRecords: MOCK_INDIVIDUAL_RECORDS,
  taskPerformances: MOCK_TASK_PERFORMANCES,
  managerEvaluations: [],
  monthlyHistory: MOCK_MONTHLY_HISTORY,
  comments: [],
  feedbacks: [],
  conflictNotifications: [],
  notifications: MOCK_NOTIFICATIONS,
  inheritedProblems: [...MOCK_INHERITED_PROBLEMS],
  activityFeedbacks: [...MOCK_ACTIVITY_FEEDBACKS],
  deletionConsents: [],
  overloadConsents: [],
  managementReviewTopics: [...MOCK_MANAGEMENT_REVIEW_TOPICS],
  managementReviewSettings: [...MOCK_MANAGEMENT_REVIEW_SETTINGS],
  managementReviewCycles: [...MOCK_MANAGEMENT_REVIEW_CYCLES],
  managementReviewResponses: [...MOCK_MANAGEMENT_REVIEW_RESPONSES],
};

// ─── Consultas (simulam repositório / API) ───────────────────────────────────

export function getMockUsers(): MockUser[] {
  return MOCK_DATABASE.users;
}

export function getMockEmployees(organizationId?: string): MockUser[] {
  return MOCK_DATABASE.users.filter(
    (u) => u.role === 'employee' && (!organizationId || u.organizationId === organizationId),
  );
}

export function getMockUsersByOrganization(organizationId: string): MockUser[] {
  return MOCK_DATABASE.users.filter((u) => u.organizationId === organizationId);
}

export function getMockOrganizationById(id: string): Organization | undefined {
  return MOCK_DATABASE.organizations.find((organization) => organization.id === id);
}

export function getMockOrganizations(): Organization[] {
  return MOCK_DATABASE.organizations;
}

export function getMockUserById(id: string): MockUser | undefined {
  return MOCK_DATABASE.users.find((u) => u.id === id);
}

export function getMockUserByEmail(email: string): MockUser | undefined {
  return MOCK_DATABASE.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
}

export function getMockProcesses(): Process[] {
  ensureMockDatabaseSeeded();
  return MOCK_DATABASE.processes;
}

export function getMockProcessById(id: string): Process | undefined {
  return MOCK_DATABASE.processes.find((p) => p.id === id);
}

export function getMockProcessWithSteps(processId: string): ProcessWithSteps | undefined {
  const process = getMockProcessById(processId);
  return process ? buildProcessWithSteps(process, MOCK_DATABASE.steps) : undefined;
}

export function getAllMockProcessesWithSteps(): ProcessWithSteps[] {
  return MOCK_DATABASE.processes.map((process) =>
    buildProcessWithSteps(process, MOCK_DATABASE.steps),
  );
}

export function getMockSteps(processId?: string): Step[] {
  return processId
    ? MOCK_DATABASE.steps.filter((s) => s.processId === processId)
    : MOCK_DATABASE.steps;
}

export function getMockStepsByAssignee(userId: string): Step[] {
  return MOCK_DATABASE.steps.filter((s) => {
    const ids = s.assigneeIds?.length ? s.assigneeIds : s.assigneeId ? [s.assigneeId] : [];
    return ids.includes(userId);
  });
}

export function getMockActiveStepsByAssignee(userId: string): Step[] {
  return getMockStepsByAssignee(userId).filter((step) => {
    if (
      step.status === 'completed' ||
      step.status === 'completed_with_caveat' ||
      step.status === 'blocked'
    ) {
      return false;
    }
    const process = getMockProcessById(step.processId);
    if (!process || process.status === 'cancelled' || process.status === 'completed') return false;
    return true;
  });
}

/** Horas de carga agrupadas por processo atribuído ao colaborador. */
export function getMockUserWorkloadByProcess(userId: string): UserProcessLoad[] {
  const activeSteps = getMockActiveStepsByAssignee(userId);
  const grouped = new Map<string, { hours: number; count: number }>();

  activeSteps.forEach((step) => {
    const current = grouped.get(step.processId) ?? { hours: 0, count: 0 };
    grouped.set(step.processId, {
      hours: current.hours + step.estimatedHours,
      count: current.count + 1,
    });
  });

  return Array.from(grouped.entries()).map(([processId, data]) => {
    const process = getMockProcessById(processId);
    const urgency = process?.urgency ?? 100;

    return {
      processId,
      processTitle: process?.title ?? processId,
      estimatedHours: Number(data.hours.toFixed(2)),
      weightedHours: calculateWeightedStepHours(data.hours, urgency),
      urgency,
      stepCount: data.count,
    };
  });
}

export function getMockIndividualRecords(userId: string): IndividualProcessRecord[] {
  return MOCK_DATABASE.individualRecords.filter((r) => r.userId === userId);
}

export function getMockAllIndividualRecords(): IndividualProcessRecord[] {
  return MOCK_DATABASE.individualRecords;
}

export function getMockFeedbackAuditRecords(userId: string): IndividualProcessRecord[] {
  return MOCK_DATABASE.individualRecords
    .filter((record) => record.userId === userId && record.feedbackId && !record.disregarded)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
}

export function getMockIndividualRecordsByCategory(
  userId: string,
): IndividualRecordsByCategory {
  const records = getMockIndividualRecords(userId);
  return {
    active: records.filter((r) => r.category === 'active'),
    reactive: records.filter((r) => r.category === 'reactive'),
    preventive: records.filter((r) => r.category === 'preventive'),
  };
}

export function getMockAverageEvaluationByCategory(
  userId: string,
): Record<TaskCategory, number> {
  const byCategory = getMockIndividualRecordsByCategory(userId);
  const average = (items: IndividualProcessRecord[]) =>
    items.length === 0
      ? 0
      : Number(
          (items.reduce((sum, r) => sum + r.evaluationScore, 0) / items.length).toFixed(1),
        );

  return {
    active: average(byCategory.active),
    reactive: average(byCategory.reactive),
    preventive: average(byCategory.preventive),
  };
}

export function getMockEfficiencyByCategory(userId: string): Record<TaskCategory, number> {
  return computeUserEfficiencyByCategory(userId);
}

function computeUserEfficiencyByCategory(userId: string): Record<TaskCategory, number> {
  const records = MOCK_DATABASE.individualRecords.filter(
    (record) => record.userId === userId && !record.disregarded,
  );
  const categoryAvgWeight = (category: TaskCategory) => {
    const weights = MOCK_DATABASE.individualRecords
      .filter((record) => record.category === category && !record.disregarded)
      .map((record) => record.estimatedHours);
    if (weights.length === 0) return 1;
    return weights.reduce((sum, weight) => sum + weight, 0) / weights.length;
  };

  const buildForCategory = (category: TaskCategory): number => {
    const categoryRecords = records.filter((record) => record.category === category);
    if (categoryRecords.length === 0) return 0;

    const raw = computeWeightedEfficiency(
      categoryRecords.map((record) => ({
        score: record.evaluationScore,
        weightHours: record.estimatedHours,
      })),
    );

    const userAvgWeight =
      categoryRecords.reduce((sum, record) => sum + record.estimatedHours, 0) /
      categoryRecords.length;

    return computeNormalizedEfficiency(raw, userAvgWeight, categoryAvgWeight(category));
  };

  return {
    active: buildForCategory('active'),
    reactive: buildForCategory('reactive'),
    preventive: buildForCategory('preventive'),
  };
}

export function toPublicUser(mockUser: MockUser): User {
  const { password: _password, ...user } = mockUser;
  return user;
}

export function getMockTeamAsUsers(organizationId?: string): User[] {
  return getMockEmployees(organizationId).map(toPublicUser);
}

/** Histórico mensal (eficiência por mês/colaborador) para análises do gestor. */
export function getMockMonthlyHistory() {
  return MOCK_DATABASE.monthlyHistory;
}

// ─── Mutações em memória (criação/edição de processos) ───────────────────────

const REFERENCE_DATE = new Date('2026-06-30');

function ensureMockDatabaseSeeded(): void {
  if (MOCK_DATABASE.processes.length > 0) return;

  MOCK_DATABASE.processes = hydrateProcesses(
    MOCK_DATABASE.steps.length > 0 ? MOCK_DATABASE.steps : MOCK_STEPS,
  );
  if (MOCK_DATABASE.steps.length === 0) {
    MOCK_DATABASE.steps = [...MOCK_STEPS];
  }
  rehydrateDatabase();
}

function rehydrateDatabase(): void {
  const steps = MOCK_DATABASE.steps;
  const referenceDate = REFERENCE_DATE;
  MOCK_DATABASE.processes = MOCK_DATABASE.processes.map((process) => {
    const processSteps = steps.filter((s) => s.processId === process.id);
    const totalEstimatedHours = calculateProcessEstimatedHours(processSteps);
    const effectiveDeadline = resolveProcessDeadline(process, referenceDate);
    const urgency = isProcessInWorkload(process)
      ? calculateProcessUrgency({
          deadline: effectiveDeadline,
          steps: processSteps,
          referenceDate,
        })
      : 0;
    return { ...process, createdBy: process.createdBy ?? process.managerId, urgency, totalEstimatedHours };
  });

  const urgencyMap = Object.fromEntries(
    MOCK_DATABASE.processes.map((p) => [p.id, p.urgency]),
  );
  MOCK_DATABASE.users = MOCK_DATABASE.users.map((user) => ({
    ...user,
    currentLoadHours: calculateUserLoadHours(
      steps.filter((step) => {
        const process = MOCK_DATABASE.processes.find((p) => p.id === step.processId);
        return process ? isProcessInWorkload(process) : false;
      }),
      user.id,
      urgencyMap,
    ),
  }));
}

function buildStepWeightForProcess(step: Step, process: Process, allProcessSteps: Step[]): number {
  const processRemainingHours = allProcessSteps
    .filter((s) => s.status !== 'completed')
    .reduce((sum, s) => sum + s.estimatedHours, 0);

  return calculateStepWeight({
    estimatedHours: step.estimatedHours,
    status: step.status,
    processDeadline: resolveProcessDeadline(process),
    processRemainingHours,
  });
}

function normalizeStepAssignees(step: Step): Step {
  const ids = step.assigneeIds?.length
    ? [...new Set(step.assigneeIds)]
    : step.assigneeId
      ? [step.assigneeId]
      : [];

  return {
    ...step,
    assigneeIds: ids.length > 0 ? ids : undefined,
    assigneeId: ids[0],
    status:
      ids.length > 0 && step.status === 'pending'
        ? 'assigned'
        : ids.length === 0 && step.status === 'assigned'
          ? 'pending'
          : step.status,
  };
}

export function applyPersistedDatabase(snapshot: MockDatabase): void {
  MOCK_DATABASE.organizations = snapshot.organizations;
  MOCK_DATABASE.invites = snapshot.invites;
  MOCK_DATABASE.users = snapshot.users;
  MOCK_DATABASE.processes = snapshot.processes;
  MOCK_DATABASE.steps = snapshot.steps;
  MOCK_DATABASE.assignments = snapshot.assignments;
  MOCK_DATABASE.individualRecords = snapshot.individualRecords;
  MOCK_DATABASE.taskPerformances = snapshot.taskPerformances;
  MOCK_DATABASE.managerEvaluations = snapshot.managerEvaluations;
  MOCK_DATABASE.monthlyHistory = snapshot.monthlyHistory;
  MOCK_DATABASE.comments = snapshot.comments;
  MOCK_DATABASE.feedbacks = snapshot.feedbacks;
  MOCK_DATABASE.conflictNotifications = snapshot.conflictNotifications;
  MOCK_DATABASE.notifications = snapshot.notifications;
  MOCK_DATABASE.inheritedProblems = snapshot.inheritedProblems;
  MOCK_DATABASE.activityFeedbacks = snapshot.activityFeedbacks;
  MOCK_DATABASE.deletionConsents = snapshot.deletionConsents;
  MOCK_DATABASE.overloadConsents = snapshot.overloadConsents;
  MOCK_DATABASE.managementReviewTopics = snapshot.managementReviewTopics;
  MOCK_DATABASE.managementReviewSettings = snapshot.managementReviewSettings;
  MOCK_DATABASE.managementReviewCycles = snapshot.managementReviewCycles;
  MOCK_DATABASE.managementReviewResponses = snapshot.managementReviewResponses;
}

export function updateMockProcessFields(processId: string, patch: Partial<Process>): Process | undefined {
  const index = MOCK_DATABASE.processes.findIndex((process) => process.id === processId);
  if (index < 0) return undefined;
  MOCK_DATABASE.processes[index] = { ...MOCK_DATABASE.processes[index], ...patch };
  return MOCK_DATABASE.processes[index];
}

export function insertMockProcess(process: Process, steps: Step[]): Process {
  MOCK_DATABASE.processes.push(process);
  steps.forEach((step) => {
    MOCK_DATABASE.steps.push(
      normalizeStepAssignees({
        ...step,
        processId: process.id,
        weight: buildStepWeightForProcess(step, process, steps),
      }),
    );
  });
  rehydrateDatabase();
  return getMockProcessById(process.id)!;
}

export function replaceMockProcess(process: Process, steps: Step[]): Process {
  const index = MOCK_DATABASE.processes.findIndex((p) => p.id === process.id);
  if (index === -1) throw new Error('Processo não encontrado.');

  MOCK_DATABASE.processes[index] = process;

  const existingSteps = MOCK_DATABASE.steps.filter((s) => s.processId === process.id);
  const incomingIds = new Set(steps.map((s) => s.id));

  MOCK_DATABASE.steps = MOCK_DATABASE.steps.filter(
    (s) => s.processId !== process.id || incomingIds.has(s.id),
  );

  steps.forEach((step) => {
    const normalized = normalizeStepAssignees({
      ...step,
      processId: process.id,
      weight: buildStepWeightForProcess(step, process, steps),
    });

    const stepIndex = MOCK_DATABASE.steps.findIndex((s) => s.id === step.id);
    if (stepIndex >= 0) {
      MOCK_DATABASE.steps[stepIndex] = normalized;
    } else {
      MOCK_DATABASE.steps.push(normalized);
    }
  });

  const removedIds = existingSteps
    .filter((s) => !incomingIds.has(s.id))
    .map((s) => s.id);
  if (removedIds.length > 0) {
    MOCK_DATABASE.steps = MOCK_DATABASE.steps.filter((s) => !removedIds.includes(s.id));
  }

  rehydrateDatabase();
  return getMockProcessById(process.id)!;
}

export function updateMockStep(stepId: string, patch: Partial<Step>): Step {
  const index = MOCK_DATABASE.steps.findIndex((step) => step.id === stepId);
  if (index === -1) throw new Error('Etapa não encontrada.');
  MOCK_DATABASE.steps[index] = {
    ...MOCK_DATABASE.steps[index],
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  rehydrateDatabase();
  return MOCK_DATABASE.steps[index];
}

export function pushMockNotification(notification: AppNotification): void {
  MOCK_DATABASE.notifications = MOCK_DATABASE.notifications.filter((item) => item.id !== notification.id);
  MOCK_DATABASE.notifications.unshift(notification);
}

function uniqueNotifications(list: AppNotification[]): AppNotification[] {
  const seen = new Set<string>();
  let changed = false;
  const unique = list.map((notification, index) => {
    if (!seen.has(notification.id)) {
      seen.add(notification.id);
      return notification;
    }
    changed = true;
    let nextId = `${notification.id}-${index}`;
    while (seen.has(nextId)) nextId = `${nextId}-dup`;
    seen.add(nextId);
    return { ...notification, id: nextId };
  });
  return changed ? unique : list;
}

export function sanitizeMockNotifications(): void {
  MOCK_DATABASE.notifications = uniqueNotifications(MOCK_DATABASE.notifications);
}

export function getMockNotifications(userId?: string): AppNotification[] {
  sanitizeMockNotifications();
  const list = MOCK_DATABASE.notifications;
  if (!userId) return list;
  return list.filter((notification) => notification.recipientId === userId);
}

export function markAllMockNotificationsRead(userId?: string): AppNotification[] {
  MOCK_DATABASE.notifications = MOCK_DATABASE.notifications.map((notification) =>
    userId && notification.recipientId !== userId ? notification : { ...notification, read: true },
  );
  return getMockNotifications(userId);
}

export function dismissMockNotification(id: string, userId?: string): AppNotification[] {
  MOCK_DATABASE.notifications = MOCK_DATABASE.notifications.filter((notification) => {
    if (notification.id !== id) return true;
    if (userId && notification.recipientId !== userId) return true;
    return false;
  });
  return getMockNotifications(userId);
}

export function clearMockNotificationsForUser(userId: string): AppNotification[] {
  MOCK_DATABASE.notifications = MOCK_DATABASE.notifications.filter(
    (notification) => notification.recipientId !== userId,
  );
  return [];
}

export function getMockInheritedProblems(processId?: string) {
  return processId
    ? MOCK_DATABASE.inheritedProblems.filter((claim) => claim.processId === processId)
    : MOCK_DATABASE.inheritedProblems;
}

export function getMockPendingInheritedProblems() {
  return MOCK_DATABASE.inheritedProblems.filter((claim) => claim.status === 'pending');
}

export function addMockInheritedProblem(claim: InheritedProblemClaim): InheritedProblemClaim {
  MOCK_DATABASE.inheritedProblems.push(claim);
  return claim;
}

export function resolveMockInheritedProblem(
  claimId: string,
  decision: 'confirmed' | 'rejected',
  managerId: string,
  managerNote?: string,
): InheritedProblemClaim {
  const index = MOCK_DATABASE.inheritedProblems.findIndex((claim) => claim.id === claimId);
  if (index === -1) throw new Error('Registro de impedimento não encontrado.');
  const updated: InheritedProblemClaim = {
    ...MOCK_DATABASE.inheritedProblems[index],
    status: decision,
    resolvedBy: managerId,
    resolvedAt: new Date().toISOString(),
    managerNote,
  };
  MOCK_DATABASE.inheritedProblems[index] = updated;

  const stepIndex = MOCK_DATABASE.steps.findIndex((step) => step.id === updated.stepId);
  if (stepIndex >= 0 && decision === 'rejected') {
    MOCK_DATABASE.steps[stepIndex] = {
      ...MOCK_DATABASE.steps[stepIndex],
      status: 'completed',
      updatedAt: new Date().toISOString(),
    };
  }
  if (stepIndex >= 0 && decision === 'confirmed') {
    MOCK_DATABASE.steps[stepIndex] = {
      ...MOCK_DATABASE.steps[stepIndex],
      status: 'completed',
      updatedAt: new Date().toISOString(),
    };
  }

  rehydrateDatabase();
  return updated;
}

export function addMockActivityFeedback(feedback: ActivityFeedback): ActivityFeedback {
  MOCK_DATABASE.activityFeedbacks.push(feedback);
  applyActivityFeedbackToMetrics(feedback);
  return feedback;
}

function applyActivityFeedbackToMetrics(feedback: ActivityFeedback): void {
  const process = getMockProcessWithSteps(feedback.processId);
  if (!process) return;

  feedback.derivedStepScores.forEach((derived) => {
    const step = process.steps.find((item) => item.id === derived.stepId);
    if (!step) return;

    derived.assigneeIds.forEach((userId) => {
      const assignee = MOCK_DATABASE.users.find((user) => user.id === userId);
      if (!assignee || !canReceiveActivityEvaluation(assignee)) return;
      if (derived.weightHours <= 0) return;
      const recordId = `rec-fb-${feedback.id}-${derived.stepId}-${userId}`;
      if (MOCK_DATABASE.individualRecords.some((record) => record.id === recordId)) return;

      MOCK_DATABASE.individualRecords.push({
        id: recordId,
        userId,
        processId: feedback.processId,
        stepId: derived.stepId,
        category: feedback.category,
        title: step.title,
        estimatedHours: derived.weightHours,
        actualHours: step.actualHours ?? derived.weightHours,
        evaluationScore: derived.score,
        completedAt: feedback.createdAt,
        feedbackImpact: derived.impact,
        feedbackComment: derived.comment,
        feedbackTimeFactor: derived.timeFactor,
        feedbackId: feedback.id,
      });

      MOCK_DATABASE.taskPerformances.push({
        id: `perf-${recordId}`,
        assignmentId: `assign-fb-${recordId}`,
        userId,
        category: feedback.category,
        estimatedHours: derived.weightHours,
        actualHours: step.actualHours ?? derived.weightHours,
        efficiency: Number((derived.score * 10).toFixed(1)),
        completedAt: feedback.createdAt,
      });
    });
  });

  refreshMonthlyHistoryProfiles();
}

function refreshMonthlyHistoryProfiles(): void {
  const employeeIds = MOCK_DATABASE.users
    .filter((user) => user.role === 'employee')
    .map((user) => user.id);
  MOCK_DATABASE.monthlyHistory = buildMonthlyHistoryFromRecords(
    MOCK_DATABASE.individualRecords.filter((record) => !record.disregarded),
    employeeIds,
  );
}

export function getMockActivityFeedbacks(processId?: string) {
  return processId
    ? MOCK_DATABASE.activityFeedbacks.filter((item) => item.processId === processId)
    : MOCK_DATABASE.activityFeedbacks;
}

export function getProcessesAwaitingFeedback(organizationId: string) {
  expireDeletionConsents();
  return MOCK_DATABASE.processes.filter((process) => {
    if (process.organizationId !== organizationId) return false;
    if (MOCK_DATABASE.activityFeedbacks.some((feedback) => feedback.processId === process.id)) {
      return false;
    }
    if (process.status === 'completed') return true;
    if (process.status === 'cancelled' && process.deletionMode === 'evaluate') return true;
    if (process.status === 'cancelled' && process.deletionMode === 'disregard') {
      return MOCK_DATABASE.deletionConsents.some(
        (consent) =>
          consent.processId === process.id && consent.decision === 'request_evaluation',
      );
    }
    return false;
  });
}

export function expireDeletionConsents(now = new Date()): void {
  MOCK_DATABASE.deletionConsents = MOCK_DATABASE.deletionConsents.map((consent) => {
    if (consent.decision !== 'pending') return consent;
    if (new Date(consent.deadline).getTime() > now.getTime()) return consent;
    return {
      ...consent,
      decision: 'agree_disregard',
      respondedAt: consent.deadline,
    };
  });
}

export function getMockDeletionConsentsForUser(userId: string): ProcessDeletionConsent[] {
  expireDeletionConsents();
  return MOCK_DATABASE.deletionConsents.filter((consent) => consent.userId === userId);
}

export function getMockDeletionConsentsForProcess(processId: string): ProcessDeletionConsent[] {
  expireDeletionConsents();
  return MOCK_DATABASE.deletionConsents.filter((consent) => consent.processId === processId);
}

export function markProcessRecordsDisregarded(processId: string, disregarded: boolean): void {
  MOCK_DATABASE.individualRecords = MOCK_DATABASE.individualRecords.map((record) =>
    record.processId === processId ? { ...record, disregarded } : record,
  );
  refreshMonthlyHistoryProfiles();
}

export function deleteMockProcess(
  processId: string,
  mode: ProcessDeletionMode,
  now = new Date(),
): Process {
  const index = MOCK_DATABASE.processes.findIndex((process) => process.id === processId);
  if (index === -1) throw new Error('Processo não encontrado.');

  const process = MOCK_DATABASE.processes[index];
  const restoreUntil = computeRestoreUntil(now);
  const nowIso = now.toISOString();

  MOCK_DATABASE.processes[index] = {
    ...process,
    status: 'cancelled',
    deletedAt: nowIso,
    restoreUntil,
    deletionMode: mode,
    statusBeforeDeletion: process.status,
    activationStatusBeforeDeletion: process.activationStatus,
    updatedAt: nowIso,
  };

  MOCK_DATABASE.deletionConsents = MOCK_DATABASE.deletionConsents.filter(
    (consent) => consent.processId !== processId,
  );

  if (mode === 'disregard') {
    markProcessRecordsDisregarded(processId, true);
    const steps = MOCK_DATABASE.steps.filter((step) => step.processId === processId);
    uniqueAssigneesOfCompletedSteps(steps).forEach((userId) => {
      const assignee = MOCK_DATABASE.users.find((user) => user.id === userId);
      if (!assignee || !canReceiveActivityEvaluation(assignee)) return;
      MOCK_DATABASE.deletionConsents.push({
        id: `consent-${processId}-${userId}-${now.getTime()}`,
        processId,
        userId,
        decision: 'pending',
        deadline: restoreUntil,
        createdAt: nowIso,
      });
    });
  }

  rehydrateDatabase();
  return MOCK_DATABASE.processes[index];
}

export function restoreMockProcess(processId: string): Process {
  const index = MOCK_DATABASE.processes.findIndex((process) => process.id === processId);
  if (index === -1) throw new Error('Processo não encontrado.');

  const process = MOCK_DATABASE.processes[index];
  if (!isPendingDeletion(process)) {
    throw new Error('O prazo para restaurar este processo já encerrou.');
  }

  MOCK_DATABASE.processes[index] = {
    ...process,
    status: process.statusBeforeDeletion ?? 'in_progress',
    activationStatus: process.activationStatusBeforeDeletion ?? 'active',
    deletedAt: undefined,
    restoreUntil: undefined,
    deletionMode: undefined,
    statusBeforeDeletion: undefined,
    activationStatusBeforeDeletion: undefined,
    updatedAt: new Date().toISOString(),
  };

  MOCK_DATABASE.deletionConsents = MOCK_DATABASE.deletionConsents.filter(
    (consent) => consent.processId !== processId,
  );
  markProcessRecordsDisregarded(processId, false);
  rehydrateDatabase();
  return MOCK_DATABASE.processes[index];
}

export function respondMockDeletionConsent(
  consentId: string,
  userId: string,
  decision: 'request_evaluation' | 'agree_disregard',
): ProcessDeletionConsent {
  expireDeletionConsents();
  const index = MOCK_DATABASE.deletionConsents.findIndex((consent) => consent.id === consentId);
  if (index === -1) throw new Error('Solicitação não encontrada.');

  const consent = MOCK_DATABASE.deletionConsents[index];
  if (consent.userId !== userId) throw new Error('Esta solicitação não pertence a você.');
  const process = MOCK_DATABASE.processes.find((item) => item.id === consent.processId);
  if (!process || !process.deletedAt || process.status !== 'cancelled') {
    throw new Error('Este processo foi restaurado pelo gestor.');
  }
  if (consent.decision !== 'pending') throw new Error('Você já respondeu esta solicitação.');
  if (!isRestoreWindowOpen(consent.deadline)) {
    throw new Error('O prazo de 7 dias já encerrou. A desconsideração foi aplicada automaticamente.');
  }

  MOCK_DATABASE.deletionConsents[index] = {
    ...consent,
    decision,
    respondedAt: new Date().toISOString(),
  };

  if (decision === 'request_evaluation') {
    markProcessRecordsDisregarded(consent.processId, false);
  }

  return MOCK_DATABASE.deletionConsents[index];
}

export function listPendingOverloadConsentsForUser(userId: string): OverloadAssignmentConsent[] {
  return MOCK_DATABASE.overloadConsents.filter(
    (consent) => consent.userId === userId && consent.decision === 'pending',
  );
}

export function listOverloadConsentsForUser(userId: string): OverloadAssignmentConsent[] {
  return MOCK_DATABASE.overloadConsents.filter((consent) => consent.userId === userId);
}

export function findPendingOverloadConsent(
  userId: string,
  stepId: string,
): OverloadAssignmentConsent | undefined {
  return MOCK_DATABASE.overloadConsents.find(
    (consent) =>
      consent.userId === userId && consent.stepId === stepId && consent.decision === 'pending',
  );
}

export function upsertMockOverloadConsent(consent: OverloadAssignmentConsent): OverloadAssignmentConsent {
  const existingIndex = MOCK_DATABASE.overloadConsents.findIndex(
    (item) =>
      item.processId === consent.processId &&
      item.stepId === consent.stepId &&
      item.userId === consent.userId &&
      item.decision === 'pending',
  );
  if (existingIndex >= 0) {
    MOCK_DATABASE.overloadConsents[existingIndex] = {
      ...MOCK_DATABASE.overloadConsents[existingIndex],
      projectedPercentage: consent.projectedPercentage,
      requestedBy: consent.requestedBy,
    };
    return MOCK_DATABASE.overloadConsents[existingIndex];
  }
  MOCK_DATABASE.overloadConsents.push(consent);
  return consent;
}

export function cancelPendingOverloadConsent(processId: string, stepId: string, userId: string): void {
  MOCK_DATABASE.overloadConsents = MOCK_DATABASE.overloadConsents.filter((consent) => {
    if (consent.decision !== 'pending') return true;
    return !(consent.processId === processId && consent.stepId === stepId && consent.userId === userId);
  });
}

export function respondMockOverloadConsent(
  consentId: string,
  userId: string,
  decision: 'accepted' | 'declined',
  message: string,
): OverloadAssignmentConsent {
  const index = MOCK_DATABASE.overloadConsents.findIndex((consent) => consent.id === consentId);
  if (index < 0) throw new Error('Solicitação não encontrada.');
  const consent = MOCK_DATABASE.overloadConsents[index];
  if (consent.userId !== userId) throw new Error('Esta solicitação não pertence a você.');
  if (consent.decision !== 'pending') throw new Error('Você já respondeu esta solicitação.');

  MOCK_DATABASE.overloadConsents[index] = {
    ...consent,
    decision,
    message,
    respondedAt: new Date().toISOString(),
  };

  if (decision === 'declined') {
    const stepIndex = MOCK_DATABASE.steps.findIndex((step) => step.id === consent.stepId);
    if (stepIndex >= 0) {
      const step = MOCK_DATABASE.steps[stepIndex];
      const remaining = getStepAssigneeIds(step).filter((id) => id !== userId);
      MOCK_DATABASE.steps[stepIndex] = {
        ...step,
        assigneeIds: remaining.length > 0 ? remaining : undefined,
        assigneeId: remaining[0],
        status: remaining.length > 0 ? step.status : 'pending',
        updatedAt: new Date().toISOString(),
      };
    }
    rehydrateDatabase();
  }

  return MOCK_DATABASE.overloadConsents[index];
}

export function insertMockOrganization(organization: Organization): Organization {
  MOCK_DATABASE.organizations.push(organization);
  return organization;
}

export function replaceMockOrganization(organization: Organization): Organization {
  const index = MOCK_DATABASE.organizations.findIndex((item) => item.id === organization.id);
  if (index === -1) throw new Error('Organização não encontrada.');
  MOCK_DATABASE.organizations[index] = organization;
  return organization;
}

export function insertMockUser(user: MockUser): MockUser {
  MOCK_DATABASE.users.push(user);
  return user;
}

export function replaceMockUser(user: MockUser): MockUser {
  const index = MOCK_DATABASE.users.findIndex((item) => item.id === user.id);
  if (index === -1) throw new Error('Usuário não encontrado.');
  MOCK_DATABASE.users[index] = user;
  return user;
}

export function getMockInvitesByOrganization(organizationId: string): OrganizationInvite[] {
  return MOCK_DATABASE.invites.filter((invite) => invite.organizationId === organizationId);
}

export function getMockInviteById(id: string): OrganizationInvite | undefined {
  return MOCK_DATABASE.invites.find((invite) => invite.id === id);
}

export function insertMockInvite(invite: OrganizationInvite): OrganizationInvite {
  MOCK_DATABASE.invites.push(invite);
  return invite;
}

export function replaceMockInvite(invite: OrganizationInvite): OrganizationInvite {
  const index = MOCK_DATABASE.invites.findIndex((item) => item.id === invite.id);
  if (index === -1) throw new Error('Convite não encontrado.');
  MOCK_DATABASE.invites[index] = invite;
  return invite;
}

export function listManagementReviewTopics(managerId: string): ManagementReviewTopic[] {
  return MOCK_DATABASE.managementReviewTopics
    .filter((topic) => topic.managerId === managerId)
    .sort((a, b) => {
      if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
      return a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt);
    });
}

export function insertManagementReviewTopic(topic: ManagementReviewTopic): ManagementReviewTopic {
  MOCK_DATABASE.managementReviewTopics.push(topic);
  return topic;
}

export function replaceManagementReviewTopic(topic: ManagementReviewTopic): ManagementReviewTopic {
  const index = MOCK_DATABASE.managementReviewTopics.findIndex((item) => item.id === topic.id);
  if (index === -1) throw new Error('Tópico não encontrado.');
  MOCK_DATABASE.managementReviewTopics[index] = topic;
  return topic;
}

export function removeManagementReviewTopic(id: string): void {
  MOCK_DATABASE.managementReviewTopics = MOCK_DATABASE.managementReviewTopics.filter(
    (topic) => topic.id !== id,
  );
}

export function findManagementReviewSettings(managerId: string): ManagementReviewSettings | undefined {
  return MOCK_DATABASE.managementReviewSettings.find((item) => item.managerId === managerId);
}

export function upsertManagementReviewSettings(
  settings: ManagementReviewSettings,
): ManagementReviewSettings {
  const index = MOCK_DATABASE.managementReviewSettings.findIndex(
    (item) => item.managerId === settings.managerId,
  );
  if (index === -1) {
    MOCK_DATABASE.managementReviewSettings.push(settings);
    return settings;
  }
  MOCK_DATABASE.managementReviewSettings[index] = settings;
  return settings;
}

export function listManagementReviewCycles(managerId: string): ManagementReviewCycle[] {
  return MOCK_DATABASE.managementReviewCycles
    .filter((cycle) => cycle.managerId === managerId)
    .sort((a, b) => b.openedAt.localeCompare(a.openedAt));
}

export function listManagementReviewCyclesByOrganization(
  organizationId: string,
): ManagementReviewCycle[] {
  return MOCK_DATABASE.managementReviewCycles.filter(
    (cycle) => cycle.organizationId === organizationId,
  );
}

export function findManagementReviewCycle(id: string): ManagementReviewCycle | undefined {
  return MOCK_DATABASE.managementReviewCycles.find((cycle) => cycle.id === id);
}

export function insertManagementReviewCycle(cycle: ManagementReviewCycle): ManagementReviewCycle {
  MOCK_DATABASE.managementReviewCycles.push(cycle);
  return cycle;
}

export function replaceManagementReviewCycle(cycle: ManagementReviewCycle): ManagementReviewCycle {
  const index = MOCK_DATABASE.managementReviewCycles.findIndex((item) => item.id === cycle.id);
  if (index === -1) throw new Error('Ciclo de avaliação não encontrado.');
  MOCK_DATABASE.managementReviewCycles[index] = cycle;
  return cycle;
}

export function listManagementReviewResponses(cycleId: string): ManagementReviewResponse[] {
  return MOCK_DATABASE.managementReviewResponses.filter((item) => item.cycleId === cycleId);
}

export function listManagementReviewResponsesForManager(managerId: string): ManagementReviewResponse[] {
  const cycleIds = new Set(
    MOCK_DATABASE.managementReviewCycles
      .filter((cycle) => cycle.managerId === managerId)
      .map((cycle) => cycle.id),
  );
  return MOCK_DATABASE.managementReviewResponses.filter((item) => cycleIds.has(item.cycleId));
}

export function findManagementReviewResponse(
  cycleId: string,
  respondentId: string,
): ManagementReviewResponse | undefined {
  return MOCK_DATABASE.managementReviewResponses.find(
    (item) => item.cycleId === cycleId && item.respondentId === respondentId,
  );
}

export function insertManagementReviewResponse(
  response: ManagementReviewResponse,
): ManagementReviewResponse {
  MOCK_DATABASE.managementReviewResponses.push(response);
  return response;
}

export {
  calculateProcessEstimatedHours,
  calculateProcessProgress,
  calculateProcessUrgency,
  calculateUserLoadHours,
  calculateWeightedStepHours,
  MOCK_NOTIFICATIONS,
};
