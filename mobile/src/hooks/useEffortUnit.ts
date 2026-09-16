import { useMemo } from 'react';
import { WEEKLY_WORK_HOURS } from '@/types';
import { formatEffortValue, normalizeEffortUnitLabel } from '@/domain/effort-unit';
import { useCurrentOrganization } from '@/stores';

export function useEffortUnit() {
  const organization = useCurrentOrganization();
  const label = normalizeEffortUnitLabel(organization?.effortUnitLabel);

  return useMemo(
    () => ({
      label,
      format: (value: number, digits?: number) => formatEffortValue(value, label, digits),
      formatEstimate: (value: number) => `${formatEffortValue(value, label)} est.`,
      formatActual: (value: number) => `${formatEffortValue(value, label)} real`,
      weeklyCapacity: (capacity = WEEKLY_WORK_HOURS) => formatEffortValue(capacity, label),
    }),
    [label],
  );
}
