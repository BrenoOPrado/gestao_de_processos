import {
  ActivityFeedback,
  DerivedStepScore,
  FEEDBACK_BONUS_FACTOR,
  FEEDBACK_PENALTY_FACTOR,
  FEEDBACK_SCORE_MAX,
  FEEDBACK_SCORE_MIN,
  StepCauseAttribution,
  StepImpactCause,
  TaskCategory,
  UserRole,
} from '../types';
import { hasStepTimeEstimate } from './step-assignees';

/** Só colaborador entra na avaliação de eficiência. Gestor não avalia a si nem a outro gestor. */
export function canReceiveActivityEvaluation(user: { role: UserRole }): boolean {
  return user.role === 'employee';
}

export interface FeedbackStepInput {
  stepId: string;
  estimatedHours: number;
  actualHours?: number;
  assigneeIds: string[];
  hasTimeEstimate?: boolean;
}

export interface DistributeFeedbackInput {
  processId: string;
  managerId: string;
  category: TaskCategory;
  overallScore: number;
  steps: FeedbackStepInput[];
  attributions: StepCauseAttribution[];
  optionalNotes?: string;
  confirmedInheritedProblems?: string[];
}

function clampScore(value: number): number {
  return Math.min(FEEDBACK_SCORE_MAX, Math.max(FEEDBACK_SCORE_MIN, Number(value.toFixed(2))));
}

/**
 * Fator de tempo: bônus leve se concluiu antes/ no prazo; penalidade se estourou horas.
 * Retorno adicional em pontos na escala 0–10.
 */
export function computeTimeAdjustment(estimatedHours: number, actualHours?: number): number {
  if (!actualHours || estimatedHours <= 0) return 0;
  const ratio = actualHours / estimatedHours;
  if (ratio <= 1) {
    return Number(((1 - ratio) * 0.8).toFixed(2));
  }
  return Number((-Math.min((ratio - 1) * 1.2, 2)).toFixed(2));
}

export function distributeActivityScores(input: DistributeFeedbackInput): DerivedStepScore[] {
  const countableHours = input.steps
    .filter((step) => hasStepTimeEstimate(step) && step.estimatedHours > 0)
    .reduce((sum, step) => sum + step.estimatedHours, 0);
  const impactByStep = new Map(
    input.attributions.map((item) => [item.stepId, item] as const),
  );

  return input.steps.map((step) => {
    const attribution = impactByStep.get(step.stepId);
    const impact: StepImpactCause = attribution?.impact ?? 'neutral';
    const counts = hasStepTimeEstimate(step) && step.estimatedHours > 0;

    if (!counts) {
      return {
        stepId: step.stepId,
        assigneeIds: step.assigneeIds,
        score: clampScore(input.overallScore),
        impact: 'neutral',
        timeFactor: 0,
        weightHours: 0,
        comment: attribution?.comment,
      };
    }

    const weightRatio = countableHours > 0 ? step.estimatedHours / countableHours : 0;
    const timeAdj = computeTimeAdjustment(step.estimatedHours, step.actualHours);

    let score = input.overallScore;

    if (impact === 'positive') {
      score += FEEDBACK_BONUS_FACTOR * weightRatio;
    } else if (impact === 'negative') {
      score -= FEEDBACK_PENALTY_FACTOR * weightRatio;
    }

    score += timeAdj;

    if (input.confirmedInheritedProblems?.includes(step.stepId)) {
      score -= FEEDBACK_PENALTY_FACTOR * weightRatio * 0.5;
    }

    return {
      stepId: step.stepId,
      assigneeIds: step.assigneeIds,
      score: clampScore(score),
      impact,
      timeFactor: timeAdj,
      weightHours: step.estimatedHours,
      comment: attribution?.comment,
    };
  });
}

export function buildActivityFeedback(input: DistributeFeedbackInput): ActivityFeedback {
  const derivedStepScores = distributeActivityScores(input);

  return {
    id: `feedback-${Date.now()}`,
    processId: input.processId,
    managerId: input.managerId,
    category: input.category,
    overallScore: input.overallScore,
    attributions: input.attributions,
    derivedStepScores,
    optionalNotes: input.optionalNotes,
    createdAt: new Date().toISOString(),
  };
}

export function computeWeightedEfficiency(
  records: Array<{ score: number; weightHours: number }>,
): number {
  const totalWeight = records.reduce((sum, item) => sum + item.weightHours, 0);
  if (totalWeight <= 0) return 0;
  const weighted = records.reduce((sum, item) => sum + item.score * item.weightHours, 0);
  return Number(((weighted / totalWeight) * 10).toFixed(1));
}

export function computeNormalizedEfficiency(
  userEfficiency: number,
  userAvgWeight: number,
  categoryAvgWeight: number,
): number {
  if (categoryAvgWeight <= 0) return userEfficiency;
  const complexityFactor = Math.min(Math.max(userAvgWeight / categoryAvgWeight, 0.75), 1.25);
  return Number((userEfficiency * complexityFactor).toFixed(1));
}

export function stepsToFeedbackInput(
  steps: Array<{
    id: string;
    estimatedHours: number;
    actualHours?: number;
    assigneeId?: string;
    assigneeIds?: string[];
    hasTimeEstimate?: boolean;
  }>,
): FeedbackStepInput[] {
  return steps.map((step) => {
    const assigneeIds =
      step.assigneeIds && step.assigneeIds.length > 0
        ? [...new Set(step.assigneeIds)]
        : step.assigneeId
          ? [step.assigneeId]
          : [];
    return {
      stepId: step.id,
      estimatedHours: step.estimatedHours,
      actualHours: step.actualHours,
      assigneeIds,
      hasTimeEstimate: step.hasTimeEstimate,
    };
  });
}
