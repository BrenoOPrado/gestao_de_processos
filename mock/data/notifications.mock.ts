import { AppNotification } from '@/types';

export const MOCK_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'notif-001',
    recipientId: 'user-manager',
    type: 'conflict',
    title: 'Edição simultânea detectada',
    body: "Anabelle de Morais editando 'Correção no API Gateway' agora. Última edição: 23s atrás.",
    read: false,
    createdAt: '2026-06-30T09:40:00Z',
    metadata: { entityId: 'step-inc-03', entityType: 'step' },
  },
  {
    id: 'notif-002',
    recipientId: 'user-manager',
    type: 'overload',
    title: 'Sobrecarga crítica — Felipe Pretto',
    body: 'Capacidade efetiva acima de 95% (considerando urgência). Novas atribuições exigem aceite do colaborador, com mensagem.',
    read: false,
    createdAt: '2026-06-30T09:38:00Z',
    metadata: { userId: 'user-felipe' },
  },
  {
    id: 'notif-003',
    recipientId: 'user-manager',
    type: 'success',
    title: 'Etapa concluída — Bruno Montovani',
    body: "Concluiu 'Design técnico do módulo de estoque' em 8h (estimado: 10h). Eficiência: 100%.",
    read: true,
    createdAt: '2026-06-30T08:00:00Z',
  },
  {
    id: 'notif-004',
    recipientId: 'user-rosolen',
    type: 'info',
    title: 'Perfil de eficiência disponível',
    body: 'Você completou 10+ tarefas. Perfil disponível para exportação.',
    read: true,
    createdAt: '2026-06-30T06:00:00Z',
    metadata: { userId: 'user-rosolen' },
  },
];
