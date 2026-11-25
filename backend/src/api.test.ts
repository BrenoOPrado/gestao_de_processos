/**
 * Testes da API (HTTP) sem porta aberta e sem PostgreSQL: o servidor é montado
 * com `buildServer()` e as chamadas passam por `app.inject`.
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

async function registerOrganization(name: string, email: string): Promise<string> {
  const response = await call('POST', '/api/auth/register/organization', undefined, {
    organizationName: name,
    name: 'Gestor de Teste',
    email,
    password: PASSWORD,
    confirmPassword: PASSWORD,
    jobTitle: 'Gerente',
  });
  expect(response.status).toBe(201);
  return response.body.token as string;
}

function validProcess(title: string) {
  return {
    form: {
      title,
      description: 'Descrição do processo de teste.',
      category: 'active',
      scheduleMode: 'occasional',
      recurrence: '',
      deadline: '15-08-2030',
      hasRelativeDeadline: false,
      deadlineRelativeValue: '',
      deadlineRelativeUnit: 'days',
      status: 'in_progress',
      steps: [
        { key: 'a', title: 'Primeira etapa', description: 'Como realizar a primeira etapa.', estimatedHours: '4', hasTimeEstimate: true, assigneeIds: [] },
        { key: 'b', title: 'Segunda etapa', description: 'Como realizar a segunda etapa.', estimatedHours: '6', hasTimeEstimate: true, assigneeIds: [] },
      ],
      processAssigneeIds: [],
      activatorIds: [],
    },
  };
}

beforeAll(async () => {
  const { buildServer } = await import('./server');
  app = buildServer();
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe('autenticação', () => {
  it('bloqueia o e-mail após 5 senhas erradas, mesmo com a senha certa', async () => {
    await registerOrganization('Org Bloqueio', 'bloqueio@teste.dev');
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const wrong = await call('POST', '/api/auth/login', undefined, { email: 'bloqueio@teste.dev', password: 'errada-errada-errada' });
      expect(wrong.status).toBe(401);
    }
    const blocked = await call('POST', '/api/auth/login', undefined, { email: 'bloqueio@teste.dev', password: PASSWORD });
    expect(blocked.status).toBe(429);
  });

  it('rejeita requisição sem token', async () => {
    const response = await call('GET', '/api/processes');
    expect(response.status).toBe(401);
  });

  it('rejeita senha com menos de 12 caracteres no cadastro', async () => {
    const response = await call('POST', '/api/auth/register/organization', undefined, {
      organizationName: 'Org Senha Curta',
      name: 'Gestor',
      email: 'curta@teste.dev',
      password: 'curta',
      confirmPassword: 'curta',
      jobTitle: 'Gerente',
    });
    expect(response.status).toBeGreaterThanOrEqual(400);
  });
});

describe('isolamento entre organizações', () => {
  it('uma organização não vê nem acessa processos de outra', async () => {
    const tokenA = await registerOrganization('Org A', 'isolamento-a@teste.dev');
    const tokenB = await registerOrganization('Org B', 'isolamento-b@teste.dev');

    const created = await call('POST', '/api/processes', tokenA, validProcess('Processo exclusivo da Org A'));
    expect(created.status).toBe(201);
    const processId = created.body.id as string;

    const listB = await call('GET', '/api/processes', tokenB);
    expect(listB.status).toBe(200);
    expect(JSON.stringify(listB.body)).not.toContain('Processo exclusivo da Org A');

    const detailB = await call('GET', `/api/processes/${processId}`, tokenB);
    expect(detailB.status).toBe(404);
  });
});

describe('processos', () => {
  it('cria processo válido e recusa formulário sem etapas', async () => {
    const token = await registerOrganization('Org Processos', 'processos@teste.dev');
    const ok = await call('POST', '/api/processes', token, validProcess('Processo válido'));
    expect(ok.status).toBe(201);

    const invalid = validProcess('Sem etapas');
    invalid.form.steps = [];
    const rejected = await call('POST', '/api/processes', token, invalid);
    expect(rejected.status).toBe(400);
  });

  it('conclui a etapa atribuída ao gestor e atualiza o progresso do processo', async () => {
    const token = await registerOrganization('Org Conclusao', 'conclusao@teste.dev');
    const created = await call('POST', '/api/processes', token, validProcess('Processo com conclusão'));
    const processId = created.body.id as string;

    const session = await call('GET', '/api/auth/me', token);
    const managerId = ((session.body.user as { id: string }).id) as string;
    const detail = await call('GET', `/api/processes/${processId}`, token);
    const steps = (detail.body.steps as Array<{ id: string }>) ?? [];
    expect(steps.length).toBe(2);

    const assign = await call('PUT', `/api/processes/${processId}/distribution`, token, {
      assignees: { [steps[0].id]: [managerId] },
    });
    expect(assign.status).toBe(200);

    const done = await call('POST', `/api/steps/${steps[0].id}/complete`, token, {
      userId: managerId,
      actualHours: 5,
    });
    expect(done.status).toBe(200);

    const after = await call('GET', `/api/processes/${processId}`, token);
    expect(after.body.progressPercentage).toBe(50);
  });
});

describe('convites', () => {
  it('gera convite com link e aceita uma única vez', async () => {
    const token = await registerOrganization('Org Convite', 'convite@teste.dev');
    const created = await call('POST', '/api/organizations/invites', token, {
      email: 'novo.colaborador@teste.dev',
      role: 'employee',
      jobTitle: 'Analista',
      weeklyCapacityHours: 30,
      capacityPeriod: 'week',
    });
    expect(created.status).toBe(201);
    const acceptUrl = new URL(created.body.acceptUrl as string);
    const inviteId = acceptUrl.searchParams.get('invite') ?? '';
    const rawToken = acceptUrl.searchParams.get('token') ?? '';
    expect(inviteId).not.toBe('');
    expect(rawToken).not.toBe('');

    const accepted = await call('POST', '/api/auth/register/invite', undefined, {
      inviteId,
      token: rawToken,
      name: 'Novo Colaborador',
      password: PASSWORD,
      confirmPassword: PASSWORD,
    });
    expect(accepted.status).toBe(201);

    const reused = await call('POST', '/api/auth/register/invite', undefined, {
      inviteId,
      token: rawToken,
      name: 'Outra Pessoa',
      password: PASSWORD,
      confirmPassword: PASSWORD,
    });
    expect(reused.status).toBeGreaterThanOrEqual(400);
  });
});
