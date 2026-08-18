import { FastifyInstance } from 'fastify';
import * as notifications from '../services/notifications.service';

export async function notificationsRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { userId?: string } }>('/notifications', async (request) =>
    notifications.listNotificationsForUser(request.query.userId ?? ''),
  );

  app.post<{ Querystring: { userId?: string } }>('/notifications/read-all', async (request) =>
    notifications.markAllNotificationsReadForUser(request.query.userId ?? ''),
  );

  app.delete<{ Params: { id: string }; Querystring: { userId?: string } }>(
    '/notifications/:id',
    async (request) =>
      notifications.dismissNotificationForUser(request.params.id, request.query.userId ?? ''),
  );

  app.post<{ Querystring: { userId?: string } }>('/notifications/clear-all', async (request) =>
    notifications.clearNotificationsForUser(request.query.userId ?? ''),
  );
}
