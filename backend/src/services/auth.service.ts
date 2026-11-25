import { User, UserPermissions, Organization, normalizeThemePreference, normalizeFontSizePreference, normalizeLanguagePreference } from '@ascendra/shared';
import * as db from '../db';
import { badRequest, notFound, serviceUnavailable, unauthorized } from '../errors';
import { sendPasswordResetEmail } from '../mail';
import { isSmtpConfigured } from '../config';
import { assertPasswordPair, hashPassword, isHashedPassword, verifyPassword } from '../security/passwords';
import { assertResetRequestAllowed, consumeResetCode, discardResetCode, issueResetCode } from '../security/password-reset';
import { assertLoginAllowed, clearLoginFailures, registerLoginFailure } from '../security/rate-limit';
import { AuthActor, issueToken } from '../security/tokens';
import { normalizeEmployeePermissions } from '../security/access';
import { notifyRecipients } from './notifications.service';
import * as organizations from './organizations.service';
import { purgeExpiredOffboardings } from './offboarding.service';

export interface AuthResult {
  user: User;
  token: string;
  organization: Organization;
}

function tokenForUser(user: { id: string; role: User['role']; organizationId: string }): string {
  return issueToken({
    userId: user.id,
    role: user.role,
    organizationId: user.organizationId,
  });
}

export function toAuthResult(user: User): AuthResult {
  return {
    user,
    token: tokenForUser(user),
    organization: organizations.getOrganization(user.organizationId),
  };
}

export async function authenticate(email: string, password: string): Promise<AuthResult> {
  const normalized = email.trim();
  if (!normalized || !password) {
    throw unauthorized('E-mail ou senha inválidos.');
  }

  assertLoginAllowed(normalized);
  // Contas desligadas há mais de 7 dias já foram removidas quando alguém tenta entrar.
  purgeExpiredOffboardings();

  const stored = db.findUserByEmail(normalized);
  if (!stored) {
    registerLoginFailure(normalized);
    throw unauthorized('E-mail ou senha inválidos.');
  }

  if (!isHashedPassword(stored.password)) {
    stored.password = await hashPassword(stored.password);
    db.replaceUser(stored);
  }

  const valid = await verifyPassword(password, stored.password);
  if (!valid) {
    registerLoginFailure(normalized);
    throw unauthorized('E-mail ou senha inválidos.');
  }

  clearLoginFailures(normalized);
  return toAuthResult(db.toPublicUser(stored));
}

export function getUser(id: string): User {
  const user = db.findUserById(id);
  if (!user) {
    throw notFound('Usuário não encontrado.');
  }
  return db.toPublicUser(user);
}

export function getSession(actor: AuthActor): { user: User; organization: Organization } {
  const user = getUser(actor.userId);
  return {
    user,
    organization: organizations.getOrganization(user.organizationId),
  };
}

export function previewAccountDeletion(actor: AuthActor): { deletesOrganization: boolean } {
  try {
    return db.previewAccountDeletion(actor.userId);
  } catch {
    throw notFound('Usuário não encontrado.');
  }
}

export function deleteAccount(actor: AuthActor): { deletedOrganization: boolean } {
  try {
    return db.deleteUserAccount(actor.userId);
  } catch {
    throw notFound('Usuário não encontrado.');
  }
}

export function updateThemePreference(
  actor: AuthActor,
  rawPreference?: string,
): { user: User; organization: Organization } {
  return updateAppearance(actor, { themePreference: rawPreference });
}

export function updateAppearance(
  actor: AuthActor,
  input: { themePreference?: string; fontSizePreference?: string; languagePreference?: string },
): { user: User; organization: Organization } {
  const stored = db.findUserById(actor.userId);
  if (!stored || stored.organizationId !== actor.organizationId) {
    throw notFound('Não encontrado.');
  }
  db.replaceUser({
    ...stored,
    themePreference:
      input.themePreference !== undefined
        ? normalizeThemePreference(input.themePreference)
        : stored.themePreference,
    fontSizePreference:
      input.fontSizePreference !== undefined
        ? normalizeFontSizePreference(input.fontSizePreference)
        : stored.fontSizePreference,
    languagePreference:
      input.languagePreference !== undefined
        ? normalizeLanguagePreference(input.languagePreference)
        : stored.languagePreference,
    updatedAt: new Date().toISOString(),
  });
  return getSession(actor);
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function requestPasswordReset(email: string): Promise<{ ok: true }> {
  const normalized = normalizeEmail(email);
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw badRequest('Informe um e-mail válido.');
  }

  const stored = db.findUserByEmail(normalized);
  if (!stored) {
    throw notFound('Não existe uma conta com este e-mail.');
  }

  if (!isSmtpConfigured()) {
    throw serviceUnavailable(
      'O envio de e-mail não está configurado. Defina SMTP_HOST, SMTP_USER e SMTP_PASS em backend/.env e reinicie a API.',
    );
  }

  assertResetRequestAllowed(normalized);
  const issued = issueResetCode(normalized);
  try {
    await sendPasswordResetEmail({ to: stored.email, code: issued.code, expiresAt: issued.expiresAt });
  } catch (error) {
    discardResetCode(normalized);
    throw error;
  }
  return { ok: true };
}

export async function resetPassword(input: {
  email: string;
  code: string;
  password: string;
  confirmPassword: string;
}): Promise<{ ok: true }> {
  const normalized = normalizeEmail(input.email);
  if (!normalized) {
    throw badRequest('Informe um e-mail válido.');
  }
  assertPasswordPair(input.password, input.confirmPassword);
  consumeResetCode(normalized, input.code);

  const stored = db.findUserByEmail(normalized);
  if (!stored) {
    throw badRequest('Código inválido ou expirado.');
  }

  db.replaceUser({
    ...stored,
    password: await hashPassword(input.password),
    updatedAt: new Date().toISOString(),
  });
  clearLoginFailures(normalized);
  return { ok: true };
}

export async function changePassword(
  actor: AuthActor,
  input: { currentPassword: string; password: string; confirmPassword: string },
): Promise<{ ok: true }> {
  assertPasswordPair(input.password, input.confirmPassword);
  const stored = db.findUserById(actor.userId);
  if (!stored || stored.organizationId !== actor.organizationId) {
    throw notFound('Usuário não encontrado.');
  }
  if (!input.currentPassword || !(await verifyPassword(input.currentPassword, stored.password))) {
    throw unauthorized('Senha atual incorreta.');
  }

  db.replaceUser({
    ...stored,
    password: await hashPassword(input.password),
    updatedAt: new Date().toISOString(),
  });
  return { ok: true };
}

export function updateEmployeePermissions(
  organizationId: string,
  actorId: string,
  userId: string,
  input: Partial<UserPermissions>,
): User {
  const stored = db.findUserById(userId);
  if (!stored || stored.organizationId !== organizationId) {
    throw notFound('Não encontrado.');
  }
  if (stored.role === 'manager') {
    throw badRequest('O gestor já possui acesso completo à gestão de processos.');
  }

  const permissions = normalizeEmployeePermissions(input);
  const updated = db.replaceUser({
    ...stored,
    permissions,
    updatedAt: new Date().toISOString(),
  });

  notifyRecipients([updated.id], {
    type: 'info',
    title: 'Acessos atualizados',
    body: 'O gestor alterou suas permissões de criação, edição ou exclusão de processos.',
    actorId,
  });

  return db.toPublicUser(updated);
}
