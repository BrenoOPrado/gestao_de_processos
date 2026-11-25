import { OFFBOARDING_RETENTION_DAYS, User } from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;

export function isOffboarded(user: Pick<User, 'offboardedAt'>): boolean {
  return Boolean(user.offboardedAt);
}

/** Data em que a conta desligada é removida (desligamento + retenção). */
export function offboardingRemovalDate(offboardedAt: string): string {
  return new Date(new Date(offboardedAt).getTime() + OFFBOARDING_RETENTION_DAYS * DAY_MS).toISOString();
}

export function isOffboardingExpired(
  user: Pick<User, 'offboardedAt'>,
  now = new Date(),
): boolean {
  if (!user.offboardedAt) return false;
  return now.getTime() >= new Date(offboardingRemovalDate(user.offboardedAt)).getTime();
}

/** Dias restantes até a remoção, arredondados para cima (mínimo 0). */
export function remainingOffboardingDays(
  user: Pick<User, 'offboardedAt'>,
  now = new Date(),
): number {
  if (!user.offboardedAt) return 0;
  const ms = new Date(offboardingRemovalDate(user.offboardedAt)).getTime() - now.getTime();
  return Math.max(0, Math.ceil(ms / DAY_MS));
}

/**
 * Rotas que a conta desligada ainda pode usar: ver o próprio perfil,
 * exportar o PDF (eficiência, histórico e registros) e excluir a própria conta.
 */
const OFFBOARDED_ALLOWED_ROUTES = new Set([
  'GET /api/auth/me',
  'DELETE /api/auth/me',
  'GET /api/auth/me/deletion',
  'GET /api/users/:userId/efficiency',
  'GET /api/users/:userId/feedback-audit',
  'GET /api/users/:userId/individual-records',
]);

export function isOffboardedRouteAllowed(method: string, routeUrl: string): boolean {
  return OFFBOARDED_ALLOWED_ROUTES.has(`${method.toUpperCase()} ${routeUrl}`);
}
