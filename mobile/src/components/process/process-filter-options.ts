import {
  CATEGORY_LABELS,
  PROCESS_CATEGORY_FILTERS,
  type ProcessCategoryFilter,
} from '@/types';
import type { FilterChipOption } from '@/components/ui/FilterChipRow';
import { useAppTheme } from '@/theme';

export function useCategoryFilterChipOptions(): FilterChipOption<ProcessCategoryFilter>[] {
  const { colors, categoryColors } = useAppTheme();
  return PROCESS_CATEGORY_FILTERS.map((key) => ({
    key,
    label: key === 'all' ? 'Todas' : CATEGORY_LABELS[key],
    color: key === 'all' ? colors.indigo : categoryColors[key],
  }));
}
