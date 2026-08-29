import {
  ManagementReviewCycle,
  ManagementReviewResponse,
  ManagementReviewSettings,
  ManagementReviewTopic,
} from '@/types';

const MANAGER_ID = 'user-manager';
const ORG_ID = 'org-demo';
const DEFAULT_TOPIC_ID = 'mrtopic-default-user-manager';
const CLARITY_TOPIC_ID = 'mrtopic-clarity-user-manager';
const DEFAULT_PROMPT = "Como avalia a gestão de 'Breno Prado'?";
const CLARITY_PROMPT = 'A comunicação das prioridades está clara?';

export const MOCK_MANAGEMENT_REVIEW_TOPICS: ManagementReviewTopic[] = [
  {
    id: DEFAULT_TOPIC_ID,
    managerId: MANAGER_ID,
    organizationId: ORG_ID,
    prompt: DEFAULT_PROMPT,
    isDefault: true,
    sortOrder: 0,
    createdAt: '2026-05-01T10:00:00Z',
    updatedAt: '2026-05-01T10:00:00Z',
  },
  {
    id: CLARITY_TOPIC_ID,
    managerId: MANAGER_ID,
    organizationId: ORG_ID,
    prompt: CLARITY_PROMPT,
    isDefault: false,
    sortOrder: 1,
    createdAt: '2026-06-20T10:00:00Z',
    updatedAt: '2026-06-20T10:00:00Z',
  },
];

export const MOCK_MANAGEMENT_REVIEW_SETTINGS: ManagementReviewSettings[] = [
  {
    managerId: MANAGER_ID,
    organizationId: ORG_ID,
    frequency: 'monthly',
    updatedAt: '2026-06-20T10:00:00Z',
  },
];

const defaultSnapshot = { id: DEFAULT_TOPIC_ID, prompt: DEFAULT_PROMPT, isDefault: true };
const claritySnapshot = { id: CLARITY_TOPIC_ID, prompt: CLARITY_PROMPT, isDefault: false };

export const MOCK_MANAGEMENT_REVIEW_CYCLES: ManagementReviewCycle[] = [
  {
    id: 'mrcycle-2026-06',
    managerId: MANAGER_ID,
    organizationId: ORG_ID,
    status: 'closed',
    trigger: 'manual',
    openedAt: '2026-06-02T12:00:00Z',
    closedAt: '2026-06-16T18:00:00Z',
    topicSnapshots: [defaultSnapshot],
  },
  {
    id: 'mrcycle-2026-07',
    managerId: MANAGER_ID,
    organizationId: ORG_ID,
    status: 'closed',
    trigger: 'scheduled',
    openedAt: '2026-07-02T12:00:00Z',
    closedAt: '2026-07-16T18:00:00Z',
    topicSnapshots: [defaultSnapshot, claritySnapshot],
  },
  {
    id: 'mrcycle-2026-08',
    managerId: MANAGER_ID,
    organizationId: ORG_ID,
    status: 'open',
    trigger: 'scheduled',
    openedAt: '2026-08-15T12:00:00Z',
    topicSnapshots: [defaultSnapshot, claritySnapshot],
  },
];

function response(
  id: string,
  cycleId: string,
  respondentId: string,
  submittedAt: string,
  answers: Array<{ topicId: string; score: number; justification: string }>,
): ManagementReviewResponse {
  return {
    id,
    cycleId,
    organizationId: ORG_ID,
    respondentId,
    answers,
    submittedAt,
  };
}

export const MOCK_MANAGEMENT_REVIEW_RESPONSES: ManagementReviewResponse[] = [
  response('mrresp-jun-nayra', 'mrcycle-2026-06', 'user-nayra', '2026-06-03T14:20:00Z', [
    {
      topicId: DEFAULT_TOPIC_ID,
      score: 8,
      justification: 'O ritmo das entregas ficou alinhado e as decisões chegaram a tempo neste ciclo.',
    },
  ]),
  response('mrresp-jun-anabelle', 'mrcycle-2026-06', 'user-anabelle', '2026-06-04T09:10:00Z', [
    {
      topicId: DEFAULT_TOPIC_ID,
      score: 9,
      justification: 'A gestão protegeu o foco da equipe e evitou mudanças de prioridade no meio do caminho.',
    },
  ]),
  response('mrresp-jun-felipe', 'mrcycle-2026-06', 'user-felipe', '2026-06-05T16:40:00Z', [
    {
      topicId: DEFAULT_TOPIC_ID,
      score: 8,
      justification: 'O acompanhamento é presente, mas ainda faltou antecipar alguns gargalos de implantação.',
    },
  ]),
  response('mrresp-jun-rosolen', 'mrcycle-2026-06', 'user-rosolen', '2026-06-06T11:05:00Z', [
    {
      topicId: DEFAULT_TOPIC_ID,
      score: 8,
      justification: 'Houve espaço para qualidade sem pressa artificial. Isso ajudou a fechar o mês com menos retrabalho.',
    },
  ]),
  response('mrresp-jun-bruno', 'mrcycle-2026-06', 'user-bruno', '2026-06-07T13:30:00Z', [
    {
      topicId: DEFAULT_TOPIC_ID,
      score: 9,
      justification: 'A visão técnica foi ouvida e as escolhas de arquitetura tiveram respaldo da gestão.',
    },
  ]),

  response('mrresp-jul-nayra', 'mrcycle-2026-07', 'user-nayra', '2026-07-03T10:15:00Z', [
    {
      topicId: DEFAULT_TOPIC_ID,
      score: 9,
      justification: 'A gestão ficou mais próxima das entregas e removeu impedimentos com agilidade.',
    },
    {
      topicId: CLARITY_TOPIC_ID,
      score: 8,
      justification: 'As prioridades do mês ficaram claras, mas as mudanças da última semana chegaram tarde.',
    },
  ]),
  response('mrresp-jul-anabelle', 'mrcycle-2026-07', 'user-anabelle', '2026-07-04T15:45:00Z', [
    {
      topicId: DEFAULT_TOPIC_ID,
      score: 8,
      justification: 'O equilíbrio entre demanda nova e operação melhorou em relação ao ciclo anterior.',
    },
    {
      topicId: CLARITY_TOPIC_ID,
      score: 8,
      justification: 'O quadro de prioridades da semana evitou dúvida sobre o que podia esperar.',
    },
  ]),
  response('mrresp-jul-felipe', 'mrcycle-2026-07', 'user-felipe', '2026-07-05T09:50:00Z', [
    {
      topicId: DEFAULT_TOPIC_ID,
      score: 8,
      justification: 'A distribuição da carga ficou mais realista e as visitas de status foram objetivas.',
    },
    {
      topicId: CLARITY_TOPIC_ID,
      score: 7,
      justification: 'Ainda houve dois pedidos urgentes sem contexto suficiente para planejar o fim de semana.',
    },
  ]),
  response('mrresp-jul-rosolen', 'mrcycle-2026-07', 'user-rosolen', '2026-07-08T17:20:00Z', [
    {
      topicId: DEFAULT_TOPIC_ID,
      score: 9,
      justification: 'A gestão defendeu o tempo de teste e isso reduziu incidente na homologação.',
    },
    {
      topicId: CLARITY_TOPIC_ID,
      score: 8,
      justification: 'O recorte do que era obrigatório versus desejável ficou explícito nas reuniões.',
    },
  ]),
  response('mrresp-jul-bruno', 'mrcycle-2026-07', 'user-bruno', '2026-07-09T12:00:00Z', [
    {
      topicId: DEFAULT_TOPIC_ID,
      score: 8,
      justification: 'A direção está correta, mas algumas decisões técnicas ainda dependem demais de alinhamento informal.',
    },
    {
      topicId: CLARITY_TOPIC_ID,
      score: 8,
      justification: 'O objetivo do trimestre está claro; o detalhe da ordem das frentes ainda oscila.',
    },
  ]),

  response('mrresp-ago-nayra', 'mrcycle-2026-08', 'user-nayra', '2026-08-16T11:30:00Z', [
    {
      topicId: DEFAULT_TOPIC_ID,
      score: 8,
      justification: 'O ciclo atual está organizado e a gestão tem dado retorno rápido quando a etapa trava.',
    },
    {
      topicId: CLARITY_TOPIC_ID,
      score: 8,
      justification: 'A lista da quinzena está estável e dá para planejar o trabalho sem surpresa diária.',
    },
  ]),
  response('mrresp-ago-anabelle', 'mrcycle-2026-08', 'user-anabelle', '2026-08-18T14:05:00Z', [
    {
      topicId: DEFAULT_TOPIC_ID,
      score: 9,
      justification: 'A gestão tem mediado bem a carga entre operação e melhoria, sem sobrecarregar a mesma pessoa.',
    },
    {
      topicId: CLARITY_TOPIC_ID,
      score: 7,
      justification: 'As prioridades principais estão claras; os pedidos laterais ainda entram sem aviso prévio.',
    },
  ]),
  response('mrresp-ago-bruno', 'mrcycle-2026-08', 'user-bruno', '2026-08-20T09:40:00Z', [
    {
      topicId: DEFAULT_TOPIC_ID,
      score: 8,
      justification: 'Há apoio nas decisões, embora o tempo de resposta em temas transversais ainda varie.',
    },
    {
      topicId: CLARITY_TOPIC_ID,
      score: 8,
      justification: 'O recorte do que entra neste mês ficou melhor do que no ciclo passado.',
    },
  ]),
];
