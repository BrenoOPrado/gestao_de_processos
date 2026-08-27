import { FastifyInstance } from 'fastify';
import * as notifications from '../services/notifications.service';
import { getActor } from '../security/auth-guard';

export async function notificationsRoutes(app: FastifyInstance) {
  app.get('/notifications', async (request) =>
    notifications.listNotificationsForUser(getActor(request).userId),
  );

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
