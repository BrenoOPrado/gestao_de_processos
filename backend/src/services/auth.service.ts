import { User, UserPermissions } from '@ascendra/shared';
import * as db from '../db';
import { badRequest, notFound, unauthorized } from '../errors';
import { hashPassword, isHashedPassword, verifyPassword } from '../security/passwords';
import { assertLoginAllowed, clearLoginFailures, registerLoginFailure } from '../security/rate-limit';
import { AuthActor, issueToken } from '../security/tokens';
import { normalizeEmployeePermissions } from '../security/access';
import { notifyRecipients } from './notifications.service';

export interface AuthResult {
  user: User;
  token: string;
}

function tokenForUser(user: { id: string; role: User['role']; organizationId: string }): string {
  return issueToken({
    userId: user.id,
    role: user.role,
    organizationId: user.organizationId,
  });
}

export async function authenticate(email: string, password: string): Promise<AuthResult> {
  const normalized = email.trim();
  if (!normalized || !password) {
    throw unauthorized('E-mail ou senha inválidos.');
  }

  assertLoginAllowed(normalized);

  const stored = db.findUserByEmail(normalized);
  if (!stored) {
    registerLoginFailure(normalized);
    throw unauthorized('E-mail ou senha inválidos.');
  }

  if (!isHashedPassword(stored.password)) {
    stored.password = await hashPassword(stored.password);
  }

  const valid = await verifyPassword(password, stored.password);
  if (!valid) {
    registerLoginFailure(normalized);
    throw unauthorized('E-mail ou senha inválidos.');
  }

  clearLoginFailures(normalized);
  const user = db.toPublicUser(stored);
  return { user, token: tokenForUser(user) };
}

export function demoSession(role: 'manager' | 'employee' = 'manager'): AuthResult {
  const id = role === 'manager' ? 'user-manager' : 'user-nayra';
  const user = db.findUserById(id) ?? db.findUserById('user-manager');
  if (!user) {
    throw notFound('Usuário de demonstração não encontrado.');
  }
  const publicUser = db.toPublicUser(user);
  return { user: publicUser, token: tokenForUser(publicUser) };
}

export function getUser(id: string): User {
  const user = db.findUserById(id);
  if (!user) {
    throw notFound('Usuário não encontrado.');
  }
  return db.toPublicUser(user);
}

export function getSessionUser(actor: AuthActor): User {
  return getUser(actor.userId);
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
