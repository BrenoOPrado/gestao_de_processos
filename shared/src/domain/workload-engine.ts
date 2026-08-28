import {
  OVERLOAD_BLOCK_THRESHOLD,
  OVERLOAD_WARNING_THRESHOLD,
  TaskCategory,
  CapacityStatus,
  MIN_TASKS_FOR_PROFILE,
  WEEKLY_WORK_HOURS,
  Step,
} from '../types';
import { isUserAssignedToStep, getStepHoursPerAssignee, hasStepTimeEstimate } from './step-assignees';
import { parseDate } from './date-format';

export interface StepWeightInput {
  estimatedHours: number;
  status: string;
  processDeadline?: string;
  processRemainingHours: number;
  referenceDate?: Date;
  hasTimeEstimate?: boolean;
}

export interface ProcessUrgencyInput {
  deadline?: string;
  steps: Array<{ estimatedHours: number; status: string; hasTimeEstimate?: boolean }>;
  referenceDate?: Date;
}

export interface UserLoadStepInput {
  assigneeId?: string;
  assigneeIds?: string[];
  estimatedHours: number;
  status: string;
  processId: string;
}

export interface CapacityInput {
  currentLoadHours: number;
  maxCapacityHours: number;
}

export interface AssignmentValidation {
  allowed: boolean;
  requiresConsent: boolean;
  projectedLoadHours: number;
  projectedPercentage: number;
  reason?: string;
}

const ACTIVE_STEP_STATUSES = new Set(['pending', 'assigned', 'in_progress']);

function isActiveStep(status: string): boolean {
  return status !== 'completed' && status !== 'cancelled' && status !== 'blocked';
}

/**
 * Horas disponíveis até o prazo, assumindo 40h de trabalho por semana.
 */
export function calculateAvailableHoursUntilDeadline(
  deadline: string,
  referenceDate = new Date(),
): number {
  const deadlineDate = parseDate(deadline);
  if (!deadlineDate) return WEEKLY_WORK_HOURS;

  const msRemaining = deadlineDate.getTime() - referenceDate.getTime();
  const daysRemaining = Math.max(msRemaining / (1000 * 60 * 60 * 24), 1);
  const weeksRemaining = daysRemaining / 7;
  return Number((weeksRemaining * WEEKLY_WORK_HOURS).toFixed(2));
}

/**
 * Razão entre horas restantes e horas disponíveis até o prazo.
 * Valor > 1 indica que o processo não cabe no prazo com 40h/semana.
 */
export function calculateProcessUrgencyRatio(
  remainingHours: number,
  availableHours: number,
): number {
  if (remainingHours <= 0) return 0;
  if (availableHours <= 0) return Number.POSITIVE_INFINITY;
  return remainingHours / availableHours;
}

function sumRemainingHours(
  steps: Array<{ estimatedHours: number; status: string; hasTimeEstimate?: boolean }>,
): number {
  return steps
    .filter((step) => isActiveStep(step.status) && hasStepTimeEstimate(step))
    .reduce((total, step) => total + step.estimatedHours, 0);
}

/**
 * Urgência do processo (%) = (horas restantes ÷ horas disponíveis até o prazo) × 100.
 */
export function calculateProcessUrgency(input: ProcessUrgencyInput): number {
  const remainingHours = sumRemainingHours(input.steps);
  if (remainingHours === 0) return 0;
  if (!input.deadline?.trim()) return 0;

  const availableHours = calculateAvailableHoursUntilDeadline(
    input.deadline,
    input.referenceDate,
  );
  const ratio = calculateProcessUrgencyRatio(remainingHours, availableHours);
  return Number((ratio * 100).toFixed(2));
}

/** @deprecated Use calculateProcessUrgency */
export const calculateProcessWeight = calculateProcessUrgency;

/**
 * Peso da etapa = (horas da etapa ÷ horas disponíveis até o prazo do processo) × 100.
 * Etapas concluídas têm peso zero.
 */
export function calculateStepWeight(input: StepWeightInput): number {
  if (!hasStepTimeEstimate(input) || !isActiveStep(input.status) || input.processRemainingHours <= 0) return 0;
  if (!input.processDeadline?.trim()) return 0;

  const availableHours = calculateAvailableHoursUntilDeadline(
    input.processDeadline,
    input.referenceDate,
  );
  if (availableHours <= 0) return 0;

  return Number(((input.estimatedHours / availableHours) * 100).toFixed(2));
}

/** Soma dos tempos estimados de todas as etapas do processo. */
export function calculateProcessEstimatedHours(
  steps: Array<{ estimatedHours: number; hasTimeEstimate?: boolean }>,
): number {
  return Number(
    steps
      .filter((step) => hasStepTimeEstimate(step))
      .reduce((total, step) => total + step.estimatedHours, 0)
      .toFixed(2),
  );
}

/** Progresso do processo = etapas concluídas / total de etapas (0–100). */
export function calculateProcessProgress(
  steps: Array<{ status: string }>,
): number {
  if (steps.length === 0) return 0;
  const completed = steps.filter(
    (step) => step.status === 'completed' || step.status === 'completed_with_caveat',
  ).length;
  return Math.round((completed / steps.length) * 100);
}

/**
 * Horas efetivas de uma etapa considerando a urgência do processo.
 * Urgência alta amplifica a carga percebida (ex.: 120% → 10h contam como 12h).
 */
export function calculateWeightedStepHours(
  estimatedHours: number,
  processUrgency: number,
): number {
  const factor = processUrgency / 100;
  return Number((estimatedHours * factor).toFixed(2));
}

/**
 * Carga efetiva do colaborador = soma das horas das etapas ativas,
 * ponderadas pela urgência de cada processo.
 */
export function calculateUserLoadHours(
  steps: UserLoadStepInput[],
  userId: string,
  processUrgencyById: Record<string, number>,
): number {
  return Number(
    steps
      .filter(
        (step) =>
          isUserAssignedToStep(step as Step, userId) && ACTIVE_STEP_STATUSES.has(step.status),
      )
      .reduce((total, step) => {
        const urgency = processUrgencyById[step.processId] ?? 0;
        const hoursEach = getStepHoursPerAssignee(step as Step);
        return total + calculateWeightedStepHours(hoursEach, urgency);
      }, 0)
      .toFixed(2),
  );
}

export function calculateCapacityPercentage(
  currentLoadHours: number,
  maxCapacityHours: number,
): number {
  if (maxCapacityHours <= 0) return 100;
  return Math.min(Math.round((currentLoadHours / maxCapacityHours) * 100), 150);
}

export function getCapacityStatus(percentage: number): CapacityStatus {
  if (percentage >= OVERLOAD_BLOCK_THRESHOLD) return 'overloaded';
  if (percentage >= OVERLOAD_WARNING_THRESHOLD) return 'warning';
  return 'available';
}

export function validateAssignment(
  capacity: CapacityInput,
  additionalWeightedHours: number,
): AssignmentValidation {
  const projectedLoadHours = capacity.currentLoadHours + additionalWeightedHours;
  const projectedPercentage = calculateCapacityPercentage(
    projectedLoadHours,
    capacity.maxCapacityHours,
  );
  const requiresConsent = projectedPercentage >= OVERLOAD_BLOCK_THRESHOLD;

  return {
    allowed: true,
    requiresConsent,
    projectedLoadHours,
    projectedPercentage,
    reason: requiresConsent
      ? `Capacidade em ${projectedPercentage}% (com urgência). O colaborador precisa aceitar ou recusar, com uma mensagem.`
      : undefined,
  };
}

/**
 * Eficiência = (tempo estimado / tempo real) × 100, limitado a 100%.
 */
export function calculateTaskEfficiency(estimatedHours: number, actualHours: number): number {
  if (actualHours <= 0) return 0;
  return Math.min(Math.round((estimatedHours / actualHours) * 100), 100);
}

export function aggregateEfficiencyByCategory(
  performances: Array<{ category: TaskCategory; efficiency: number }>,
): Record<TaskCategory, number> {
  const buckets: Record<TaskCategory, number[]> = {
    active: [],
    reactive: [],
    preventive: [],
  };

  performances.forEach((item) => {
    buckets[item.category].push(item.efficiency);
  });

  const average = (values: number[]) =>
    values.length === 0 ? 0 : Math.round(values.reduce((a, b) => a + b, 0) / values.length);

  return {
    active: average(buckets.active),
    reactive: average(buckets.reactive),
    preventive: average(buckets.preventive),
  };
}

export function isProfileAvailable(completedTasks: number): boolean {
  return completedTasks >= MIN_TASKS_FOR_PROFILE;
}

export function tasksRemainingForProfile(completedTasks: number): number {
  return Math.max(MIN_TASKS_FOR_PROFILE - completedTasks, 0);
}

export function suggestBestAssignee(
  candidates: Array<{
    userId: string;
    capacityPercentage: number;
    efficiencyByCategory: Record<TaskCategory, number>;
  }>,
  category: TaskCategory,
): string | null {
  const available = candidates.filter((c) => c.capacityPercentage < OVERLOAD_BLOCK_THRESHOLD);
  if (available.length === 0) return null;

  return available
    .sort((a, b) => {
      const effDiff = b.efficiencyByCategory[category] - a.efficiencyByCategory[category];
      if (effDiff !== 0) return effDiff;
      return a.capacityPercentage - b.capacityPercentage;
    })[0].userId;
}
