import { useMemo } from 'react';
import { WEEKLY_WORK_HOURS } from '@/types';
import { formatEffortValue, normalizeEffortUnitLabel } from '@/domain/effort-unit';
import { useCurrentOrganization } from '@/stores';
import { useI18n } from '@/i18n';

export function useEffortUnit() {
  const organization = useCurrentOrganization();
  const { t } = useI18n();
  const label = normalizeEffortUnitLabel(organization?.effortUnitLabel);

  return useMemo(
    () => ({
      label,
      format: (value: number, digits?: number) => formatEffortValue(value, label, digits),
      formatEstimate: (value: number) => `${formatEffortValue(value, label)} ${t('effort.estimate')}`,
      formatActual: (value: number) => `${formatEffortValue(value, label)} ${t('effort.actual')}`,
      weeklyCapacity: (capacity = WEEKLY_WORK_HOURS) => formatEffortValue(capacity, label),
    }),
    [label, t],
  );
}
