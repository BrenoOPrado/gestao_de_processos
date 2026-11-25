import { describe, expect, it } from 'vitest';
import { WEEKLY_WORK_HOURS, OVERLOAD_CONSENT_THRESHOLD } from '../types';
import {
  calculateCapacityPercentage,
  calculateProcessEstimatedHours,
  calculateProcessProgress,
  calculateProcessUrgency,
  calculateUserLoadHours,
  calculateWeightedStepHours,
  capacityHoursPerDay,
  isProfileAvailable,
} from './workload-engine';
import { assignmentRequiresOverloadConsent } from './overload-consent';

const REFERENCE = new Date('2026-01-01T12:00:00');

describe('capacidade por período', () => {
  it('converte semana, mês e dia em horas por dia', () => {
    expect(capacityHoursPerDay(WEEKLY_WORK_HOURS, 'week')).toBeCloseTo(40 / 7, 6);
    expect(capacityHoursPerDay(160, 'month')).toBeCloseTo(160 / 30, 6);
    expect(capacityHoursPerDay(8, 'day')).toBe(8);
  });
});

describe('urgência do processo', () => {
  const steps = [{ estimatedHours: 10, status: 'in_progress', hasTimeEstimate: true }];

  it('compara horas restantes com as horas disponíveis até o prazo (semana)', () => {
    // 10 dias até o prazo × 40h/7 dias ≈ 57,14 h disponíveis → 10 ÷ 57,14 ≈ 17,5 %
    const urgency = calculateProcessUrgency(
      { deadline: '11-01-2026', steps, referenceDate: REFERENCE, capacityHours: 40, capacityPeriod: 'week' },
    );
    expect(urgency).toBeCloseTo(17.5, 1);
  });

  it('muda com o período de capacidade informado', () => {
    // 160h por mês ≈ 5,33 h/dia → 53,33 h disponíveis em 10 dias → ≈ 18,75 %
    const urgency = calculateProcessUrgency(
      { deadline: '11-01-2026', steps, referenceDate: REFERENCE, capacityHours: 160, capacityPeriod: 'month' },
    );
    expect(urgency).toBeCloseTo(18.75, 1);
  });

  it('é zero sem prazo, sem horas restantes ou quando a urgência é desligada', () => {
    expect(calculateProcessUrgency({ steps, referenceDate: REFERENCE })).toBe(0);
    expect(calculateProcessUrgency({ deadline: '11-01-2026', steps: [], referenceDate: REFERENCE })).toBe(0);
    expect(
      calculateProcessUrgency({ deadline: '11-01-2026', steps, referenceDate: REFERENCE }, false),
    ).toBe(0);
  });

  it('ignora etapas sem estimativa de tempo', () => {
    const semEstimativa = [{ estimatedHours: 0, status: 'pending', hasTimeEstimate: false }];
    expect(
      calculateProcessUrgency({ deadline: '11-01-2026', steps: semEstimativa, referenceDate: REFERENCE }),
    ).toBe(0);
  });
});

describe('horas efetivas e carga', () => {
  it('amplia as horas pela urgência (120% transforma 10h em 12h)', () => {
    expect(calculateWeightedStepHours(10, 120)).toBe(12);
    expect(calculateWeightedStepHours(10, 150)).toBe(15);
  });

  it('não altera as horas quando a urgência não se aplica', () => {
    expect(calculateWeightedStepHours(10, 150, false)).toBe(10);
  });

  it('soma só as etapas ativas do colaborador, ponderadas pela urgência do processo', () => {
    const steps = [
      { assigneeIds: ['ana'], estimatedHours: 10, status: 'in_progress', processId: 'p1' },
      { assigneeIds: ['ana'], estimatedHours: 6, status: 'completed', processId: 'p1' },
      { assigneeIds: ['bruno'], estimatedHours: 8, status: 'pending', processId: 'p1' },
    ];
    expect(calculateUserLoadHours(steps, 'ana', { p1: 120 })).toBe(12);
  });

  it('divide as horas de uma etapa compartilhada entre os responsáveis', () => {
    const steps = [
      { assigneeIds: ['ana', 'bruno'], estimatedHours: 10, status: 'pending', processId: 'p1' },
    ];
    expect(calculateUserLoadHours(steps, 'ana', { p1: 100 })).toBe(5);
  });

  it('calcula o percentual de capacidade e limita em 150%', () => {
    expect(calculateCapacityPercentage(38, 40)).toBe(95);
    expect(calculateCapacityPercentage(100, 40)).toBe(150);
  });

  it('exige aceite a partir de 95% da capacidade', () => {
    expect(OVERLOAD_CONSENT_THRESHOLD).toBe(95);
    expect(assignmentRequiresOverloadConsent(94)).toBe(false);
    expect(assignmentRequiresOverloadConsent(95)).toBe(true);
  });
});

describe('progresso e perfil', () => {
  it('calcula o progresso pelo número de etapas concluídas', () => {
    expect(calculateProcessProgress([{ status: 'completed' }, { status: 'pending' }, { status: 'pending' }, { status: 'pending' }])).toBe(25);
    expect(calculateProcessProgress([])).toBe(0);
  });

  it('soma as horas estimadas de todas as etapas com estimativa', () => {
    expect(
      calculateProcessEstimatedHours([
        { estimatedHours: 12 },
        { estimatedHours: 24, hasTimeEstimate: true },
        { estimatedHours: 99, hasTimeEstimate: false },
      ]),
    ).toBe(36);
  });

  it('libera o perfil de eficiência a partir de 10 tarefas', () => {
    expect(isProfileAvailable(9)).toBe(false);
    expect(isProfileAvailable(10)).toBe(true);
  });
});
