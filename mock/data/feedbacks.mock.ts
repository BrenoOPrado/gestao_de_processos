import { Feedback } from '@/types';

export const MOCK_FEEDBACKS: Feedback[] = [
  {
    id: 'feedback-001',
    userId: 'user-felipe',
    processId: 'proc-inc-portal',
    content: 'Incidente P1 concorrendo com implantação SuperBom — preciso de priorização clara.',
    type: 'difficulty',
    createdAt: '2026-06-28T17:00:00Z',
  },
  {
    id: 'feedback-002',
    userId: 'user-nayra',
    processId: 'proc-release-24',
    content: 'Sugiro dividir a integração PDV em duas entregas menores para reduzir risco.',
    type: 'suggestion',
    createdAt: '2026-06-15T11:00:00Z',
  },
  {
    id: 'feedback-003',
    userId: 'user-rosolen',
    processId: 'proc-release-24',
    content: 'Ambiente de homologação com dados reais aceleraria os testes de estoque.',
    type: 'suggestion',
    createdAt: '2026-06-18T09:30:00Z',
  },
];
