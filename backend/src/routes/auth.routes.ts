import { FastifyInstance } from 'fastify';
import * as auth from '../services/auth.service';

export async function authRoutes(app: FastifyInstance) {
  app.post<{ Body: { email?: string; password?: string } }>('/auth/login', async (request) => {
    const { email, password } = request.body ?? {};
    return auth.authenticate(email ?? '', password ?? '');
  });

  app.post<{ Body: { role?: 'manager' | 'employee' } }>('/auth/demo', async (request) => {
    return auth.demoSession(request.body?.role ?? 'manager');
  });

  app.get<{ Params: { id: string } }>('/auth/users/:id', async (request) => {
    return { user: auth.getUser(request.params.id) };
  });
}
