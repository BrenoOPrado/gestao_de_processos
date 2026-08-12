import { FastifyInstance } from 'fastify';
import { StepCauseAttribution } from '@ascendra/shared';
import * as feedback from '../services/feedback.service';

export async function feedbackRoutes(app: FastifyInstance) {
  app.get('/inherited-problems/pending', async () => feedback.listPendingInheritedProblems());

  app.get<{ Params: { id: string } }>('/processes/:id/inherited-problems', async (request) =>
    feedback.listInheritedProblemsForProcess(request.params.id),
  );

  app.post<{
    Params: { claimId: string };
    Body: { managerId: string; decision: 'confirmed' | 'rejected'; managerNote?: string };
  }>('/inherited-problems/:claimId/resolve', async (request) =>
    feedback.resolveInheritedProblem({
      claimId: request.params.claimId,
      managerId: request.body.managerId,
      decision: request.body.decision,
      managerNote: request.body.managerNote,
    }),
  );

  app.get<{ Params: { managerId: string } }>(
    '/managers/:managerId/pending-feedback',
    async (request) => feedback.listProcessesPendingFeedback(request.params.managerId),
  );

  app.get<{ Params: { id: string } }>('/processes/:id/feedback-context', async (request) =>
    feedback.getFeedbackContextForProcess(request.params.id),
  );

  app.get<{ Params: { id: string } }>('/processes/:id/feedbacks', async (request) =>
    feedback.listActivityFeedbacks(request.params.id),
  );

  app.post<{
    Params: { id: string };
    Body: {
      managerId: string;
      overallScore: number;
      attributions: StepCauseAttribution[];
      optionalNotes?: string;
    };
  }>('/processes/:id/feedback', async (request, reply) => {
    const saved = feedback.submitActivityFeedback({
      processId: request.params.id,
      managerId: request.body.managerId,
      overallScore: request.body.overallScore,
      attributions: request.body.attributions,
      optionalNotes: request.body.optionalNotes,
    });
    reply.code(201);
    return saved;
  });

  app.get<{ Params: { userId: string } }>('/users/:userId/feedback-audit', async (request) =>
    feedback.listUserFeedbackAudit(request.params.userId),
  );
}
