import { ManagerEvaluation } from '@/types';

export const MOCK_MANAGER_EVALUATIONS: ManagerEvaluation[] = [
  {
    id: 'eval-001',
    managerId: 'user-manager',
    employeeId: 'user-nayra',
    month: '2026-06',
    criteria: [
      { name: 'Pontualidade nas entregas', score: 9 },
      { name: 'Qualidade das entregas', score: 8 },
      { name: 'Proatividade', score: 9 },
      { name: 'Colaboração', score: 8 },
    ],
    averageScore: 8.5,
    createdAt: '2026-06-30T10:00:00Z',
  },
  {
    id: 'eval-002',
    managerId: 'user-manager',
    employeeId: 'user-anabelle',
    month: '2026-06',
    criteria: [
      { name: 'Pontualidade nas entregas', score: 10 },
      { name: 'Qualidade das entregas', score: 9 },
      { name: 'Proatividade', score: 9 },
      { name: 'Colaboração', score: 9 },
    ],
    averageScore: 9.25,
    createdAt: '2026-06-30T10:30:00Z',
  },
  {
    id: 'eval-003',
    managerId: 'user-manager',
    employeeId: 'user-felipe',
    month: '2026-06',
    criteria: [
      { name: 'Pontualidade nas entregas', score: 6 },
      { name: 'Qualidade das entregas', score: 7 },
      { name: 'Proatividade', score: 7 },
      { name: 'Colaboração', score: 8 },
    ],
    averageScore: 7,
    createdAt: '2026-06-30T11:00:00Z',
  },
  {
    id: 'eval-004',
    managerId: 'user-manager',
    employeeId: 'user-rosolen',
    month: '2026-06',
    criteria: [
      { name: 'Pontualidade nas entregas', score: 9 },
      { name: 'Qualidade das entregas', score: 10 },
      { name: 'Proatividade', score: 8 },
      { name: 'Colaboração', score: 9 },
    ],
    averageScore: 9,
    createdAt: '2026-06-30T11:30:00Z',
  },
  {
    id: 'eval-005',
    managerId: 'user-manager',
    employeeId: 'user-bruno',
    month: '2026-06',
    criteria: [
      { name: 'Pontualidade nas entregas', score: 9 },
      { name: 'Qualidade das entregas', score: 9 },
      { name: 'Proatividade', score: 10 },
      { name: 'Colaboração', score: 8 },
    ],
    averageScore: 9,
    createdAt: '2026-06-30T12:00:00Z',
  },
];
