/**
 * Fluxo de avaliação pela API: conclusão por colaborador, feedback do gestor,
 * registro individual de eficiência e sigilo do feedback.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

process.env.AUTH_SECRET = 'test-auth-secret-0123456789abcdef';
process.env.DATA_SECRET = 'test-data-secret-0123456789abcdef';
process.env.NODE_ENV = 'test';

vi.mock('./mail', () => ({
  sendInviteEmail: vi.fn(async () => undefined),
  sendPasswordResetEmail: vi.fn(async () => undefined),
  verifySmtpConnection: vi.fn(async () => undefined),
}));

type App = Awaited<ReturnType<typeof import('./server').buildServer>>;
let app: App;
const PASSWORD = 'senha-forte-2026';

async function call(method: string, url: string, token?: string, payload?: unknown) {
  const response = await app.inject({
    method: method as 'GET',
    url,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    payload: payload as undefined,
  });
  let body: unknown;
  try {
    body = JSON.parse(response.body);
  } catch {
    body = response.body;
  }
  return { status: response.statusCode, body: body as Record<string, unknown> };
}

async function whoAmI(token: string): Promise<string> {
  const session = await call('GET', '/api/auth/me', token);
  return (session.body.user as { id: string }).id;
}

beforeAll(async () => {
  const { buildServer } = await import('./server');
  app = buildServer();
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe('avaliação de atividade', () => {
  it('registra a nota só para o colaborador, sem expor o feedback a ele', async () => {
    // Gestor cria a organização e convida um colaborador.
    const register = await call('POST', '/api/auth/register/organization', undefined, {
      organizationName: 'Org Avaliação',
      name: 'Gestora',
      email: 'gestora.feedback@teste.dev',
      password: PASSWORD,
      confirmPassword: PASSWORD,
      jobTitle: 'Gerente',
    });
    const managerToken = register.body.token as string;
    const managerId = await whoAmI(managerToken);

    const invite = await call('POST', '/api/organizations/invites', managerToken, {
      email: 'colaborador.feedback@teste.dev',
      role: 'employee',
      jobTitle: 'Analista',
      weeklyCapacityHours: 40,
      capacityPeriod: 'week',
    });
    const acceptUrl = new URL(invite.body.acceptUrl as string);
    const accepted = await call('POST', '/api/auth/register/invite', undefined, {
      inviteId: acceptUrl.searchParams.get('invite'),
      token: acceptUrl.searchParams.get('token'),
      name: 'Colaborador',
      password: PASSWORD,
      confirmPassword: PASSWORD,
    });
    const employeeToken = accepted.body.token as string;
    const employeeId = await whoAmI(employeeToken);

    // Processo com duas etapas: uma do colaborador e uma do gestor.
    const created = await call('POST', '/api/processes', managerToken, {
      form: {
        title: 'Processo avaliado',
        description: 'Processo para testar a avaliação de atividade.',
        category: 'active',
        scheduleMode: 'occasional',
        recurrence: '',
        deadline: '15-08-2030',
        hasRelativeDeadline: false,
        deadlineRelativeValue: '',
        deadlineRelativeUnit: 'days',
        status: 'in_progress',
        steps: [
          { key: 'a', title: 'Etapa do colaborador', description: 'Como realizar a etapa do colaborador.', estimatedHours: '4', hasTimeEstimate: true, assigneeIds: [] },
          { key: 'b', title: 'Etapa do gestor', description: 'Como realizar a etapa do gestor.', estimatedHours: '6', hasTimeEstimate: true, assigneeIds: [] },
        ],
        processAssigneeIds: [],
        activatorIds: [],
      },
    });
    const processId = created.body.id as string;
    const detail = await call('GET', `/api/processes/${processId}`, managerToken);
    const [stepEmployee, stepManager] = detail.body.steps as Array<{ id: string }>;

    const distributed = await call('PUT', `/api/processes/${processId}/distribution`, managerToken, {
      assignees: { [stepEmployee.id]: [employeeId], [stepManager.id]: [managerId] },
    });
    expect(distributed.status).toBe(200);

    const employeeDone = await call('POST', `/api/steps/${stepEmployee.id}/complete`, employeeToken, {
      userId: employeeId,
      actualHours: 4,
    });
    expect(employeeDone.status).toBe(200);

    const managerDone = await call('POST', `/api/steps/${stepManager.id}/complete`, managerToken, {
      userId: managerId,
      actualHours: 6,
    });
    expect(managerDone.status).toBe(200);

    // O processo concluído aguarda avaliação do gestor.
    const pending = await call('GET', `/api/managers/${managerId}/pending-feedback`, managerToken);
    expect(JSON.stringify(pending.body)).toContain(processId);

    const feedback = await call('POST', `/api/processes/${processId}/feedback`, managerToken, {
      managerId,
      overallScore: 8,
      attributions: [{ stepId: stepEmployee.id, impact: 'positive', comment: 'Entrega cuidadosa.' }],
      optionalNotes: 'Bom trabalho na distribuição das etapas.',
    });
    expect(feedback.status).toBe(201);

    // Colaborador tem o registro individual; gestor não entra na eficiência.
    const employeeRecords = await call('GET', `/api/users/${employeeId}/individual-records`, employeeToken);
    const records = employeeRecords.body as unknown as Array<{ evaluationScore: number; stepId: string }>;
    expect(Array.isArray(records)).toBe(true);
    expect(records.length).toBe(1);
    expect(records[0].evaluationScore).toBeGreaterThanOrEqual(0);
    expect(records[0].evaluationScore).toBeLessThanOrEqual(10);

    const managerRecords = await call('GET', `/api/users/${managerId}/individual-records`, managerToken);
    expect(managerRecords.body as unknown as unknown[]).toEqual([]);

    // Sigilo: o colaborador não lê o formulário de avaliação do gestor.
    const hidden = await call('GET', `/api/processes/${processId}/feedbacks`, employeeToken);
    expect(hidden.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(hidden.body)).not.toContain('Bom trabalho na distribuição');
  });
});
