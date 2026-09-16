import { Step, StepAssigneeCompletion, StepStatus } from '../types';
import { getStepAssigneeIds } from './step-assignees';
import { computeStepLevels } from './process-distribution';

const DONE_STATUSES = new Set<StepStatus>(['completed']);

export function isStepDone(status: StepStatus): boolean {
  return DONE_STATUSES.has(status);
}

export function canStartOrCompleteStep(step: Step, allSteps: Step[]): {
  allowed: boolean;
  reason?: string;
} {
  if (isStepDone(step.status)) {
    return { allowed: false, reason: 'Esta etapa já foi concluída.' };
  }

  if (step.status === 'completed_with_caveat') {
    return { allowed: false, reason: 'Aguardando validação do gestor.' };
  }

  const incompleteDeps = step.dependsOn.filter((depId) => {
    const dep = allSteps.find((item) => item.id === depId);
    return !dep || !isStepDone(dep.status);
  });

  if (incompleteDeps.length > 0) {
    return {
      allowed: false,
      reason: 'Conclua as etapas anteriores antes de finalizar esta.',
    };
  }

  return { allowed: true };
}

export function getPreviousStepCandidates(step: Step, allSteps: Step[]): Step[] {
  return step.dependsOn
    .map((id) => allSteps.find((item) => item.id === id))
    .filter((item): item is Step => Boolean(item));
}

/**
 * Uma etapa está "acionável agora" quando não foi concluída (nem aguarda
 * validação) e todas as suas dependências já estão concluídas.
 */
export function isStepCurrentlyActionable(step: Step, allSteps: Step[]): boolean {
  if (isStepDone(step.status) || step.status === 'completed_with_caveat') return false;
  return step.dependsOn.every((depId) => {
    const dep = allSteps.find((item) => item.id === depId);
    return dep ? isStepDone(dep.status) : true;
  });
}

/**
 * Retorna, em ordem topológica, as etapas predecessoras (diretas e indiretas)
 * de `target` que ainda NÃO foram concluídas — ou seja, o que falta acontecer
 * para que a etapa do colaborador fique disponível.
 */
export function getIncompletePrerequisites(target: Step, allSteps: Step[]): Step[] {
  const byId = new Map(allSteps.map((step) => [step.id, step]));
  const seen = new Set<string>();
  const collected = new Map<string, Step>();
  const stack = [...target.dependsOn];

  while (stack.length > 0) {
    const id = stack.pop();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const step = byId.get(id);
    if (!step) continue;
    if (!isStepDone(step.status)) collected.set(step.id, step);
    step.dependsOn.forEach((depId) => stack.push(depId));
  }

  const levels = computeStepLevels(allSteps);
  return Array.from(collected.values()).sort(
    (a, b) => (levels.get(a.id) ?? 0) - (levels.get(b.id) ?? 0),
  );
}

export function getStepCompletions(step: Step): StepAssigneeCompletion[] {
  return step.completions ?? [];
}

export function hasAssigneeCompletedStep(step: Step, userId: string): boolean {
  return getStepCompletions(step).some((item) => item.userId === userId);
}

export function remainingAssigneesForStep(step: Step): string[] {
  const done = new Set(getStepCompletions(step).map((item) => item.userId));
  return getStepAssigneeIds(step).filter((id) => !done.has(id));
}

export function isStepFullyCompletedByAssignees(step: Step): boolean {
  const assignees = getStepAssigneeIds(step);
  if (assignees.length === 0) return false;
  return remainingAssigneesForStep(step).length === 0;
}

export function upsertStepCompletion(
  step: Step,
  completion: StepAssigneeCompletion,
): StepAssigneeCompletion[] {
  return [...getStepCompletions(step).filter((item) => item.userId !== completion.userId), completion];
}

export function averageActualHours(completions: StepAssigneeCompletion[]): number {
  if (completions.length === 0) return 0;
  const total = completions.reduce((sum, item) => sum + item.actualHours, 0);
  return Number((total / completions.length).toFixed(2));
}
