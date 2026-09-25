import { Step, User } from '../types';
import { getStepAssigneeIds, getStepHoursPerAssignee } from './step-assignees';
import {
  calculateCapacityPercentage,
  calculateWeightedStepHours,
} from './workload-engine';
import { assignmentRequiresOverloadConsent } from './overload-consent';

export type StepExecutionMode = 'sequential' | 'parallel';

export function formatStepExecutionMode(mode: StepExecutionMode): string {
  return mode === 'parallel' ? 'paralelo' : 'sequencial';
}

export interface StepDistributionNode {
  step: Step;
  level: number;
  mode: StepExecutionMode;
  parallelWith: string[];
  chainId: string;
}

export interface DistributionIssue {
  stepId: string;
  userId?: string;
  type: 'overload';
  message: string;
}

export interface DistributionValidation {
  valid: boolean;
  issues: DistributionIssue[];
}

function stepMap(steps: Step[]): Map<string, Step> {
  return new Map(steps.map((step) => [step.id, step]));
}

function childrenOf(parentId: string, steps: Step[]): Step[] {
  return steps.filter((step) => step.dependsOn.includes(parentId));
}

export function computeStepLevels(steps: Step[]): Map<string, number> {
  const map = stepMap(steps);
  const levels = new Map<string, number>();

  function levelFor(stepId: string, visiting = new Set<string>()): number {
    if (levels.has(stepId)) return levels.get(stepId)!;
    if (visiting.has(stepId)) return 0;

    visiting.add(stepId);
    const step = map.get(stepId);
    if (!step || step.dependsOn.length === 0) {
      levels.set(stepId, 0);
      return 0;
    }

    const maxParent = Math.max(...step.dependsOn.map((id) => levelFor(id, visiting)));
    const level = maxParent + 1;
    levels.set(stepId, level);
    return level;
  }

  steps.forEach((step) => levelFor(step.id));
  return levels;
}

export function computeChainIds(steps: Step[]): Map<string, string> {
  const chainIds = new Map<string, string>();

  const roots = steps.filter((step) => step.dependsOn.length === 0);
  roots.forEach((root) => chainIds.set(root.id, root.id));

  const sorted = [...steps].sort(
    (a, b) => (computeStepLevels(steps).get(a.id) ?? 0) - (computeStepLevels(steps).get(b.id) ?? 0),
  );

  sorted.forEach((step) => {
    if (step.dependsOn.length === 1) {
      const parentId = step.dependsOn[0];
      const parentChildren = childrenOf(parentId, steps);
      if (parentChildren.length === 1) {
        chainIds.set(step.id, chainIds.get(parentId) ?? parentId);
        return;
      }
    }
    chainIds.set(step.id, step.id);
  });

  return chainIds;
}

function sameDependencySet(a: Step, b: Step): boolean {
  if (a.dependsOn.length !== b.dependsOn.length) return false;
  const depsA = [...a.dependsOn].sort().join(',');
  const depsB = [...b.dependsOn].sort().join(',');
  return depsA === depsB;
}

export function canRunInParallel(stepA: Step, stepB: Step, steps: Step[]): boolean {
  if (stepA.id === stepB.id) return false;
  if (stepA.dependsOn.includes(stepB.id) || stepB.dependsOn.includes(stepA.id)) return false;
  return sameDependencySet(stepA, stepB);
}

export function analyzeProcessSteps(steps: Step[]): StepDistributionNode[] {
  const levels = computeStepLevels(steps);
  const chainIds = computeChainIds(steps);

  return steps.map((step) => {
    const parallelWith = steps
      .filter((other) => canRunInParallel(step, other, steps))
      .map((other) => other.id);

    const mode: StepExecutionMode =
      parallelWith.length > 0 && step.dependsOn.length > 0 ? 'parallel' : 'sequential';

    return {
      step,
      level: levels.get(step.id) ?? 0,
      mode,
      parallelWith,
      chainId: chainIds.get(step.id) ?? step.id,
    };
  });
}

/**
 * Valida sobrecarga após a distribuição. Não bloqueia: o colaborador aceita ou recusa.
 * Gestores assumem a carga extra sem pedido de aceite.
 */
export function validateDistribution(
  originalSteps: Step[],
  assigneesByStep: Record<string, string[] | undefined>,
  team: User[],
  processUrgency: number,
  applyUrgency = true,
): DistributionValidation {
  const issues: DistributionIssue[] = [];
  const teamById = new Map(team.map((member) => [member.id, member]));
  const userIds = new Set<string>();

  originalSteps.forEach((step) => {
    getStepAssigneeIds(step).forEach((id) => userIds.add(id));
    (assigneesByStep[step.id] ?? []).forEach((id) => userIds.add(id));
  });

  userIds.forEach((userId) => {
    const member = teamById.get(userId);
    if (!member) return;
    if (member.role === 'manager') return;
    const previousHours = contributionForUser(originalSteps, undefined, userId, processUrgency, applyUrgency);
    const nextHours = contributionForUser(originalSteps, assigneesByStep, userId, processUrgency, applyUrgency);
    const projected = member.currentLoadHours - previousHours + nextHours;
    const pct = calculateCapacityPercentage(projected, member.maxCapacityHours);
    if (!assignmentRequiresOverloadConsent(pct)) return;
    issues.push({
      stepId: userId,
      userId,
      type: 'overload',
      message: `${member.name} ficaria com ${pct}% de capacidade. A atribuição só vale se a pessoa aceitar ou recusar, com uma mensagem.`,
    });
  });

  return { valid: issues.length === 0, issues };
}

function contributionForUser(
  steps: Step[],
  assigneesByStep: Record<string, string[] | undefined> | undefined,
  userId: string,
  processUrgency: number,
  applyUrgency = true,
): number {
  return Number(
    steps
      .filter((step) => step.status !== 'completed' && step.status !== 'completed_with_caveat')
      .reduce((total, step) => {
        const ids = assigneesByStep ? (assigneesByStep[step.id] ?? []) : getStepAssigneeIds(step);
        if (!ids.includes(userId)) return total;
        const hoursEach = getStepHoursPerAssignee({ ...step, assigneeIds: ids });
        return total + calculateWeightedStepHours(hoursEach, processUrgency, applyUrgency);
      }, 0)
      .toFixed(2),
  );
}

export function getProcessAssigneeSummary(
  steps: Step[],
  assigneesByStep: Record<string, string[] | undefined>,
  teamById: Record<string, string>,
): string {
  const unique = new Set<string>();
  steps.forEach((step) => {
    const ids = assigneesByStep[step.id] ?? getStepAssigneeIds(step);
    ids.forEach((id) => unique.add(id));
  });

  if (unique.size === 0) return 'Não atribuído';
  if (unique.size === 1) return teamById[[...unique][0]!] ?? '1 pessoa';
  return `${unique.size} pessoas`;
}

export function applyAssigneesToStep(step: Step, assigneeIds: string[]): Step {
  const unique = [...new Set(assigneeIds)];
  return {
    ...step,
    assigneeIds: unique,
    assigneeId: unique[0],
    status:
      unique.length > 0 && step.status === 'pending' ? 'assigned' : step.status,
  };
}
