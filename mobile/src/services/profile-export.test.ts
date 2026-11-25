import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { exportEfficiencyProfilePdf } from '@/services/profile-export.service';

const user = {
  id: 'ana',
  name: 'Ana Souza',
  email: 'ana@t.dev',
  role: 'employee',
  organizationId: 'org',
  jobTitle: 'Analista',
  maxCapacityHours: 40,
  currentLoadHours: 0,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
} as never;

const profile = {
  userId: 'ana',
  activeEfficiency: 88,
  reactiveEfficiency: 0,
  preventiveEfficiency: 72,
  totalCompletedTasks: 12,
  isAvailable: true,
  tasksRemaining: 0,
  periodStart: 'Jan/2026',
  periodEnd: 'Jun/2026',
  updatedAt: '2026-06-01T00:00:00Z',
} as never;

const monthly = [
  { userId: 'ana', userName: 'Ana Souza', month: '2026-04', general: 70, active: 70, reactive: 0, preventive: 60, completedTasks: 4 },
  { userId: 'ana', userName: 'Ana Souza', month: '2026-05', general: 80, active: 80, reactive: 0, preventive: 70, completedTasks: 8 },
  { userId: 'bruno', userName: 'Bruno', month: '2026-05', general: 40, active: 40, reactive: 0, preventive: 40, completedTasks: 2 },
];

const related = [
  {
    id: 'p1',
    title: 'Migração de cadastro',
    category: 'active',
    status: 'completed',
    steps: [{ id: 's1', status: 'completed', assigneeIds: ['ana'] }],
  },
];

let payload: (url: string) => unknown;

beforeEach(() => {
  vi.clearAllMocks();
  payload = (url) => (url.includes('monthly-efficiency') ? monthly : related);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => new Response(JSON.stringify(payload(url)), { status: 200 })),
  );
});

describe('exportação do perfil em PDF', () => {
  it('gera o PDF em português com o perfil, os indicadores e a evolução', async () => {
    await exportEfficiencyProfilePdf({ user, profile, language: 'pt' });
    const print = vi.mocked(Print.printToFileAsync).mock.calls[0][0] as { html: string };
    expect(print.html).toContain('Ana Souza');
    expect(print.html).toContain('Analista');
    // O PDF traz identidade, indicadores e evolução; não lista títulos de processo.
    expect(print.html).not.toContain('Migração de cadastro');
    expect(print.html).not.toContain('Bruno');
    // Eficiência 88 cai na faixa "Bom" (o colaborador vê faixas, não percentuais).
    expect(print.html).toContain('Bom');
    expect(Sharing.shareAsync).toHaveBeenCalled();
  });

  it('gera o PDF em inglês', async () => {
    await exportEfficiencyProfilePdf({ user, profile, language: 'en' });
    const print = vi.mocked(Print.printToFileAsync).mock.calls.at(-1)![0] as { html: string };
    expect(print.html).toContain('Ana Souza');
  });

  it('gera o documento mesmo sem histórico mensal nem processos', async () => {
    payload = () => [];
    await exportEfficiencyProfilePdf({ user, profile, language: 'pt' });
    const print = vi.mocked(Print.printToFileAsync).mock.calls.at(-1)![0] as { html: string };
    expect(print.html).toContain('Ana Souza');
  });

  it('propaga falha na geração do arquivo', async () => {
    vi.mocked(Print.printToFileAsync).mockRejectedValueOnce(new Error('falha de impressão'));
    await expect(exportEfficiencyProfilePdf({ user, profile, language: 'pt' })).rejects.toThrow('falha de impressão');
  });
});
