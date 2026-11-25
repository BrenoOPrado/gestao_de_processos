import {
  getStepAssigneeIds,
  isOffboardingExpired,
  isUserAssignedToStep,
  User,
} from '@ascendra/shared';
import * as db from '../db';
import { badRequest } from '../errors';
import { assertUserInOrganization } from '../security/tenant';

/** Etapas que ainda podem ter o colaborador como responsável. */
const OPEN_STEP_STATUSES = new Set(['pending', 'assigned', 'in_progress', 'blocked']);

/**
 * Desliga um colaborador da organização.
 *
 * Nas etapas em andamento, ele é removido da lista de responsáveis:
 * - se a etapa tinha outros responsáveis, eles continuam com ela;
 * - se ele era o único, a etapa volta a ficar sem responsável (status pendente).
 *
 * A conta fica por 7 dias apenas para exportar o PDF do perfil; depois é removida
 * (ver `purgeExpiredOffboardings`).
 */
export function offboardEmployee(input: {
  managerId: string;
  organizationId: string;
  userId: string;
  now?: Date;
}): User {
  const target = assertUserInOrganization(input.userId, input.organizationId);
  if (target.role !== 'employee') {
    throw badRequest('Só colaboradores podem ser desligados.');
  }
  if (target.offboardedAt) {
    throw badRequest('Este colaborador já foi desligado.');
  }

  const openSteps = db.database.steps.filter(
    (step) => OPEN_STEP_STATUSES.has(step.status) && isUserAssignedToStep(step, input.userId),
  );
  for (const step of openSteps) {
    const remaining = getStepAssigneeIds(step).filter((id) => id !== input.userId);
    const status =
      remaining.length === 0 && step.status === 'assigned' ? 'pending' : step.status;
    db.updateStep(step.id, {
      assigneeIds: remaining,
      assigneeId: remaining[0],
      status,
    });
    db.cancelPendingOverloadConsent(step.processId, step.id, input.userId);
  }

  const now = (input.now ?? new Date()).toISOString();
  const updated = {
    ...target,
    offboardedAt: now,
    offboardedBy: input.managerId,
    updatedAt: now,
  };
  db.replaceUser(updated);
  return db.toPublicUser(updated);
}

/** Remove as contas desligadas há mais de 7 dias. Retorna quantas foram removidas. */
export function purgeExpiredOffboardings(now = new Date()): number {
  const expired = db.database.users.filter((user) => isOffboardingExpired(user, now));
  for (const user of expired) {
    db.deleteUserAccount(user.id);
  }
  return expired.length;
}
