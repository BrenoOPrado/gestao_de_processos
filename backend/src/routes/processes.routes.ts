import { FastifyInstance } from 'fastify';
import { ProcessFormValues } from '@ascendra/shared';
import * as processes from '../services/processes.service';
import * as comments from '../services/comments.service';
import { getActor } from '../security/auth-guard';
import { forbidden, notFound } from '../errors';
import {
  loadActorUser,
  requireCanCreateProcesses,
  requireCanDeleteProcess,
  requireCanEditProcess,
} from '../security/access';
import { firstManagerIdInOrganization } from '../security/tenant';

interface SaveProcessBody {
  form: ProcessFormValues;
  organizationId?: string;
  managerId?: string;
  expectedUpdatedAt?: string;
}

export async function processesRoutes(app: FastifyInstance) {
  app.get('/processes', async (request) => {
    const user = loadActorUser(request);
    return processes.listProcessesWithProgress(user.organizationId, user);
  });

  app.get<{ Params: { id: string } }>('/processes/:id', async (request) => {
    const user = loadActorUser(request);
    const process = processes.getProcessWithSteps(request.params.id, user.organizationId);
    if (user.role !== 'manager' && (process.createdBy ?? process.managerId) !== user.id) {
      throw notFound('Processo não encontrado.');
    }
    return process;
  });

  app.post<{ Body: SaveProcessBody }>('/processes', async (request, reply) => {
    const user = requireCanCreateProcesses(request);
    const managerId =
      user.role === 'manager'
        ? user.id
        : firstManagerIdInOrganization(user.organizationId) ?? user.id;
    const saved = processes.saveProcessForm(request.body.form, {
      organizationId: user.organizationId,
      managerId,
      createdBy: user.id,
    });
    reply.code(201);
    return saved;
  });

  app.put<{ Params: { id: string }; Body: SaveProcessBody }>(
    '/processes/:id',
    async (request) => {
      const user = loadActorUser(request);
      const existing = processes.getProcessWithSteps(request.params.id, user.organizationId);
      requireCanEditProcess(request, existing);
      return processes.saveProcessForm(request.body.form, {
        organizationId: user.organizationId,
        managerId: user.id,
        createdBy: user.id,
        processId: request.params.id,
        expectedUpdatedAt: request.body.expectedUpdatedAt,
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
      userId?: string;
    };
  }>('/processes/activate-reactive', async (request, reply) => {
    const actor = getActor(request);
    const saved = processes.activateReactiveProcess({
      ...request.body,
      userId: actor.userId,
    });
    reply.code(201);
    return saved;
  });

  app.get<{ Params: { id: string } }>('/processes/:id/distribution', async (request) => {
    const user = loadActorUser(request);
    const existing = processes.getProcessWithSteps(request.params.id, user.organizationId);
    requireCanEditProcess(request, existing);
    return processes.getProcessDistributionAnalysis(request.params.id, user.organizationId);
  });

  app.get<{ Params: { id: string } }>('/processes/:id/distribution/validation', async (request) => {
    const user = loadActorUser(request);
    const existing = processes.getProcessWithSteps(request.params.id, user.organizationId);
    requireCanEditProcess(request, existing);
    return processes.validateProcessDistribution(request.params.id, user.organizationId);
  });

  app.put<{ Params: { id: string }; Body: { assignees: Record<string, string[]>; expectedUpdatedAt?: string } }>(
    '/processes/:id/distribution',
    async (request) => {
      const user = loadActorUser(request);
      const existing = processes.getProcessWithSteps(request.params.id, user.organizationId);
      requireCanEditProcess(request, existing);
      return processes.applyDistribution(
        request.params.id,
        request.body?.assignees ?? {},
        user.organizationId,
        user.id,
        request.body?.expectedUpdatedAt,
      );
    },
  );

  app.post<{
    Params: { id: string };
    Body: { managerId?: string; mode?: 'evaluate' | 'disregard' };
  }>('/processes/:id/delete', async (request) => {
    const user = loadActorUser(request);
    const existing = processes.getProcessWithSteps(request.params.id, user.organizationId);
    requireCanDeleteProcess(request, existing);
    return processes.deleteProcess(
      request.params.id,
      user.id,
      user.organizationId,
      request.body.mode,
    );
  });

  app.post<{ Params: { id: string }; Body: { managerId?: string } }>(
    '/processes/:id/restore',
    async (request) => {
      const user = loadActorUser(request);
      const existing = processes.getProcessWithSteps(request.params.id, user.organizationId);
      requireCanDeleteProcess(request, existing);
      return processes.restoreProcess(request.params.id, user.id, user.organizationId);
    },
  );

  app.get<{ Params: { stepId: string } }>('/steps/:stepId/previous', async (request) => {
    const actor = getActor(request);
    return processes.getPreviousStepsForReport(request.params.stepId, actor.organizationId);
  });

  app.post<{
    Params: { stepId: string };
    Body: {
      userId?: string;
      actualHours: number;
      expectedUpdatedAt?: string;
      inheritedProblem?: { attributedStepId: string; description: string };
    };
  }>('/steps/:stepId/complete', async (request) => {
    const actor = getActor(request);
    if (request.body.userId && request.body.userId !== actor.userId) {
      throw forbidden('Não é permitido concluir etapa em nome de outro usuário.');
    }
    return processes.completeStep({
      stepId: request.params.stepId,
      userId: actor.userId,
      actualHours: request.body.actualHours,
      expectedUpdatedAt: request.body.expectedUpdatedAt,
      inheritedProblem: request.body.inheritedProblem,
    });
  });

  app.post<{
    Params: { stepId: string };
    Body: { onBehalfUserId: string; actualHours: number; expectedUpdatedAt?: string };
  }>('/steps/:stepId/complete-on-behalf', async (request) => {
    const actor = getActor(request);
    return processes.completeStepOnBehalf({
      stepId: request.params.stepId,
      actorId: actor.userId,
      onBehalfUserId: request.body.onBehalfUserId,
      actualHours: request.body.actualHours,
      expectedUpdatedAt: request.body.expectedUpdatedAt,
    });
  });

  app.get<{ Params: { processId: string; stepId: string } }>(
    '/processes/:processId/steps/:stepId/comments',
    async (request) => {
      const actor = getActor(request);
      return comments.listStepComments(request.params.processId, request.params.stepId, actor.userId);
    },
  );

  app.post<{ Params: { processId: string; stepId: string }; Body: { content: string } }>(
    '/processes/:processId/steps/:stepId/comments',
    async (request) => {
      const actor = getActor(request);
      return comments.createStepComment({
        processId: request.params.processId,
        stepId: request.params.stepId,
        userId: actor.userId,
        content: request.body.content,
      });
    },
  );

  app.patch<{ Params: { commentId: string }; Body: { content: string } }>(
    '/step-comments/:commentId',
    async (request) => {
      const actor = getActor(request);
      return comments.updateStepComment({
        commentId: request.params.commentId,
        userId: actor.userId,
        content: request.body.content,
      });
    },
  );

  app.delete<{ Params: { commentId: string } }>('/step-comments/:commentId', async (request) => {
    const actor = getActor(request);
    return comments.deleteStepComment({
      commentId: request.params.commentId,
      userId: actor.userId,
    });
  });
}
