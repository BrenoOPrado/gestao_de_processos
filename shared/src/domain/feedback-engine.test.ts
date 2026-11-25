import { describe, expect, it } from 'vitest';
import { FEEDBACK_BONUS_FACTOR, FEEDBACK_PENALTY_FACTOR } from '../types';
import {
  canReceiveActivityEvaluation,
  computeNormalizedEfficiency,
  computeTimeAdjustment,
  computeWeightedEfficiency,
  distributeActivityScores,
} from './feedback-engine';

describe('quem pode ser avaliado', () => {
  it('só colaborador entra na avaliação de eficiência', () => {
    expect(canReceiveActivityEvaluation({ role: 'employee' })).toBe(true);
    expect(canReceiveActivityEvaluation({ role: 'manager' })).toBe(false);
  });
});

describe('ajuste pelo tempo', () => {
  it('dá bônus leve quando conclui antes do estimado', () => {
    // (1 − 8/10) × 0,8 = 0,16
    expect(computeTimeAdjustment(10, 8)).toBe(0.16);
  });

  it('aplica penalidade quando estoura o tempo, limitada a 2 pontos', () => {
    // (12/10 − 1) × 1,2 = 0,24 → −0,24
    expect(computeTimeAdjustment(10, 12)).toBe(-0.24);
    expect(computeTimeAdjustment(10, 100)).toBe(-2);
  });

  it('não ajusta quando não há tempo real ou estimativa', () => {
    expect(computeTimeAdjustment(10, undefined)).toBe(0);
    expect(computeTimeAdjustment(0, 5)).toBe(0);
  });
});

describe('distribuição da nota geral por etapa', () => {
  const steps = [
    { stepId: 'a', estimatedHours: 10, actualHours: 10, assigneeIds: ['ana'] },
    { stepId: 'b', estimatedHours: 30, actualHours: 30, assigneeIds: ['bruno'] },
  ];

  it('aumenta a nota de etapa positiva proporcionalmente ao peso em horas', () => {
    const [a] = distributeActivityScores({
      processId: 'p',
      managerId: 'g',
      category: 'active',
      overallScore: 8,
      steps,
      attributions: [{ stepId: 'a', impact: 'positive' }],
    });
    // 10 de 40 horas = 25 % do bônus
    expect(a.score).toBeCloseTo(8 + FEEDBACK_BONUS_FACTOR * 0.25, 2);
    expect(a.impact).toBe('positive');
  });

  it('reduz a nota de etapa negativa proporcionalmente ao peso em horas', () => {
    const [, b] = distributeActivityScores({
      processId: 'p',
      managerId: 'g',
      category: 'active',
      overallScore: 8,
      steps,
      attributions: [{ stepId: 'b', impact: 'negative', comment: 'atraso na entrega' }],
    });
    // 30 de 40 horas = 75 % da penalidade
    expect(b.score).toBeCloseTo(8 - FEEDBACK_PENALTY_FACTOR * 0.75, 2);
    expect(b.comment).toBe('atraso na entrega');
  });

  it('mantém a nota geral para etapas neutras sem tempo real', () => {
    const [a] = distributeActivityScores({
      processId: 'p',
      managerId: 'g',
      category: 'active',
      overallScore: 7,
      steps: [{ stepId: 'a', estimatedHours: 10, assigneeIds: ['ana'] }],
      attributions: [],
    });
    expect(a.score).toBe(7);
    expect(a.impact).toBe('neutral');
  });

  it('limita a nota final entre 0 e 10', () => {
    const [a] = distributeActivityScores({
      processId: 'p',
      managerId: 'g',
      category: 'active',
      overallScore: 10,
      steps,
      attributions: [{ stepId: 'a', impact: 'positive' }],
    });
    expect(a.score).toBeLessThanOrEqual(10);
  });

  it('etapa sem estimativa de tempo recebe a nota geral e peso zero', () => {
    const [a] = distributeActivityScores({
      processId: 'p',
      managerId: 'g',
      category: 'active',
      overallScore: 6,
      steps: [{ stepId: 'a', estimatedHours: 0, assigneeIds: ['ana'], hasTimeEstimate: false }],
      attributions: [{ stepId: 'a', impact: 'negative' }],
    });
    expect(a.score).toBe(6);
    expect(a.weightHours).toBe(0);
  });
});

describe('eficiência consolidada', () => {
  it('é média ponderada pelas horas estimadas, na escala de 0 a 100', () => {
    // (8 × 10 + 6 × 30) ÷ 40 = 6,5 → 65
    expect(
      computeWeightedEfficiency([
        { score: 8, weightHours: 10 },
        { score: 6, weightHours: 30 },
      ]),
    ).toBe(65);
  });

  it('retorna zero sem registros com peso', () => {
    expect(computeWeightedEfficiency([])).toBe(0);
  });

  it('normaliza pela complexidade, com fator limitado entre 0,75 e 1,25', () => {
    expect(computeNormalizedEfficiency(70, 5, 10)).toBe(52.5);
    expect(computeNormalizedEfficiency(70, 30, 10)).toBe(87.5);
    expect(computeNormalizedEfficiency(70, 10, 10)).toBe(70);
  });
});
