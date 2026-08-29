import { Organization, User } from '../types';

export const DEFAULT_EFFORT_UNIT_LABEL = 'h';
export const EFFORT_UNIT_LABEL_MAX_LENGTH = 24;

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

export function canEditOrganizationEffortUnit(
  user: Pick<User, 'id' | 'role'>,
  organization: Pick<Organization, 'createdBy'>,
): boolean {
  return user.role === 'manager' && Boolean(organization.createdBy) && organization.createdBy === user.id;
}
