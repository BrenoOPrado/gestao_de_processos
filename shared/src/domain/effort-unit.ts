import { EffortMetricKind, Organization, User } from '../types';

export const DEFAULT_EFFORT_UNIT_LABEL = 'h';
export const DEFAULT_EFFORT_METRIC_KIND: EffortMetricKind = 'time';
export const EFFORT_UNIT_LABEL_MAX_LENGTH = 24;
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
    throw new Error('Informe a carga semanal (1 a 999).');
  }
  return Number(n.toFixed(2));
}

export function canEditOrganizationEffortUnit(
  user: Pick<User, 'id' | 'role'>,
  organization: Pick<Organization, 'createdBy'>,
): boolean {
  return user.role === 'manager' && Boolean(organization.createdBy) && organization.createdBy === user.id;
}
