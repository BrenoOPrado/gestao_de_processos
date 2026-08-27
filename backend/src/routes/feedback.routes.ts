import { FastifyInstance } from 'fastify';
import { StepCauseAttribution } from '@ascendra/shared';
import * as feedback from '../services/feedback.service';
import { getActor, requireManager, requireSelfOrManager } from '../security/auth-guard';

export async function feedbackRoutes(app: FastifyInstance) {
  app.get('/inherited-problems/pending', async (request) => {
    const actor = requireManager(request);
    return feedback.listPendingInheritedProblems(actor.organizationId);
  });

  app.get<{ Params: { id: string } }>('/processes/:id/inherited-problems', async (request) => {
    const actor = getActor(request);
    return feedback.listInheritedProblemsForProcess(request.params.id, actor.organizationId);
  });

  app.post<{
    Params: { claimId: string };
    Body: { managerId?: string; decision: 'confirmed' | 'rejected'; managerNote?: string };
  }>('/inherited-problems/:claimId/resolve', async (request) => {
    const actor = requireManager(request);
    return feedback.resolveInheritedProblem({
      claimId: request.params.claimId,
      managerId: actor.userId,
      organizationId: actor.organizationId,
      decision: request.body.decision,
      managerNote: request.body.managerNote,
    });
  });

  app.get<{ Params: { managerId: string } }>(
    '/managers/:managerId/pending-feedback',
    async (request) => {
      const actor = requireManager(request);
      return feedback.listProcessesPendingFeedback(actor.organizationId);
    },
  );

  app.get<{ Params: { id: string } }>('/processes/:id/feedback-context', async (request) => {
    const actor = requireManager(request);
    return feedback.getFeedbackContextForProcess(request.params.id, actor.organizationId);
  });

  app.get<{ Params: { id: string } }>('/processes/:id/feedbacks', async (request) => {
    const actor = requireManager(request);
    return feedback.listActivityFeedbacks(request.params.id, actor.organizationId);
  });

  app.post<{
    Params: { id: string };
    Body: {
      managerId?: string;
      overallScore: number;
      attributions: StepCauseAttribution[];
      optionalNotes?: string;
    };
  }>('/processes/:id/feedback', async (request, reply) => {
    const actor = requireManager(request);
    const saved = feedback.submitActivityFeedback({
      processId: request.params.id,
      managerId: actor.userId,
      organizationId: actor.organizationId,
      overallScore: request.body.overallScore,
      attributions: request.body.attributions,
      optionalNotes: request.body.optionalNotes,
    });
    reply.code(201);
    return saved;
  });

  app.get<{ Params: { userId: string } }>('/users/:userId/feedback-audit', async (request) => {
    requireSelfOrManager(request, request.params.userId);
    return feedback.listUserFeedbackAudit(request.params.userId);
  });
}
