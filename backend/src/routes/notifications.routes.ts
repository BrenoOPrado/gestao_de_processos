import { FastifyInstance } from 'fastify';
import * as db from '../db';

export async function notificationsRoutes(app: FastifyInstance) {
  app.get('/notifications', async () => db.listNotifications());

  app.post('/notifications/read-all', async () => db.markAllNotificationsRead());

  app.delete<{ Params: { id: string } }>('/notifications/:id', async (request) =>
    db.dismissNotification(request.params.id),
  );
}
