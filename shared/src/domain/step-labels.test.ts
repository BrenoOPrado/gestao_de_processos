import { describe, expect, it } from 'vitest';
import { Step } from '../types';
import { computeStepDisplayLabels } from './step-labels';

function step(id: string, dependsOn: string[] = []): Step {
  return {
    id,
    processId: 'p',
    title: id,
    estimatedHours: 1,
    weight: 0,
    status: 'pending',
    dependsOn,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  } as Step;
}

function labels(steps: Step[]): Record<string, string> {
  const map = computeStepDisplayLabels(steps);
  return Object.fromEntries([...map.entries()].map(([id, info]) => [id, info.shortLabel]));
}

describe('numeração das etapas por dependência', () => {
  it('gera 1, 2-A, 2-B, 3-A, 3-AB e 4 para o exemplo do projeto', () => {
    const result = labels([
      step('s1'),
      step('s2a', ['s1']),
      step('s2b', ['s1']),
      step('s3a', ['s2a']),
      step('s3ab', ['s2a', 's2b']),
      step('s4', ['s3a', 's3ab']),
    ]);
    expect(result).toEqual({
      s1: '1',
      s2a: '2-A',
      s2b: '2-B',
      s3a: '3-A',
      s3ab: '3-AB',
      s4: '4',
    });
  });

  it('etapa sequencial sem paralelas não recebe sufixo', () => {
    const result = labels([step('s1'), step('s2', ['s1']), step('s3', ['s2'])]);
    expect(result).toEqual({ s1: '1', s2: '2', s3: '3' });
  });
});
