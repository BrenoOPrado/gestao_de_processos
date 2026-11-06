import { useMemo } from 'react';
import { CapacityPeriod, WEEKLY_WORK_HOURS } from '@/types';
import { formatEffortValue, normalizeEffortUnitLabel, usesTimeEffortMetric } from '@/domain/effort-unit';
import { normalizeCapacityPeriod } from '@/domain/workload-engine';
import { useCurrentOrganization } from '@/stores';
import { useI18n } from '@/i18n';

export function useEffortUnit() {
  const organization = useCurrentOrganization();
  const { t } = useI18n();
  const label = normalizeEffortUnitLabel(organization?.effortUnitLabel);
  const usesTimeMetric = usesTimeEffortMetric(organization);

  return useMemo(
    () => {
      const periodWord = (period?: CapacityPeriod) => {
        const normalized = normalizeCapacityPeriod(period);
        if (normalized === 'day') return t('effort.daily');
        if (normalized === 'month') return t('effort.monthly');
        return t('effort.weekly');
      };

      return {
        label,
        usesTimeMetric,
        format: (value: number, digits?: number) => formatEffortValue(value, label, digits),
        formatEstimate: (value: number) => `${formatEffortValue(value, label)} ${t('effort.estimate')}`,
        formatActual: (value: number) => `${formatEffortValue(value, label)} ${t('effort.actual')}`,
        periodWord,
        weeklyCapacity: (capacity = WEEKLY_WORK_HOURS) => formatEffortValue(capacity, label),
        formatCapacity: (capacity = WEEKLY_WORK_HOURS, period?: CapacityPeriod) =>
          `${formatEffortValue(capacity, label)} ${periodWord(period)}`,
      };
    },
    [label, t, usesTimeMetric],
  );
}
