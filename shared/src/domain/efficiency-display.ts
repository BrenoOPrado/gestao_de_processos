import { TaskCategory } from '../types';

export type EfficiencyBand = 'none' | 'poor' | 'average' | 'good' | 'excellent';

export const EFFICIENCY_BAND_LABELS: Record<EfficiencyBand, string> = {
  none: 'Sem dados',
  poor: 'Ruim',
  average: 'Na média',
  good: 'Bom',
  excellent: 'Muito bom',
};

export const EFFICIENCY_BAND_COLORS: Record<EfficiencyBand, string> = {
  none: '#8A90A2',
  poor: '#E53935',
  average: '#F6B93B',
  good: '#3F51B5',
  excellent: '#1FBF75',
};

/** Muito bom >95, Bom >80, Na média >60, Ruim ≤60. Zero ou negativo: sem dados. */
export function getEfficiencyBand(percentage: number): EfficiencyBand {
  if (!Number.isFinite(percentage) || percentage <= 0) return 'none';
  if (percentage > 95) return 'excellent';
  if (percentage > 80) return 'good';
  if (percentage > 60) return 'average';
  return 'poor';
}

export function getEfficiencyPresentation(percentage: number): {
  band: EfficiencyBand;
  label: string;
  color: string;
} {
  const band = getEfficiencyBand(percentage);
  return {
    band,
    label: EFFICIENCY_BAND_LABELS[band],
    color: EFFICIENCY_BAND_COLORS[band],
  };
}

export const EMPTY_CATEGORY_EFFICIENCY: Record<TaskCategory, number> = {
  active: 0,
  reactive: 0,
  preventive: 0,
};

export function averageCategoryEfficiency(map: Record<TaskCategory, number>): number {
  const values = Object.values(map).filter((value) => Number.isFinite(value) && value > 0);
  return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0;
}
