import { CapacityPeriod, CAPACITY_PERIODS, EffortMetricKind, Organization, User } from '../types';

export const DEFAULT_EFFORT_UNIT_LABEL = 'h';
export const DEFAULT_EFFORT_METRIC_KIND: EffortMetricKind = 'time';
export const EFFORT_UNIT_LABEL_MAX_LENGTH = 24;
/** Aviso ao gestor quando o realizado destoa pelo menos 30% da estimativa. */
export const EFFORT_VARIANCE_NOTIFY_RATIO = 0.3;
export const MIN_WEEKLY_CAPACITY = 1;
export const MAX_WEEKLY_CAPACITY = 999;
export const MIN_JOB_TITLE_LENGTH = 2;
export const MAX_JOB_TITLE_LENGTH = 80;

/** Rótulo curto exibido ao lado dos números (h, min, cliques, atendimentos). */
export function normalizeEffortUnitLabel(raw?: string | null): string {
  const trimmed = (raw ?? '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return DEFAULT_EFFORT_UNIT_LABEL;
  return trimmed.slice(0, EFFORT_UNIT_LABEL_MAX_LENGTH);
}

export function validateEffortUnitLabel(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    throw new Error('Informe como chamar o número (ex.: h, min, cliques, atendimentos).');
  }
  if (trimmed.length > EFFORT_UNIT_LABEL_MAX_LENGTH) {
    throw new Error(`Use no máximo ${EFFORT_UNIT_LABEL_MAX_LENGTH} caracteres.`);
  }
  return trimmed;
}

export function formatEffortValue(value: number, unitLabel?: string | null, digits = 1): string {
  const n = Number(value);
  const amount = Number.isFinite(n)
    ? Math.abs(n - Math.round(n)) < 1e-9
      ? String(Math.round(n))
      : n.toFixed(digits)
    : '0';
  return `${amount} ${normalizeEffortUnitLabel(unitLabel)}`;
}

export function normalizeEffortMetricKind(raw?: string | null): EffortMetricKind {
  return raw === 'other' ? 'other' : DEFAULT_EFFORT_METRIC_KIND;
}

export function usesTimeEffortMetric(
  organization?: Pick<Organization, 'effortMetricKind'> | null,
): boolean {
  return normalizeEffortMetricKind(organization?.effortMetricKind) === 'time';
}

export function validateJobTitle(raw: string): string {
  const trimmed = (raw ?? '').trim().replace(/\s+/g, ' ');
  if (trimmed.length < MIN_JOB_TITLE_LENGTH) {
    throw new Error('Informe o cargo do convidado.');
  }
  if (trimmed.length > MAX_JOB_TITLE_LENGTH) {
    throw new Error(`O cargo pode ter no máximo ${MAX_JOB_TITLE_LENGTH} caracteres.`);
  }
  return trimmed;
}

export function validateWeeklyCapacity(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number(String(raw ?? '').replace(',', '.').trim());
  if (!Number.isFinite(n) || n < MIN_WEEKLY_CAPACITY || n > MAX_WEEKLY_CAPACITY) {
    throw new Error('Informe a capacidade (1 a 999).');
  }
  return Number(n.toFixed(2));
}

export function validateCapacityPeriod(raw: unknown): CapacityPeriod {
  if (typeof raw === 'string' && (CAPACITY_PERIODS as readonly string[]).includes(raw)) {
    return raw as CapacityPeriod;
  }
  throw new Error('Informe se a capacidade é por dia, semana ou mês.');
}

/** Fração |realizado − esperado| / esperado. Sem estimativa válida devolve 0. */
export function effortVarianceRatio(expected: number, actual: number): number {
  if (!Number.isFinite(expected) || expected <= 0) return 0;
  if (!Number.isFinite(actual) || actual <= 0) return 0;
  return Math.abs(actual - expected) / expected;
}

export function effortVariancePercent(expected: number, actual: number): number {
  return Math.round(effortVarianceRatio(expected, actual) * 100);
}

export function effortVariesFromEstimate(
  expected: number,
  actual: number,
  threshold = EFFORT_VARIANCE_NOTIFY_RATIO,
): boolean {
  return effortVarianceRatio(expected, actual) >= threshold;
}

export function canEditOrganizationEffortUnit(
  user: Pick<User, 'id' | 'role'>,
  organization: Pick<Organization, 'createdBy'>,
): boolean {
  return user.role === 'manager' && Boolean(organization.createdBy) && organization.createdBy === user.id;
}
