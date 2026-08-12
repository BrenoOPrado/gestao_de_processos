import { ConflictNotification } from '@/types';

export const MOCK_CONFLICT_NOTIFICATIONS: ConflictNotification[] = [
  {
    id: 'conflict-001',
    entityType: 'step',
    entityId: 'step-inc-03',
    involvedUserIds: ['user-anabelle', 'user-manager'],
    detectedAt: '2026-06-29T14:23:00Z',
    resolved: false,
  },
  {
    id: 'conflict-002',
    entityType: 'process',
    entityId: 'proc-release-24',
    involvedUserIds: ['user-nayra', 'user-bruno'],
    detectedAt: '2026-06-20T10:05:00Z',
    resolved: true,
  },
];
