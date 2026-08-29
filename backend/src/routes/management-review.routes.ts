import { FastifyInstance } from 'fastify';
import { ManagementReviewAnswer } from '@ascendra/shared';
import * as reviews from '../services/management-review.service';
import { getActor, requireManager } from '../security/auth-guard';

export async function managementReviewRoutes(app: FastifyInstance) {
  app.get('/management-reviews', async (request) => {
    const actor = requireManager(request);
    return reviews.getManagerDashboard(actor);
  });

  app.get('/management-reviews/pending', async (request) => {
    return reviews.listPendingForEmployee(getActor(request));
  });

  app.get('/management-reviews/team-efficiency', async (request) => {
    const actor = requireManager(request);
    return reviews.listTeamEfficiency(actor.organizationId);
  });

  app.patch<{ Body: { frequency?: unknown } }>('/management-reviews/settings', async (request) => {
    const actor = requireManager(request);
    return reviews.updateSettings(actor, request.body?.frequency);
  });

  app.post<{ Body: { prompt?: unknown } }>('/management-reviews/topics', async (request, reply) => {
    const actor = requireManager(request);
    const topic = reviews.addTopic(actor, request.body?.prompt);
    reply.code(201);
    return topic;
  });

  app.patch<{ Params: { id: string }; Body: { prompt?: unknown } }>(
    '/management-reviews/topics/:id',
    async (request) => {
      const actor = requireManager(request);
      return reviews.updateTopic(actor, request.params.id, request.body?.prompt);
    },
  );

  app.delete<{ Params: { id: string } }>('/management-reviews/topics/:id', async (request) => {
    const actor = requireManager(request);
    reviews.removeTopic(actor, request.params.id);
    return { ok: true };
  });

  app.post('/management-reviews/request', async (request) => {
    const actor = requireManager(request);
    return reviews.requestReview(actor);
  });

  app.post<{ Params: { cycleId: string }; Body: { answers?: ManagementReviewAnswer[] } }>(
    '/management-reviews/:cycleId/respond',
    async (request) => {
      const actor = getActor(request);
      return reviews.submitResponse(actor, request.params.cycleId, request.body?.answers ?? []);
    },
  );
}
