import { FastifyInstance } from 'fastify';
import * as processes from '../services/processes.service';
import * as db from '../db';

export async function teamRoutes(app: FastifyInstance) {
  app.get('/team', async () => processes.getTeam());

  app.get<{ Querystring: { exclude?: string; threshold?: string } }>(
    '/team/available',
    async (request) => {
      const threshold = request.query.threshold ? Number(request.query.threshold) : 75;
      return processes.listAvailableTeamMembers(request.query.exclude, threshold);
    },
  );

  app.get<{ Params: { userId: string } }>('/users/:userId/deletion-consents', async (request) =>
    processes.listDeletionConsentsForUser(request.params.userId),
  );

  app.post<{
    Params: { consentId: string };
    Body: { userId: string; decision: 'request_evaluation' | 'agree_disregard'; processId?: string };
  }>('/deletion-consents/:consentId/respond', async (request) =>
    processes.respondDeletionConsent(
      request.params.consentId,
      request.body.userId,
      request.body.decision,
      request.body.processId,
    ),
  );

  // Carga de trabalho e visão do colaborador
  app.get<{ Params: { userId: string } }>('/users/:userId/related-processes', async (request) =>
    processes.listRelatedProcessesForUser(request.params.userId),
  );

  app.get<{ Params: { userId: string } }>('/users/:userId/reactive-templates', async (request) =>
    processes.listReactiveTemplatesForUser(request.params.userId),
  );

  app.get<{ Params: { userId: string; processId: string } }>(
    '/users/:userId/processes/:processId/detail',
    async (request) =>
      processes.getProcessDetailForUser(request.params.processId, request.params.userId),
  );

  app.get<{ Params: { userId: string } }>('/users/:userId/active-steps', async (request) =>
    processes.listActiveStepsForUserView(request.params.userId),
  );

  app.get<{ Params: { userId: string } }>('/users/:userId/workload', async (request) =>
    processes.getUserWorkloadByProcess(request.params.userId),
  );

  app.get<{ Params: { userId: string } }>('/users/:userId/workload/detail', async (request) =>
    processes.getUserWorkloadDetail(request.params.userId),
  );

  // Perfil / eficiência
  app.get<{ Params: { userId: string } }>('/users/:userId/efficiency', async (request) =>
    processes.getTeamEfficiency(request.params.userId),
  );

  app.get<{ Params: { userId: string } }>('/users/:userId/individual-records', async (request) =>
    db.listIndividualRecords(request.params.userId),
  );

  // Análises do gestor: eficiência mensal por colaborador (para gráficos)
  app.get('/analytics/monthly-efficiency', async () => processes.listMonthlyEfficiency());
}
