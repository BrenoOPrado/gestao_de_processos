import { IndividualProcessRecord } from '../types';
import { MOCK_ACTIVITY_FEEDBACKS } from './activity-feedbacks.mock';
import { MOCK_STEPS } from './steps.mock';

/**
 * Histórico de etapas avaliadas — derivado dos feedbacks dos processos
 * finalizados (abr–jun/2026). Etapas de processos ainda em andamento não
 * entram aqui: só passam a contar na eficiência após o feedback da atividade.
 */
export const MOCK_INDIVIDUAL_RECORDS: IndividualProcessRecord[] = MOCK_ACTIVITY_FEEDBACKS.flatMap(
  (feedback) =>
    feedback.derivedStepScores.flatMap((derived) => {
      const step = MOCK_STEPS.find((item) => item.id === derived.stepId);
      if (!step) return [];

      return derived.assigneeIds.map((userId) => ({
        id: `rec-fb-${feedback.id}-${derived.stepId}-${userId}`,
        userId,
        processId: feedback.processId,
        stepId: derived.stepId,
        category: feedback.category,
        title: step.title,
        estimatedHours: derived.weightHours,
        actualHours: step.actualHours ?? derived.weightHours,
        evaluationScore: derived.score,
        completedAt: step.completedAt ?? feedback.createdAt,
        feedbackImpact: derived.impact,
        feedbackComment: derived.comment,
        feedbackTimeFactor: derived.timeFactor,
        feedbackId: feedback.id,
      }));
    }),
);
