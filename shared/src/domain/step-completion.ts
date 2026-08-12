import { Step, StepStatus } from '../types';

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
