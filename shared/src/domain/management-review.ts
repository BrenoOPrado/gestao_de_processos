import {
  FEEDBACK_SCORE_MAX,
  FEEDBACK_SCORE_MIN,
  ManagementReviewAnswer,
  ManagementReviewAnonymousTopicResult,
  ManagementReviewFrequency,
  ManagementReviewTopicSnapshot,
} from '../types';

export const MANAGEMENT_REVIEW_JUSTIFICATION_MIN = 10;
export const MANAGEMENT_REVIEW_PROMPT_MIN = 8;
export const MANAGEMENT_REVIEW_PROMPT_MAX = 180;
export const MANAGEMENT_REVIEW_ANONYMOUS_MIN_RESPONSES = 2;

export const MANAGEMENT_REVIEW_FREQUENCY_LABELS: Record<ManagementReviewFrequency, string> = {
  manual: 'Somente manual',
  weekly: 'Semanal',
  monthly: 'Mensal',
  quarterly: 'Trimestral',
  semiannual: 'Semestral',
  annual: 'Anual',
};

export const MANAGEMENT_REVIEW_FREQUENCIES: ManagementReviewFrequency[] = [
  'manual',
  'weekly',
  'monthly',
  'quarterly',
  'semiannual',
  'annual',
];

export function defaultManagementReviewPrompt(managerName: string): string {
  const name = managerName.trim() || 'gestor';
  return `Como avalia a gestão de '${name}'?`;
}

export function isManagementReviewFrequency(value: unknown): value is ManagementReviewFrequency {
  return typeof value === 'string' && MANAGEMENT_REVIEW_FREQUENCIES.includes(value as ManagementReviewFrequency);
}

export function validateManagementReviewPrompt(raw: string): string {
  const prompt = raw.trim().replace(/\s+/g, ' ');
  if (prompt.length < MANAGEMENT_REVIEW_PROMPT_MIN) {
    throw new Error(`O tópico precisa ter pelo menos ${MANAGEMENT_REVIEW_PROMPT_MIN} caracteres.`);
  }
  if (prompt.length > MANAGEMENT_REVIEW_PROMPT_MAX) {
    throw new Error(`O tópico pode ter no máximo ${MANAGEMENT_REVIEW_PROMPT_MAX} caracteres.`);
  }
  return prompt;
}

export function validateManagementReviewAnswers(
  topics: ManagementReviewTopicSnapshot[],
  answers: ManagementReviewAnswer[],
): ManagementReviewAnswer[] {
  if (!Array.isArray(answers) || answers.length !== topics.length) {
    throw new Error('Responda todos os tópicos da avaliação.');
  }

  const byTopic = new Map(answers.map((answer) => [answer.topicId, answer]));
  return topics.map((topic) => {
    const answer = byTopic.get(topic.id);
    if (!answer) {
      throw new Error(`Falta a nota do tópico "${topic.prompt}".`);
    }
    const score = Number(answer.score);
    if (!Number.isInteger(score) || score < FEEDBACK_SCORE_MIN || score > FEEDBACK_SCORE_MAX) {
      throw new Error(`A nota de "${topic.prompt}" deve ser um inteiro de ${FEEDBACK_SCORE_MIN} a ${FEEDBACK_SCORE_MAX}.`);
    }
    const justification = (answer.justification ?? '').trim();
    if (justification.length < MANAGEMENT_REVIEW_JUSTIFICATION_MIN) {
      throw new Error(
        `A justificativa de "${topic.prompt}" precisa ter pelo menos ${MANAGEMENT_REVIEW_JUSTIFICATION_MIN} caracteres.`,
      );
    }
    return { topicId: topic.id, score, justification };
  });
}

export function scoresToManagementEfficiency(scores: number[]): number {
  if (scores.length === 0) return 0;
  const average = scores.reduce((sum, score) => sum + score, 0) / scores.length;
  return Math.round(average * 10);
}

export function averageScore(scores: number[]): number | null {
  if (scores.length === 0) return null;
  return Number((scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(2));
}

export function nextScheduledOpenAt(
  lastOpenedAt: string,
  frequency: ManagementReviewFrequency,
): Date | null {
  if (frequency === 'manual') return null;
  const last = new Date(lastOpenedAt);
  if (Number.isNaN(last.getTime())) return null;
  const next = new Date(last.getTime());
  switch (frequency) {
    case 'weekly':
      next.setDate(next.getDate() + 7);
      return next;
    case 'monthly':
      next.setMonth(next.getMonth() + 1);
      return next;
    case 'quarterly':
      next.setMonth(next.getMonth() + 3);
      return next;
    case 'semiannual':
      next.setMonth(next.getMonth() + 6);
      return next;
    case 'annual':
      next.setFullYear(next.getFullYear() + 1);
      return next;
  }
}

export function shouldOpenScheduledCycle(
  lastOpenedAt: string | undefined,
  frequency: ManagementReviewFrequency,
  now = new Date(),
): boolean {
  if (frequency === 'manual' || !lastOpenedAt) return false;
  const due = nextScheduledOpenAt(lastOpenedAt, frequency);
  return Boolean(due && now.getTime() >= due.getTime());
}

export function shuffleCopy<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    const current = copy[index];
    copy[index] = copy[swap];
    copy[swap] = current;
  }
  return copy;
}

export function buildAnonymousTopicResults(
  snapshots: ManagementReviewTopicSnapshot[],
  answers: ManagementReviewAnswer[],
): ManagementReviewAnonymousTopicResult[] {
  return snapshots.map((topic) => {
    const topicAnswers = answers.filter((answer) => answer.topicId === topic.id);
    const scores = topicAnswers.map((answer) => answer.score);
    const hideJustifications = topicAnswers.length < MANAGEMENT_REVIEW_ANONYMOUS_MIN_RESPONSES;
    return {
      topicId: topic.id,
      prompt: topic.prompt,
      averageScore: averageScore(scores),
      responseCount: topicAnswers.length,
      justifications: hideJustifications
        ? []
        : shuffleCopy(topicAnswers.map((answer) => answer.justification)),
      justificationsHidden: hideJustifications,
    };
  });
}
