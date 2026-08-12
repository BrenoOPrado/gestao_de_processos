import { User } from '@ascendra/shared';
import * as db from '../db';
import { notFound, unauthorized } from '../errors';

export interface AuthResult {
  user: User;
}

/** Autentica por e-mail/senha (repositório em memória). */
export function authenticate(email: string, password: string): AuthResult {
  const user = db.findUserByCredentials(email.trim(), password);
  if (!user) {
    throw unauthorized('E-mail ou senha inválidos.');
  }
  return { user: db.toPublicUser(user) };
}

/** Sessão de demonstração por papel (sem senha). */
export function demoSession(role: 'manager' | 'employee' = 'manager'): AuthResult {
  const id = role === 'manager' ? 'user-manager' : 'user-nayra';
  const user = db.findUserById(id) ?? db.findUserById('user-manager');
  if (!user) {
    throw notFound('Usuário de demonstração não encontrado.');
  }
  return { user: db.toPublicUser(user) };
}

export function getUser(id: string): User {
  const user = db.findUserById(id);
  if (!user) {
    throw notFound('Usuário não encontrado.');
  }
  return db.toPublicUser(user);
}
