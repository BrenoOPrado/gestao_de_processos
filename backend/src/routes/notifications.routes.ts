import { FastifyInstance } from 'fastify';
import * as notifications from '../services/notifications.service';
import * as reviews from '../services/management-review.service';
import { getActor } from '../security/auth-guard';

export async function notificationsRoutes(app: FastifyInstance) {
  app.get('/notifications', async (request) => {
    const actor = getActor(request);
    reviews.ensureScheduledManagementReviews(actor.organizationId);
    return notifications.listNotificationsForUser(actor.userId);
  });

  app.post('/notifications/read-all', async (request) =>
    notifications.markAllNotificationsReadForUser(getActor(request).userId),
  );

  app.delete<{ Params: { id: string } }>('/notifications/:id', async (request) =>
    notifications.dismissNotificationForUser(request.params.id, getActor(request).userId),
  );

  app.post('/notifications/clear-all', async (request) =>
    notifications.clearNotificationsForUser(getActor(request).userId),
  );
}
