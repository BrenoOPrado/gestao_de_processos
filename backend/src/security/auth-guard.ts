import { FastifyReply, FastifyRequest } from 'fastify';
import { isOffboardedRouteAllowed, UserRole } from '@ascendra/shared';
import * as db from '../db';
import { forbidden, unauthorized } from '../errors';
import { assertUserInOrganization } from './tenant';
import { AuthActor, verifyToken } from './tokens';

export function getActor(request: FastifyRequest): AuthActor {
  if (!request.auth) throw unauthorized('Faça login para continuar.');
  return request.auth;
}

export function requireRole(request: FastifyRequest, role: UserRole): AuthActor {
  const actor = getActor(request);
  if (actor.role !== role) {
    throw forbidden(role === 'manager' ? 'Acesso restrito ao gestor.' : 'Acesso restrito ao colaborador.');
  }
  return actor;
}

export function requireManager(request: FastifyRequest): AuthActor {
  return requireRole(request, 'manager');
}

export function requireSelfOrManager(request: FastifyRequest, userId: string): AuthActor {
  const actor = getActor(request);
  assertUserInOrganization(userId, actor.organizationId);
  if (actor.userId !== userId && actor.role !== 'manager') {
    throw forbidden('Você não pode acessar dados de outro colaborador.');
  }
  return actor;
}

export async function authenticateRequest(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  if (request.routeOptions.config.public) return;

  const header = request.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    throw unauthorized('Faça login para continuar.');
  }

  let actor: AuthActor;
  try {
    actor = verifyToken(token);
  } catch (error) {
    throw unauthorized(error instanceof Error ? error.message : 'Sessão inválida.');
  }

  // A conta removida (ou desligada e expirada) perde a sessão imediatamente.
  const user = db.findUserById(actor.userId);
  if (!user || user.organizationId !== actor.organizationId) {
    throw unauthorized('Sessão inválida.');
  }
  // Colaborador desligado só acessa o próprio perfil e o PDF (ver OFFBOARDED_ALLOWED_ROUTES).
  if (user.offboardedAt && !isOffboardedRouteAllowed(request.method, request.routeOptions.url ?? '')) {
    throw forbidden('Sua conta foi desligada desta organização. Você ainda pode exportar seu perfil em PDF.');
  }

  request.auth = actor;
}
