import {
  DELETION_RESTORE_DAYS,
  Process,
  ProcessDeletionMode,
  Step,
  StepStatus,
} from '../types';
import { getStepAssigneeIds } from './step-assignees';

export function isCompletedStepStatus(status: StepStatus): boolean {
  return status === 'completed' || status === 'completed_with_caveat';
}

/** Etapa já iniciada: entra na avaliação de exclusão (não iniciadas ficam de fora). */
export function isStartedStepStatus(status: StepStatus): boolean {
  return isCompletedStepStatus(status) || status === 'in_progress';
}

export function processHasCompletedSteps(steps: Step[]): boolean {
  return steps.some((step) => isCompletedStepStatus(step.status));
}

export function stepsEligibleForDeletionEvaluation(steps: Step[]): Step[] {
  return steps.filter((step) => isStartedStepStatus(step.status));
}

export function addDaysIso(from: Date, days: number): string {
  const date = new Date(from.getTime());
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

export function computeRestoreUntil(from = new Date()): string {
  return addDaysIso(from, DELETION_RESTORE_DAYS);
}

export function isRestoreWindowOpen(restoreUntil?: string, now = new Date()): boolean {
  if (!restoreUntil) return false;
  return new Date(restoreUntil).getTime() > now.getTime();
}

export function remainingRestoreDays(restoreUntil?: string, now = new Date()): number {
  if (!restoreUntil) return 0;
  const ms = new Date(restoreUntil).getTime() - now.getTime();
  return Math.max(0, Math.ceil(ms / (24 * 60 * 60 * 1000)));
}

/** Contagem regressiva do prazo de 7 dias, somente em dias. */
export function formatRestoreCountdown(until?: string, now = new Date()): string {
  const days = remainingRestoreDays(until, now);
  if (!until || days <= 0) return 'Prazo encerrado';
  if (days === 1) return '1 dia restante';
  return `${days} dias restantes`;
}

export function isPendingDeletion(process: Process, now = new Date()): boolean {
  return Boolean(process.deletedAt) && isRestoreWindowOpen(process.restoreUntil, now);
}

/** Cancelado com desconsideração: só entra em feedback se um colaborador pediu avaliação. */
export function isDisregardCancellation(process: Pick<Process, 'status' | 'deletionMode'>): boolean {
  return process.status === 'cancelled' && process.deletionMode === 'disregard';
}

export function resolveDeletionMode(
  hasCompletedSteps: boolean,
  requested?: ProcessDeletionMode,
): ProcessDeletionMode {
  if (!hasCompletedSteps) return 'immediate';
  if (requested === 'evaluate' || requested === 'disregard') return requested;
  throw new Error('Informe se deseja avaliar o que foi feito ou desconsiderar.');
}

export function uniqueAssigneesOfCompletedSteps(steps: Step[]): string[] {
  const ids = new Set<string>();
  steps.forEach((step) => {
    if (!isCompletedStepStatus(step.status)) return;
    getStepAssigneeIds(step).forEach((id) => ids.add(id));
  });
  return [...ids];
}
