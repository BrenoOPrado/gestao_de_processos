import {
  PROCESS_CATEGORY_FILTERS,
  PROCESS_SCHEDULE_FILTERS,
  type ProcessCategoryFilter,
  type ProcessScheduleFilter,
} from '@/types';
import type { FilterChipOption } from '@/components/ui/FilterChipRow';
import { useAppTheme } from '@/theme';
import { useI18n } from '@/i18n';

export function useCategoryFilterChipOptions(): FilterChipOption<ProcessCategoryFilter>[] {
  const { colors, categoryColors } = useAppTheme();
  const { t } = useI18n();
  return PROCESS_CATEGORY_FILTERS.map((key) => ({
    key,
    label: key === 'all' ? t('domain.category.all') : t(`domain.category.${key}`),
    color: key === 'all' ? colors.indigo : categoryColors[key],
  }));
}

export function useScheduleFilterChipOptions(): FilterChipOption<ProcessScheduleFilter>[] {
  const { t } = useI18n();
  return PROCESS_SCHEDULE_FILTERS.map((item) => ({
    key: item.key,
    label: t(`domain.schedule.${item.key}`),
  }));
}
