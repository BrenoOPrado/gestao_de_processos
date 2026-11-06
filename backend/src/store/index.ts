import { Process, Step, TaskCategory, User, AppNotification, InheritedProblemClaim, ActivityFeedback, TaskPerformance, ProcessDeletionConsent, OverloadAssignmentConsent, ProcessDeletionMode, Organization, OrganizationInvite, ManagementReviewTopic, ManagementReviewSettings, ManagementReviewCycle, ManagementReviewResponse, StepComment, ProxyCompletionConsent, ProxyCompletionDecision, MonthlyHistory, EfficiencyProfile, WEEKLY_WORK_HOURS, CapacityPeriod } from '@/types';
import {
  calculateProcessEstimatedHours,
  calculateProcessProgress,
  calculateProcessUrgency,
  calculateUserLoadHours,
  calculateWeightedStepHours,
  calculateStepWeight,
  isProfileAvailable,
  tasksRemainingForProfile,
  normalizeCapacityPeriod,
} from '@/domain/workload-engine';
import {
  IndividualProcessRecord,
  IndividualRecordsByCategory,
  MockDatabase,
  MockUser,
  ProcessWithSteps,
} from './types';
import { resolveProcessDeadline, isProcessInWorkload } from '@/domain/process-instance';
import { usesTimeEffortMetric } from '@/domain/effort-unit';
import { getStepAssigneeIds } from '@/domain/step-assignees';
import { hasAssigneeCompletedStep } from '@/domain/step-completion';
import { currentYearMonth, upsertCurrentMonthHistory } from '@/domain/monthly-history';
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

function resolveUserCapacity(user?: Pick<User, 'maxCapacityHours' | 'capacityPeriod'>): {
  hours: number;
  period: CapacityPeriod;
} {
  return {
    hours: user?.maxCapacityHours && user.maxCapacityHours > 0 ? user.maxCapacityHours : WEEKLY_WORK_HOURS,
    period: normalizeCapacityPeriod(user?.capacityPeriod),
  };
}

function resolveCapacityForSteps(steps: Step[]): { hours: number; period: CapacityPeriod } {
  const firstAssigneeId = steps.flatMap((step) => getStepAssigneeIds(step))[0];
  const user = firstAssigneeId
    ? MOCK_DATABASE.users.find((item) => item.id === firstAssigneeId)
    : undefined;
  return resolveUserCapacity(user);
}

function buildProcessWithSteps(process: Process, steps: Step[]): ProcessWithSteps {
  const processSteps = steps.filter((s) => s.processId === process.id);
  const progressPercentage = calculateProcessProgress(processSteps);
  const hasPendingAssignmentConsent = MOCK_DATABASE.overloadConsents.some(
    (consent) => consent.processId === process.id && consent.decision === 'pending',
  );

  return { ...process, steps: processSteps, progressPercentage, hasPendingAssignmentConsent };
}

/** Working set em memória, persistido no PostgreSQL. */
export const MOCK_DATABASE: MockDatabase = {
  organizations: [],
  invites: [],
  users: [],
  processes: [],
  steps: [],
  assignments: [],
  individualRecords: [],
  taskPerformances: [],
  monthlyHistory: [],
  stepComments: [],
  proxyCompletionConsents: [],
  notifications: [],
  inheritedProblems: [],
  activityFeedbacks: [],
  deletionConsents: [],
  overloadConsents: [],
  managementReviewTopics: [],
  managementReviewSettings: [],
  managementReviewCycles: [],
  managementReviewResponses: [],
};

// ─── Consultas (repositório em memória, persistido no PostgreSQL) ──────────────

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
    if (hasAssigneeCompletedStep(step, userId)) return false;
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
    const applyUrgency = usesTimeEffortMetric(
      MOCK_DATABASE.organizations.find((organization) => organization.id === process?.organizationId),
    );

    return {
      processId,
      processTitle: process?.title ?? processId,
      estimatedHours: Number(data.hours.toFixed(2)),
      weightedHours: calculateWeightedStepHours(data.hours, urgency, applyUrgency),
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

function monthEndIso(month: string): string {
  const [year, monthPart] = month.split('-');
  const lastDay = new Date(Number(year), Number(monthPart), 0).getDate();
  return `${month}-${String(lastDay).padStart(2, '0')}T23:59:59Z`;
}

function recordsUpToMonth(records: IndividualProcessRecord[], month: string): IndividualProcessRecord[] {
  return records.filter((record) => record.completedAt <= monthEndIso(month));
}

function efficiencyFromRecords(
  userId: string,
  records: IndividualProcessRecord[],
): Record<TaskCategory, number> {
  const userRecords = records.filter((record) => record.userId === userId);
  const categoryAvgWeight = (category: TaskCategory) => {
    const weights = records
      .filter((record) => record.category === category)
      .map((record) => record.estimatedHours);
    if (weights.length === 0) return 1;
    return weights.reduce((sum, weight) => sum + weight, 0) / weights.length;
  };
  const buildForCategory = (category: TaskCategory): number => {
    const categoryRecords = userRecords.filter((record) => record.category === category);
    if (categoryRecords.length === 0) return 0;
    const raw = computeWeightedEfficiency(
      categoryRecords.map((record) => ({
        score: record.evaluationScore,
        weightHours: record.estimatedHours,
      })),
    );
    const userAvgWeight =
      categoryRecords.reduce((sum, record) => sum + record.estimatedHours, 0) / categoryRecords.length;
    return computeNormalizedEfficiency(raw, userAvgWeight, categoryAvgWeight(category));
  };
  return {
    active: buildForCategory('active'),
    reactive: buildForCategory('reactive'),
    preventive: buildForCategory('preventive'),
  };
}

function buildMonthlyHistoryFromRecords(
  records: IndividualProcessRecord[],
  userIds: string[],
  months: readonly string[],
): MonthlyHistory[] {
  return userIds.flatMap((userId) =>
    months.map((month) => {
      const scoped = recordsUpToMonth(records, month).filter((record) => record.userId === userId);
      const byCategory = efficiencyFromRecords(userId, recordsUpToMonth(records, month));
      const profile: EfficiencyProfile = {
        userId,
        activeEfficiency: byCategory.active,
        reactiveEfficiency: byCategory.reactive,
        preventiveEfficiency: byCategory.preventive,
        totalCompletedTasks: scoped.length,
        isAvailable: isProfileAvailable(scoped.length),
        tasksRemaining: tasksRemainingForProfile(scoped.length),
        periodStart: month,
        periodEnd: month,
        updatedAt: monthEndIso(month),
      };
      return {
        id: `history-${userId}-${month}`,
        userId,
        month,
        completedSteps: scoped.map((record) => record.stepId),
        efficiencyProfile: profile,
        assignmentsCount: scoped.length,
        createdAt: monthEndIso(month),
      };
    }),
  );
}

function rehydrateDatabase(): void {
  const steps = MOCK_DATABASE.steps;
  const referenceDate = new Date();
  MOCK_DATABASE.processes = MOCK_DATABASE.processes.map((process) => {
    const processSteps = steps.filter((s) => s.processId === process.id);
    const totalEstimatedHours = calculateProcessEstimatedHours(processSteps);
    const effectiveDeadline = resolveProcessDeadline(process, referenceDate);
    const applyUrgency = usesTimeEffortMetric(
      MOCK_DATABASE.organizations.find((organization) => organization.id === process.organizationId),
    );
    const capacity = resolveCapacityForSteps(processSteps);
    const urgency =
      isProcessInWorkload(process) && applyUrgency
        ? calculateProcessUrgency({
            deadline: effectiveDeadline,
            steps: processSteps,
            referenceDate,
            capacityHours: capacity.hours,
            capacityPeriod: capacity.period,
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
      usesTimeEffortMetric(
        MOCK_DATABASE.organizations.find((organization) => organization.id === user.organizationId),
      ),
    ),
  }));
}

function buildStepWeightForProcess(step: Step, process: Process, allProcessSteps: Step[]): number {
  const processRemainingHours = allProcessSteps
    .filter((s) => s.status !== 'completed')
    .reduce((sum, s) => sum + s.estimatedHours, 0);
  const capacity = resolveCapacityForSteps([step]);

  return calculateStepWeight({
    estimatedHours: step.estimatedHours,
    status: step.status,
    processDeadline: resolveProcessDeadline(process),
    processRemainingHours,
    capacityHours: capacity.hours,
    capacityPeriod: capacity.period,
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
  MOCK_DATABASE.monthlyHistory = snapshot.monthlyHistory;
  MOCK_DATABASE.stepComments = snapshot.stepComments ?? [];
  MOCK_DATABASE.proxyCompletionConsents = snapshot.proxyCompletionConsents ?? [];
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
  touchMockProcess(MOCK_DATABASE.steps[index].processId);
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
      const disagreed = MOCK_DATABASE.proxyCompletionConsents.some(
        (consent) =>
          consent.processId === feedback.processId &&
          consent.stepId === derived.stepId &&
          consent.userId === userId &&
          consent.decision === 'disagreed',
      );
      if (disagreed) return;
      const recordId = `rec-fb-${feedback.id}-${derived.stepId}-${userId}`;
      if (MOCK_DATABASE.individualRecords.some((record) => record.id === recordId)) return;

      const completion = step.completions?.find((item) => item.userId === userId);

      MOCK_DATABASE.individualRecords.push({
        id: recordId,
        userId,
        processId: feedback.processId,
        stepId: derived.stepId,
        category: feedback.category,
        title: step.title,
        estimatedHours: derived.weightHours,
        actualHours: completion?.actualHours ?? step.actualHours ?? derived.weightHours,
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
  const month = currentYearMonth();
  const current = buildMonthlyHistoryFromRecords(
    MOCK_DATABASE.individualRecords.filter((record) => !record.disregarded),
    employeeIds,
    [month],
  );
  MOCK_DATABASE.monthlyHistory = upsertCurrentMonthHistory(MOCK_DATABASE.monthlyHistory, current, month);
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

export function touchMockProcess(processId: string): void {
  const index = MOCK_DATABASE.processes.findIndex((item) => item.id === processId);
  if (index < 0) return;
  MOCK_DATABASE.processes[index] = {
    ...MOCK_DATABASE.processes[index],
    updatedAt: new Date().toISOString(),
  };
}

export function listMockStepComments(processId: string, stepId: string): StepComment[] {
  return MOCK_DATABASE.stepComments
    .filter((item) => item.processId === processId && item.stepId === stepId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function addMockStepComment(comment: StepComment): StepComment {
  MOCK_DATABASE.stepComments.push(comment);
  return comment;
}

export function replaceMockStepComment(comment: StepComment): StepComment {
  const index = MOCK_DATABASE.stepComments.findIndex((item) => item.id === comment.id);
  if (index < 0) throw new Error('Comentário não encontrado.');
  MOCK_DATABASE.stepComments[index] = comment;
  return comment;
}

export function findMockStepComment(id: string): StepComment | undefined {
  return MOCK_DATABASE.stepComments.find((item) => item.id === id);
}

export function listPendingProxyConsentsForUser(userId: string): ProxyCompletionConsent[] {
  return MOCK_DATABASE.proxyCompletionConsents.filter(
    (item) => item.userId === userId && item.decision === 'pending',
  );
}

export function findMockProxyConsent(id: string): ProxyCompletionConsent | undefined {
  return MOCK_DATABASE.proxyCompletionConsents.find((item) => item.id === id);
}

export function addMockProxyConsent(consent: ProxyCompletionConsent): ProxyCompletionConsent {
  MOCK_DATABASE.proxyCompletionConsents.push(consent);
  return consent;
}

export function respondMockProxyConsent(
  consentId: string,
  userId: string,
  decision: Exclude<ProxyCompletionDecision, 'pending'>,
): ProxyCompletionConsent {
  const index = MOCK_DATABASE.proxyCompletionConsents.findIndex((item) => item.id === consentId);
  if (index < 0) throw new Error('Solicitação não encontrada.');
  const consent = MOCK_DATABASE.proxyCompletionConsents[index];
  if (consent.userId !== userId) throw new Error('Esta solicitação não pertence a você.');
  if (consent.decision !== 'pending') throw new Error('Você já respondeu esta solicitação.');

  MOCK_DATABASE.proxyCompletionConsents[index] = {
    ...consent,
    decision,
    respondedAt: new Date().toISOString(),
  };

  if (decision === 'disagreed') {
    MOCK_DATABASE.individualRecords = MOCK_DATABASE.individualRecords.map((record) =>
      record.processId === consent.processId && record.stepId === consent.stepId && record.userId === userId
        ? { ...record, disregarded: true }
        : record,
    );
    refreshMonthlyHistoryProfiles();
  }

  return MOCK_DATABASE.proxyCompletionConsents[index];
}

function processIdsForOrganization(organizationId: string): Set<string> {
  return new Set(
    MOCK_DATABASE.processes.filter((process) => process.organizationId === organizationId).map((process) => process.id),
  );
}

function purgeOrganization(organizationId: string): void {
  const processIds = processIdsForOrganization(organizationId);
  const userIds = new Set(
    MOCK_DATABASE.users.filter((user) => user.organizationId === organizationId).map((user) => user.id),
  );

  MOCK_DATABASE.organizations = MOCK_DATABASE.organizations.filter((item) => item.id !== organizationId);
  MOCK_DATABASE.invites = MOCK_DATABASE.invites.filter((item) => item.organizationId !== organizationId);
  MOCK_DATABASE.users = MOCK_DATABASE.users.filter((item) => item.organizationId !== organizationId);
  MOCK_DATABASE.processes = MOCK_DATABASE.processes.filter((item) => item.organizationId !== organizationId);
  MOCK_DATABASE.steps = MOCK_DATABASE.steps.filter((item) => !processIds.has(item.processId));
  MOCK_DATABASE.assignments = MOCK_DATABASE.assignments.filter((item) => !processIds.has(item.processId));
  MOCK_DATABASE.individualRecords = MOCK_DATABASE.individualRecords.filter((item) => !processIds.has(item.processId));
  MOCK_DATABASE.taskPerformances = MOCK_DATABASE.taskPerformances.filter((item) => !userIds.has(item.userId));
  MOCK_DATABASE.monthlyHistory = MOCK_DATABASE.monthlyHistory.filter((item) => !userIds.has(item.userId));
  MOCK_DATABASE.stepComments = MOCK_DATABASE.stepComments.filter((item) => !processIds.has(item.processId));
  MOCK_DATABASE.proxyCompletionConsents = MOCK_DATABASE.proxyCompletionConsents.filter(
    (item) => !userIds.has(item.userId),
  );
  MOCK_DATABASE.notifications = MOCK_DATABASE.notifications.filter((item) => !userIds.has(item.recipientId));
  MOCK_DATABASE.inheritedProblems = MOCK_DATABASE.inheritedProblems.filter((item) => !processIds.has(item.processId));
  MOCK_DATABASE.activityFeedbacks = MOCK_DATABASE.activityFeedbacks.filter((item) => !processIds.has(item.processId));
  MOCK_DATABASE.deletionConsents = MOCK_DATABASE.deletionConsents.filter((item) => !processIds.has(item.processId));
  MOCK_DATABASE.overloadConsents = MOCK_DATABASE.overloadConsents.filter((item) => !userIds.has(item.userId));
  MOCK_DATABASE.managementReviewTopics = MOCK_DATABASE.managementReviewTopics.filter(
    (item) => item.organizationId !== organizationId,
  );
  MOCK_DATABASE.managementReviewSettings = MOCK_DATABASE.managementReviewSettings.filter(
    (item) => item.organizationId !== organizationId,
  );
  MOCK_DATABASE.managementReviewCycles = MOCK_DATABASE.managementReviewCycles.filter(
    (item) => item.organizationId !== organizationId,
  );
  const cycleIds = new Set(
    MOCK_DATABASE.managementReviewCycles.map((cycle) => cycle.id),
  );
  MOCK_DATABASE.managementReviewResponses = MOCK_DATABASE.managementReviewResponses.filter((item) =>
    cycleIds.has(item.cycleId),
  );
}

function purgeUser(userId: string): void {
  const stored = MOCK_DATABASE.users.find((user) => user.id === userId);
  MOCK_DATABASE.users = MOCK_DATABASE.users.filter((user) => user.id !== userId);
  MOCK_DATABASE.notifications = MOCK_DATABASE.notifications.filter((item) => item.recipientId !== userId);
  MOCK_DATABASE.monthlyHistory = MOCK_DATABASE.monthlyHistory.filter((item) => item.userId !== userId);
  MOCK_DATABASE.individualRecords = MOCK_DATABASE.individualRecords.filter((item) => item.userId !== userId);
  MOCK_DATABASE.taskPerformances = MOCK_DATABASE.taskPerformances.filter((item) => item.userId !== userId);
  MOCK_DATABASE.stepComments = MOCK_DATABASE.stepComments.filter((item) => item.authorId !== userId);
  MOCK_DATABASE.proxyCompletionConsents = MOCK_DATABASE.proxyCompletionConsents.filter((item) => item.userId !== userId);
  MOCK_DATABASE.deletionConsents = MOCK_DATABASE.deletionConsents.filter((item) => item.userId !== userId);
  MOCK_DATABASE.overloadConsents = MOCK_DATABASE.overloadConsents.filter((item) => item.userId !== userId);
  MOCK_DATABASE.managementReviewResponses = MOCK_DATABASE.managementReviewResponses.filter(
    (item) => item.respondentId !== userId,
  );
  MOCK_DATABASE.managementReviewSettings = MOCK_DATABASE.managementReviewSettings.filter(
    (item) => item.managerId !== userId,
  );
  MOCK_DATABASE.managementReviewTopics = MOCK_DATABASE.managementReviewTopics.filter(
    (item) => item.managerId !== userId,
  );
  MOCK_DATABASE.managementReviewCycles = MOCK_DATABASE.managementReviewCycles.filter(
    (item) => item.managerId !== userId,
  );
  MOCK_DATABASE.assignments = MOCK_DATABASE.assignments.filter(
    (item) => item.assigneeId !== userId && item.assignedBy !== userId,
  );
  MOCK_DATABASE.inheritedProblems = MOCK_DATABASE.inheritedProblems.filter(
    (item) => item.reporterId !== userId && item.resolvedBy !== userId,
  );
  if (stored) {
    MOCK_DATABASE.invites = MOCK_DATABASE.invites.filter((item) => item.email !== stored.email);
  }
  MOCK_DATABASE.steps = MOCK_DATABASE.steps.map((step) => {
    const ids = getStepAssigneeIds(step).filter((id) => id !== userId);
    return {
      ...step,
      assigneeId: ids[0],
      assigneeIds: ids,
      completions: (step.completions ?? []).filter((item) => item.userId !== userId),
      completedBy: step.completedBy === userId ? undefined : step.completedBy,
    };
  });
}

export function previewMockAccountDeletion(userId: string): { deletesOrganization: boolean } {
  const user = MOCK_DATABASE.users.find((item) => item.id === userId);
  if (!user) throw new Error('Usuário não encontrado.');
  const org = MOCK_DATABASE.organizations.find((item) => item.id === user.organizationId);
  const orgUsers = MOCK_DATABASE.users.filter((item) => item.organizationId === user.organizationId);
  const otherManagers = orgUsers.filter((item) => item.id !== userId && item.role === 'manager');
  const others = orgUsers.filter((item) => item.id !== userId);
  const isCreator = org?.createdBy === userId;
  return { deletesOrganization: others.length === 0 || (isCreator && otherManagers.length === 0) };
}

export function deleteMockUserAccount(userId: string): { deletedOrganization: boolean } {
  const preview = previewMockAccountDeletion(userId);
  const user = MOCK_DATABASE.users.find((item) => item.id === userId);
  if (!user) throw new Error('Usuário não encontrado.');
  const org = MOCK_DATABASE.organizations.find((item) => item.id === user.organizationId);

  if (preview.deletesOrganization) {
    purgeOrganization(user.organizationId);
    return { deletedOrganization: true };
  }

  if (org?.createdBy === userId) {
    const successor = MOCK_DATABASE.users.find(
      (item) => item.organizationId === user.organizationId && item.id !== userId && item.role === 'manager',
    );
    if (successor) {
      replaceMockOrganization({ ...org, createdBy: successor.id });
    }
  }

  purgeUser(userId);
  rehydrateDatabase();
  return { deletedOrganization: false };
}

export {
  calculateProcessEstimatedHours,
  calculateProcessProgress,
  calculateProcessUrgency,
  calculateUserLoadHours,
  calculateWeightedStepHours,
};
