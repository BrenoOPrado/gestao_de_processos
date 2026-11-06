import { describe, expect, it } from 'vitest';
import {
  calculateAvailableHoursUntilDeadline,
  calculateProcessUrgency,
  calculateWeightedStepHours,
} from './workload-engine';
import {
  effortVariancePercent,
  effortVariesFromEstimate,
  normalizeEffortMetricKind,
  usesTimeEffortMetric,
  validateCapacityPeriod,
  validateJobTitle,
  validateWeeklyCapacity,
} from './effort-unit';

describe('effort metric', () => {
  it('defaults missing kind to time', () => {
    expect(normalizeEffortMetricKind(undefined)).toBe('time');
    expect(usesTimeEffortMetric({})).toBe(true);
    expect(usesTimeEffortMetric({ effortMetricKind: 'other' })).toBe(false);
  });

  it('skips urgency when the metric is not time', () => {
    const urgency = calculateProcessUrgency(
      {
        deadline: '01-10-2026',
        steps: [{ estimatedHours: 20, status: 'assigned', hasTimeEstimate: true }],
        referenceDate: new Date('2026-09-01T12:00:00'),
      },
      false,
    );
    expect(urgency).toBe(0);
  });

  it('keeps raw load when urgency does not apply', () => {
    expect(calculateWeightedStepHours(8, 150, false)).toBe(8);
    expect(calculateWeightedStepHours(8, 150, true)).toBe(12);
  });

  it('flags a 30% or greater gap between reported and expected effort', () => {
    expect(effortVariesFromEstimate(10, 13)).toBe(true);
    expect(effortVariesFromEstimate(10, 7)).toBe(true);
    expect(effortVariesFromEstimate(10, 12.9)).toBe(false);
    expect(effortVariesFromEstimate(0, 8)).toBe(false);
    expect(effortVariancePercent(10, 13)).toBe(30);
  });

  it('validates invite job title and weekly capacity', () => {
    expect(validateJobTitle('  Analista  ')).toBe('Analista');
    expect(() => validateJobTitle('')).toThrow(/cargo/);
    expect(validateWeeklyCapacity('36,5')).toBe(36.5);
    expect(() => validateWeeklyCapacity(0)).toThrow(/capacidade/);
    expect(validateCapacityPeriod('day')).toBe('day');
    expect(() => validateCapacityPeriod('year')).toThrow(/capacidade/);
  });

  it('scales available hours by capacity period', () => {
    const referenceDate = new Date('2026-09-01T12:00:00');
    const weekly = calculateAvailableHoursUntilDeadline('08-09-2026', referenceDate, 40, 'week');
    const daily = calculateAvailableHoursUntilDeadline('08-09-2026', referenceDate, 8, 'day');
    expect(weekly).toBeCloseTo(40, 0);
    expect(daily).toBeCloseTo(56, 0);
  });
});
