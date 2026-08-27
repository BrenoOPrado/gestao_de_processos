import {
  User,
  UserPermissions,
  Process,
  canCreateProcesses,
  canDeleteProcess,
  canEditProcess,
} from '@ascendra/shared';
import { FastifyRequest } from 'fastify';
import * as db from '../db';
import { forbidden, unauthorized } from '../errors';
import { getActor } from './auth-guard';

export function loadActorUser(request: FastifyRequest): User {
  const actor = getActor(request);
  const stored = db.findUserById(actor.userId);
  if (!stored || stored.organizationId !== actor.organizationId) {
    throw unauthorized('Sessão inválida.');
  }
  return db.toPublicUser(stored);
}

export function requireCanCreateProcesses(request: FastifyRequest): User {
  const user = loadActorUser(request);
  if (!canCreateProcesses(user)) {
    throw forbidden('O gestor não liberou a criação de processos para você.');
  }
  return user;
}

export function requireCanEditProcess(request: FastifyRequest, process: Process): User {
  const user = loadActorUser(request);
  if (!canEditProcess(user, process)) {
    throw forbidden('Você não pode editar este processo.');
  }
  return user;
}

export function requireCanDeleteProcess(request: FastifyRequest, process: Process): User {
  const user = loadActorUser(request);
  if (!canDeleteProcess(user, process)) {
    throw forbidden('Você não pode excluir este processo.');
  }
  return user;
}

export function normalizeEmployeePermissions(input: Partial<UserPermissions> | undefined): UserPermissions {
  return {
    createProcesses: Boolean(input?.createProcesses),
    editOwnProcesses: Boolean(input?.editOwnProcesses),
    deleteOwnProcesses: Boolean(input?.deleteOwnProcesses),
  };
}
