import { FastifyInstance } from 'fastify';
import { UserPermissions } from '@ascendra/shared';
import * as processes from '../services/processes.service';
import * as auth from '../services/auth.service';
import * as offboarding from '../services/offboarding.service';
import { getActor, requireManager, requireSelfOrManager } from '../security/auth-guard';
import { publicRecord } from '../security/feedback-crypto';
import { listVerifiedRecordsForUser } from '../services/integrity-query';
import { assertUserInOrganization } from '../security/tenant';

export async function teamRoutes(app: FastifyInstance) {
  app.get('/team', async (request) => {
    const actor = getActor(request);
    return processes.getTeam(actor.organizationId);
  });

  app.post<{ Params: { userId: string } }>('/team/:userId/offboard', async (request, reply) => {
    const actor = requireManager(request);
    const user = offboarding.offboardEmployee({
      managerId: actor.userId,
      organizationId: actor.organizationId,
      userId: request.params.userId,
    });
    reply.code(200);
    return user;
  });

  app.patch<{ Params: { userId: string }; Body: Partial<UserPermissions> }>(
    '/users/:userId/permissions',
    async (request) => {
      const actor = requireManager(request);
      return auth.updateEmployeePermissions(
        actor.organizationId,
        actor.userId,
        request.params.userId,
        request.body ?? {},
      );
    },
  );

  app.get<{ Querystring: { exclude?: string; threshold?: string } }>(
    '/team/available',
    async (request) => {
      const actor = requireManager(request);
      const threshold = request.query.threshold ? Number(request.query.threshold) : 75;
      return processes.listAvailableTeamMembers(
        actor.organizationId,
        request.query.exclude,
        threshold,
      );
    },
  );

  app.get<{ Params: { userId: string } }>('/users/:userId/deletion-consents', async (request) => {
    requireSelfOrManager(request, request.params.userId);
    return processes.listDeletionConsentsForUser(request.params.userId);
  });

  app.get<{ Params: { userId: string } }>('/users/:userId/overload-consents', async (request) => {
    requireSelfOrManager(request, request.params.userId);
    return processes.listOverloadConsentsForUser(request.params.userId);
  });

  app.post<{
    Params: { consentId: string };
    Body: { decision: 'accepted' | 'declined'; message?: string };
  }>('/overload-consents/:consentId/respond', async (request) => {
    const actor = getActor(request);
    return processes.respondOverloadConsent(
      request.params.consentId,
      actor.userId,
      request.body.decision,
      request.body.message ?? '',
    );
  });

  app.post<{
    Params: { consentId: string };
    Body: { userId?: string; decision: 'request_evaluation' | 'agree_disregard'; processId?: string };
  }>('/deletion-consents/:consentId/respond', async (request) => {
    const actor = getActor(request);
    return processes.respondDeletionConsent(
      request.params.consentId,
      actor.userId,
      request.body.decision,
      request.body.processId,
    );
  });

  app.get<{ Params: { userId: string } }>('/users/:userId/related-processes', async (request) => {
    requireSelfOrManager(request, request.params.userId);
    return processes.listRelatedProcessesForUser(request.params.userId);
  });

  app.get<{ Params: { userId: string } }>('/users/:userId/reactive-templates', async (request) => {
    requireSelfOrManager(request, request.params.userId);
    return processes.listReactiveTemplatesForUser(request.params.userId);
  });

  app.get<{ Params: { userId: string; processId: string } }>(
    '/users/:userId/processes/:processId/detail',
    async (request) => {
      requireSelfOrManager(request, request.params.userId);
      return processes.getProcessDetailForUser(request.params.processId, request.params.userId);
    },
  );

  app.get<{ Params: { userId: string } }>('/users/:userId/active-steps', async (request) => {
    requireSelfOrManager(request, request.params.userId);
    return processes.listActiveStepsForUserView(request.params.userId);
  });

  app.get<{ Params: { userId: string } }>('/users/:userId/workload', async (request) => {
    requireSelfOrManager(request, request.params.userId);
    return processes.getUserWorkloadByProcess(request.params.userId);
  });

  app.get<{ Params: { userId: string } }>('/users/:userId/workload/detail', async (request) => {
    const actor = requireManager(request);
    assertUserInOrganization(request.params.userId, actor.organizationId);
    return processes.getUserWorkloadDetail(request.params.userId);
  });

  app.get<{ Params: { userId: string } }>('/users/:userId/efficiency', async (request) => {
    requireSelfOrManager(request, request.params.userId);
    return processes.getTeamEfficiency(request.params.userId);
  });

  app.get<{ Params: { userId: string } }>('/users/:userId/individual-records', async (request) => {
    requireSelfOrManager(request, request.params.userId);
    return listVerifiedRecordsForUser(request.params.userId).map(publicRecord);
  });

  app.get<{ Params: { userId: string } }>('/users/:userId/proxy-consents', async (request) => {
    requireSelfOrManager(request, request.params.userId);
    return processes.listProxyConsentsForUser(request.params.userId);
  });

  app.post<{
    Params: { consentId: string };
    Body: { decision: 'agreed' | 'disagreed' };
  }>('/proxy-consents/:consentId/respond', async (request) => {
    const actor = getActor(request);
    return processes.respondProxyCompletion(
      request.params.consentId,
      actor.userId,
      request.body.decision,
    );
  });

  app.get('/analytics/monthly-efficiency', async (request) => {
    const actor = requireManager(request);
    return processes.listMonthlyEfficiency(actor.organizationId);
  });
}
