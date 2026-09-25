import { describe, expect, it } from 'vitest';
import {
  calculateProcessUrgency,
  calculateWeightedStepHours,
} from './workload-engine';
import {
  normalizeEffortMetricKind,
  usesTimeEffortMetric,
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

  it('validates invite job title and weekly capacity', () => {
    expect(validateJobTitle('  Analista  ')).toBe('Analista');
    expect(() => validateJobTitle('')).toThrow(/cargo/);
    expect(validateWeeklyCapacity('36,5')).toBe(36.5);
    expect(() => validateWeeklyCapacity(0)).toThrow(/carga semanal/);
  });
});
