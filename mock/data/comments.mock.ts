import { Comment } from '@/types';

export const MOCK_COMMENTS: Comment[] = [
  {
    id: 'comment-001',
    processId: 'proc-release-24',
    authorId: 'user-bruno',
    content: 'Design aprovado. APIs podem seguir o padrão de eventos já usado no módulo fiscal.',
    createdAt: '2026-06-10T10:00:00Z',
  },
  {
    id: 'comment-002',
    processId: 'proc-release-24',
    authorId: 'user-manager',
    content: 'Priorizar integração PDV antes do deploy em homologação.',
    createdAt: '2026-06-12T14:30:00Z',
  },
  {
    id: 'comment-003',
    processId: 'proc-impl-suprbom',
    authorId: 'user-felipe',
    content: 'Cliente confirmou lista das 48 lojas. Parametrização SP e MG concluída.',
    createdAt: '2026-06-12T09:15:00Z',
  },
  {
    id: 'comment-004',
    processId: 'proc-inc-portal',
    authorId: 'user-anabelle',
    content: 'Causa raiz: timeout no API Gateway após deploy de ontem. Correção em andamento.',
    createdAt: '2026-06-28T15:20:00Z',
  },
];
