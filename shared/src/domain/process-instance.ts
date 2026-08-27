import {
  DeadlineRelativeUnit,
  Process,
  ProcessActivationStatus,
  ProcessCategoryFilter,
  ProcessRecurrence,
  ProcessScheduleFilter,
  ProcessScheduleMode,
  REACTIVE_INSTANCE_MIN_DESCRIPTION,
  RECURRENCE_LABELS,
  Step,
  TaskCategory,
} from '../types';
import { formatDate } from './date-format';

export function isReactiveTemplate(process: Process): boolean {
  return Boolean(process.isReactiveTemplate) && process.category === 'reactive';
}

export function isCompletedProcess(process: {
  status: string;
  isReactiveTemplate?: boolean;
}): boolean {
  return process.status === 'completed' && !process.isReactiveTemplate;
}

export function processMatchesFilters(
  process: { category: TaskCategory; scheduleMode: ProcessScheduleMode },
  categoryFilter: ProcessCategoryFilter,
  scheduleFilter: ProcessScheduleFilter,
): boolean {
  if (categoryFilter !== 'all' && process.category !== categoryFilter) return false;
  if (scheduleFilter !== 'all' && process.scheduleMode !== scheduleFilter) return false;
  return true;
}

export function processScheduleLabel(process: {
  scheduleMode: ProcessScheduleMode;
  recurrence?: ProcessRecurrence;
}): string {
  return process.scheduleMode === 'recurring' && process.recurrence
    ? RECURRENCE_LABELS[process.recurrence]
    : 'Ocasional';
}

export function canUserActivateReactiveTemplate(
  user: { id: string; role: string },
  process: Process,
): boolean {
  if (!isReactiveTemplate(process)) return false;
  if (user.role === 'manager') return true;
  return (process.activatorIds ?? []).includes(user.id);
}

export function isReactiveInstance(process: Process): boolean {
  return process.category === 'reactive' && Boolean(process.templateId);
}

export function isProcessInWorkload(process: Process): boolean {
  if (process.activationStatus === 'dormant') return false;
  if (process.status === 'completed' || process.status === 'cancelled') return false;
  return true;
}

export function computeDeadlineFromRelative(
  startIso: string,
  value: number,
  unit: DeadlineRelativeUnit,
): string {
  const date = new Date(startIso);
  if (unit === 'days') {
    date.setDate(date.getDate() + value);
  } else {
    date.setMonth(date.getMonth() + value);
  }
  return formatDate(date);
}

/** Resolve o prazo efetivo usado em urgência e exibição. */
export function resolveProcessDeadline(
  process: Process,
  referenceDate = new Date(),
): string | undefined {
  if (process.deadline?.trim()) return process.deadline.trim();

  const anchor = process.activatedAt ?? process.startedAt;
  if (
    anchor &&
    process.deadlineRelativeValue != null &&
    process.deadlineRelativeValue > 0 &&
    process.deadlineRelativeUnit
  ) {
    return computeDeadlineFromRelative(
      anchor,
      process.deadlineRelativeValue,
      process.deadlineRelativeUnit,
    );
  }

  return undefined;
}

export function getInitialActivationForCategory(
  category: TaskCategory,
): Pick<Process, 'status' | 'activationStatus' | 'isReactiveTemplate' | 'startedAt' | 'activatedAt'> {
  const now = new Date().toISOString();

  if (category === 'reactive') {
    return {
      status: 'pending',
      activationStatus: 'dormant',
      isReactiveTemplate: true,
      startedAt: undefined,
      activatedAt: undefined,
    };
  }

  return {
    status: 'in_progress',
    activationStatus: 'active',
    isReactiveTemplate: false,
    startedAt: now,
    activatedAt: category === 'active' ? now : undefined,
  };
}

export function validateReactiveActivationDescription(description: string): string | null {
  const trimmed = description.trim();
  if (trimmed.length < REACTIVE_INSTANCE_MIN_DESCRIPTION) {
    return `A descrição da ocorrência deve ter pelo menos ${REACTIVE_INSTANCE_MIN_DESCRIPTION} caracteres.`;
  }
  return null;
}

export function validateUniqueInstanceDescription(
  templateId: string,
  description: string,
  processes: Process[],
): string | null {
  const normalized = description.trim().toLowerCase();
  const duplicate = processes.some(
    (process) =>
      process.templateId === templateId &&
      process.activationStatus === 'active' &&
      process.instanceDescription?.trim().toLowerCase() === normalized,
  );
  if (duplicate) {
    return 'Já existe uma ocorrência ativa com esta descrição. Use uma descrição diferente.';
  }
  return null;
}

export function cloneStepsForProcess(
  templateSteps: Step[],
  newProcessId: string,
  assigneeIds: string[],
  processDeadline?: string,
): Step[] {
  const now = new Date().toISOString();
  const idMap = new Map<string, string>();

  templateSteps.forEach((step, index) => {
    idMap.set(step.id, `step-${newProcessId}-${index}-${Date.now().toString(36)}`);
  });

  return templateSteps.map((step, index) => {
    const newId = idMap.get(step.id)!;
    const ids =
      assigneeIds.length > 0
        ? assigneeIds
        : step.assigneeIds?.length
          ? step.assigneeIds
          : step.assigneeId
            ? [step.assigneeId]
            : [];

    return {
      ...step,
      id: newId,
      processId: newProcessId,
      deadline: processDeadline ?? step.deadline,
      dependsOn: (step.dependsOn ?? []).map((dep) => idMap.get(dep) ?? dep),
      assigneeIds: ids.length > 0 ? ids : undefined,
      assigneeId: ids[0],
      status: ids.length > 0 ? 'assigned' : 'pending',
      weight: 0,
      createdAt: now,
      updatedAt: now,
    };
  });
}

export function markActivationCompleted(process: Process): ProcessActivationStatus {
  return process.status === 'completed' ? 'completed' : process.activationStatus;
}
