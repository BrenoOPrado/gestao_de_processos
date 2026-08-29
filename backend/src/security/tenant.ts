import { canReceiveActivityEvaluation } from '@ascendra/shared';
import * as db from '../db';
import { badRequest, notFound } from '../errors';

export function isEvaluableUserId(userId: string): boolean {
  const user = db.findUserById(userId);
  return Boolean(user && canReceiveActivityEvaluation(user));
}

export function evaluableUserIds(userIds: string[]): string[] {
  return userIds.filter(isEvaluableUserId);
}

/** Recurso de outra organização (ou inexistente) responde 404 para não vazar existência. */
export function assertUserInOrganization(userId: string, organizationId: string) {
  const user = db.findUserById(userId);
  if (!user || user.organizationId !== organizationId) {
    throw notFound('Não encontrado.');
  }
  return user;
}

export function assertProcessInOrganization(processId: string, organizationId: string) {
  const process = db.findProcessById(processId);
  if (!process || process.organizationId !== organizationId) {
    throw notFound('Processo não encontrado.');
  }
  return process;
}

export function employeesInOrganization(organizationId: string) {
  return db.listUsers()
    .filter((user) => user.organizationId === organizationId && user.role === 'employee')
    .map(db.toPublicUser);
}

export function membersInOrganization(organizationId: string) {
  return db.listUsers()
    .filter((user) => user.organizationId === organizationId)
    .map(db.toPublicUser);
}

export function firstManagerIdInOrganization(organizationId: string): string | undefined {
  return db.listUsers().find(
    (user) => user.organizationId === organizationId && user.role === 'manager',
  )?.id;
}

export function userIdsInOrganization(organizationId: string): Set<string> {
  return new Set(
    db.listUsers().filter((user) => user.organizationId === organizationId).map((user) => user.id),
  );
}

export function assertAssigneesInOrganization(assigneeIds: string[], organizationId: string): void {
  const allowed = userIdsInOrganization(organizationId);
  const foreign = assigneeIds.filter((id) => !allowed.has(id));
  if (foreign.length > 0) {
    throw badRequest('Só é possível atribuir pessoas da mesma organização.');
  }
}
