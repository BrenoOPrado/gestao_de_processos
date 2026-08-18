import { ActivityFeedback, StepCauseAttribution } from '@/types';
import { distributeActivityScores, stepsToFeedbackInput } from '@/domain/feedback-engine';
import { MOCK_PROCESSES } from './processes.mock';
import { MOCK_STEPS } from './steps.mock';

function buildFeedback(input: {
  id: string;
  processId: string;
  overallScore: number;
  createdAt: string;
  attributions: StepCauseAttribution[];
  optionalNotes?: string;
}): ActivityFeedback {
  const process = MOCK_PROCESSES.find((item) => item.id === input.processId);
  if (!process) {
    throw new Error(`Processo ${input.processId} não encontrado para feedback.`);
  }

  const steps = MOCK_STEPS.filter((step) => step.processId === input.processId);
  const derivedStepScores = distributeActivityScores({
    processId: input.processId,
    managerId: 'user-manager',
    category: process.category,
    overallScore: input.overallScore,
    steps: stepsToFeedbackInput(steps),
    attributions: input.attributions,
  });

  return {
    id: input.id,
    processId: input.processId,
    managerId: 'user-manager',
    category: process.category,
    overallScore: input.overallScore,
    attributions: input.attributions,
    derivedStepScores,
    optionalNotes: input.optionalNotes,
    createdAt: input.createdAt,
  };
}

/**
 * Feedbacks já registrados pelo gestor sobre processos finalizados.
 * `proc-feedback-demo` permanece sem feedback para exercitar a fila de avaliação.
 */
export const MOCK_ACTIVITY_FEEDBACKS: ActivityFeedback[] = [
  buildFeedback({
    id: 'fb-hist-nfe',
    processId: 'proc-hist-nfe',
    overallScore: 8.5,
    createdAt: '2026-04-20T18:00:00Z',
    attributions: [
      { stepId: 'step-nfe-03', impact: 'positive', comment: 'APIs entregues antes do prazo com boa cobertura.' },
      {
        stepId: 'step-nfe-05',
        impact: 'negative',
        comment: 'Regressão fiscal estourou as horas e atrasou o aceite em um dia.',
      },
    ],
    optionalNotes: 'Release sólido no backend; QA precisa de massa fiscal pronta mais cedo na próxima.',
  }),
  buildFeedback({
    id: 'fb-hist-pix',
    processId: 'proc-hist-pix',
    overallScore: 9,
    createdAt: '2026-04-23T17:00:00Z',
    attributions: [
      { stepId: 'step-pix-02', impact: 'positive', comment: 'Diagnóstico rápido isolou o adquirente em poucas horas.' },
      { stepId: 'step-pix-03', impact: 'positive', comment: 'Hotfix estável, sem regressão no checkout.' },
      {
        stepId: 'step-pix-03b',
        impact: 'negative',
        comment: 'Avaliação de impacto no PDV atrasou e extrapolou as horas estimadas.',
      },
    ],
  }),
  buildFeedback({
    id: 'fb-hist-atacadao',
    processId: 'proc-hist-atacadao',
    overallScore: 8,
    createdAt: '2026-05-24T16:00:00Z',
    attributions: [
      { stepId: 'step-ata-02', impact: 'positive', comment: 'Ambiente dedicado ficou pronto antes do combinado.' },
      {
        stepId: 'step-ata-04',
        impact: 'negative',
        comment: 'Go-live passou das horas previstas e exigiu acompanhamento extra no D+1.',
      },
    ],
    optionalNotes: 'Cliente satisfeito com o ambiente; o corte de go-live precisa de janela maior.',
  }),
  buildFeedback({
    id: 'fb-hist-cloudwatch',
    processId: 'proc-hist-cloudwatch',
    overallScore: 9.2,
    createdAt: '2026-05-18T15:00:00Z',
    attributions: [
      { stepId: 'step-cw-01', impact: 'positive', comment: 'Inventário claro, com donos e lacunas priorizadas.' },
      { stepId: 'step-cw-03', impact: 'positive', comment: 'Traces nas APIs críticas reduziram o tempo de diagnóstico.' },
    ],
  }),
  buildFeedback({
    id: 'fb-hist-tef',
    processId: 'proc-hist-tef',
    overallScore: 9,
    createdAt: '2026-06-14T17:00:00Z',
    attributions: [
      { stepId: 'step-tef-02', impact: 'positive', comment: 'ADR do conector ficou reutilizável para a certificação.' },
    ],
    optionalNotes: 'Spike suficiente para seguir à implementação no próximo trimestre.',
  }),
  buildFeedback({
    id: 'fb-hist-pdv',
    processId: 'proc-hist-pdv',
    overallScore: 7.5,
    createdAt: '2026-06-12T18:00:00Z',
    attributions: [
      {
        stepId: 'step-pdv-02',
        impact: 'negative',
        comment: 'Causa raiz demorou e estourou as horas; o PDV ficou mais tempo fora.',
      },
      {
        stepId: 'step-pdv-03',
        impact: 'negative',
        comment: 'Hotfix exigiu retrabalho após falha no primeiro deploy.',
      },
      { stepId: 'step-pdv-05', impact: 'positive', comment: 'Validação em loja piloto foi objetiva e fechou o incidente.' },
    ],
    optionalNotes: 'Incidente contido, mas o tempo até a causa raiz precisa melhorar.',
  }),
];
