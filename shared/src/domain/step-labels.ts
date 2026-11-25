import { Step } from '../types';
import { computeStepLevels } from './process-distribution';

export interface StepLabelInfo {
  displayLabel: string;
  shortLabel: string;
  dependsOnLabels: string[];
}

function extractBranchSuffix(label: string): string {
  const dash = label.indexOf('-');
  if (dash === -1) return '';
  return label.slice(dash + 1);
}

function parentHadParallelSiblings(parentId: string, steps: Step[], levels: Map<string, number>): boolean {
  const parent = steps.find((step) => step.id === parentId);
  if (!parent) return false;
  const parentLevel = levels.get(parentId) ?? 0;
  const parentDeps = [...parent.dependsOn].sort().join('|');
  return steps.some(
    (step) =>
      step.id !== parentId &&
      (levels.get(step.id) ?? 0) === parentLevel &&
      [...step.dependsOn].sort().join('|') === parentDeps,
  );
}

/**
 * Os pais formam ramos paralelos quando têm as mesmas dependências entre si
 * (ex.: 2-A e 2-B dependem de 1). Pais de níveis diferentes não se combinam.
 */
function parentsAreParallelBranches(parentIds: string[], steps: Step[]): boolean {
  const keys = new Set(
    parentIds.map((parentId) => {
      const parent = steps.find((step) => step.id === parentId);
      return [...(parent?.dependsOn ?? [])].sort().join('|');
    }),
  );
  return keys.size === 1;
}

/**
 * Gera rótulos como: 1, 2-A, 2-B, 3-A, 3-AB, 4
 * com base em nível topológico e dependências paralelas.
 */
export function computeStepDisplayLabels(steps: Step[]): Map<string, StepLabelInfo> {
  const levels = computeStepLevels(steps);
  const shortLabels = new Map<string, string>();
  const result = new Map<string, StepLabelInfo>();

  if (steps.length === 0) return result;

  const maxLevel = Math.max(...steps.map((step) => levels.get(step.id) ?? 0));

  for (let level = 0; level <= maxLevel; level += 1) {
    const atLevel = steps.filter((step) => (levels.get(step.id) ?? 0) === level);
    const groups = new Map<string, Step[]>();

    atLevel.forEach((step) => {
      const key = [...step.dependsOn].sort().join('|');
      const group = groups.get(key) ?? [];
      group.push(step);
      groups.set(key, group);
    });

    for (const group of groups.values()) {
      const sorted = [...group].sort((a, b) => a.id.localeCompare(b.id));
      const major = level + 1;

      sorted.forEach((step, index) => {
        let suffix = '';

        if (sorted.length > 1) {
          suffix = `-${String.fromCharCode(65 + index)}`;
        } else if (step.dependsOn.length > 1 && parentsAreParallelBranches(step.dependsOn, steps)) {
          // Convergência de ramos paralelos (ex.: 3-AB depende de 2-A e 2-B).
          const merged = step.dependsOn
            .map((parentId) => extractBranchSuffix(shortLabels.get(parentId) ?? ''))
            .filter(Boolean)
            .sort()
            .join('');
          suffix = merged ? `-${merged}` : '';
        } else if (step.dependsOn.length === 1) {
          const parentId = step.dependsOn[0]!;
          const parentSuffix = extractBranchSuffix(shortLabels.get(parentId) ?? '');
          if (parentSuffix && parentHadParallelSiblings(parentId, steps, levels)) {
            suffix = `-${parentSuffix}`;
          }
        }

        const shortLabel = `${major}${suffix}`;
        shortLabels.set(step.id, shortLabel);
      });
    }
  }

  steps.forEach((step) => {
    const shortLabel = shortLabels.get(step.id) ?? '?';
    const dependsOnLabels = step.dependsOn.map(
      (parentId) => shortLabels.get(parentId) ?? parentId,
    );

    result.set(step.id, {
      shortLabel,
      displayLabel: `Etapa ${shortLabel}`,
      dependsOnLabels,
    });
  });

  return result;
}
