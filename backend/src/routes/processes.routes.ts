import { FastifyInstance } from 'fastify';
import { ProcessFormValues } from '@ascendra/shared';
import * as processes from '../services/processes.service';

interface SaveProcessBody {
  form: ProcessFormValues;
  organizationId: string;
  managerId: string;
}

export async function processesRoutes(app: FastifyInstance) {
  app.get('/processes', async () => processes.listProcessesWithProgress());

  app.get<{ Params: { id: string } }>('/processes/:id', async (request) =>
    processes.getProcessWithSteps(request.params.id),
  );

  app.post<{ Body: SaveProcessBody }>('/processes', async (request, reply) => {
    const { form, organizationId, managerId } = request.body;
    const saved = processes.saveProcessForm(form, { organizationId, managerId });
    reply.code(201);
    return saved;
  });

  app.put<{ Params: { id: string }; Body: SaveProcessBody }>(
    '/processes/:id',
    async (request) => {
      const { form, organizationId, managerId } = request.body;
      return processes.saveProcessForm(form, {
        organizationId,
        managerId,
        processId: request.params.id,
      });
    },
  );

  app.post<{
    Body: {
      templateId: string;
      title: string;
      instanceDescription: string;
      deadline?: string;
      assigneeIds?: string[];
      userId: string;
    };
  }>('/processes/activate-reactive', async (request, reply) => {
    const saved = processes.activateReactiveProcess(request.body);
    reply.code(201);
    return saved;
  });

  app.get<{ Params: { id: string } }>('/processes/:id/distribution', async (request) =>
    processes.getProcessDistributionAnalysis(request.params.id),
  );

  app.get<{ Params: { id: string } }>('/processes/:id/distribution/validation', async (request) =>
    processes.validateProcessDistribution(request.params.id),
  );

  app.put<{ Params: { id: string }; Body: { assignees: Record<string, string[]> } }>(
    '/processes/:id/distribution',
    async (request) =>
      processes.applyDistribution(request.params.id, request.body?.assignees ?? {}),
  );

  app.post<{
    Params: { id: string };
    Body: { managerId: string; mode?: 'evaluate' | 'disregard' };
  }>('/processes/:id/delete', async (request) =>
    processes.deleteProcess(request.params.id, request.body.managerId, request.body.mode),
  );

  app.post<{ Params: { id: string }; Body: { managerId: string } }>(
    '/processes/:id/restore',
    async (request) => processes.restoreProcess(request.params.id, request.body.managerId),
  );

  // Etapas
  app.get<{ Params: { stepId: string } }>('/steps/:stepId/previous', async (request) =>
    processes.getPreviousStepsForReport(request.params.stepId),
  );

  app.post<{
    Params: { stepId: string };
    Body: {
      userId: string;
      actualHours: number;
      inheritedProblem?: { attributedStepId: string; description: string };
    };
  }>('/steps/:stepId/complete', async (request) =>
    processes.completeStep({
      stepId: request.params.stepId,
      userId: request.body.userId,
      actualHours: request.body.actualHours,
      inheritedProblem: request.body.inheritedProblem,
    }),
  );
}
