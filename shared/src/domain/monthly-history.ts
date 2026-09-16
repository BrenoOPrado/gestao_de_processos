import { MonthlyHistory } from '../types';

export function currentYearMonth(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

/** Meses já fechados permanecem; só o mês corrente é substituído. */
export function upsertCurrentMonthHistory(
  existing: MonthlyHistory[],
  currentMonthEntries: MonthlyHistory[],
  currentMonth = currentYearMonth(),
): MonthlyHistory[] {
  return [...existing.filter((entry) => entry.month !== currentMonth), ...currentMonthEntries];
}
