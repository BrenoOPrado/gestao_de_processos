import { colors, categoryColors } from '@/config/theme';
import {
  CATEGORY_LABELS,
  PROCESS_CATEGORY_FILTERS,
  type ProcessCategoryFilter,
} from '@/types';
import type { FilterChipOption } from '@/components/ui/FilterChipRow';

export const CATEGORY_FILTER_CHIP_OPTIONS: FilterChipOption<ProcessCategoryFilter>[] =
  PROCESS_CATEGORY_FILTERS.map((key) => ({
    key,
    label: key === 'all' ? 'Todas' : CATEGORY_LABELS[key],
    color: key === 'all' ? colors.indigo : categoryColors[key],
  }));
