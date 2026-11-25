/**
 * Desligamento de colaborador: bloqueio de acesso, exportação do PDF durante a
 * retenção de 7 dias, remoção da conta e reentrada em outra organização.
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
  return ((await call('GET', '/api/auth/me', token)).body.user as { id: string }).id;
}

async function createOrganization(name: string, email: string): Promise<string> {
  const response = await call('POST', '/api/auth/register/organization', undefined, {
    organizationName: name,
    name: 'Gestor',
    email,
    password: PASSWORD,
    confirmPassword: PASSWORD,
    jobTitle: 'Gerente',
  });
  return response.body.token as string;
}

/** Convida e aceita um colaborador; devolve o token da nova sessão. */
async function hireEmployee(managerToken: string, email: string): Promise<string> {
  const invite = await call('POST', '/api/organizations/invites', managerToken, {
    email,
    role: 'employee',
    jobTitle: 'Analista',
    weeklyCapacityHours: 40,
    capacityPeriod: 'week',
  });
  const url = new URL(invite.body.acceptUrl as string);
  const accepted = await call('POST', '/api/auth/register/invite', undefined, {
    inviteId: url.searchParams.get('invite'),
    token: url.searchParams.get('token'),
    name: 'Colaborador',
    password: PASSWORD,
    confirmPassword: PASSWORD,
  });
  return accepted.body.token as string;
}

beforeAll(async () => {
  const { buildServer } = await import('./server');
  app = buildServer();
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe('desligamento de colaborador', () => {
  it('bloqueia o acesso, mantém o PDF por 7 dias e remove a conta depois', async () => {
    const managerToken = await createOrganization('Org Desligamento', 'desligar@teste.dev');
    const employeeToken = await hireEmployee(managerToken, 'saindo@teste.dev');
    const employeeId = await whoAmI(employeeToken);

    // Desligamento com sucesso.
    const offboard = await call('POST', `/api/team/${employeeId}/offboard`, managerToken);
    expect(offboard.status).toBe(200);
    expect(typeof offboard.body.offboardedAt).toBe('string');

    // Colaborador desligado ainda entra, vê o aviso e perde o resto da organização.
    const login = await call('POST', '/api/auth/login', undefined, { email: 'saindo@teste.dev', password: PASSWORD });
    expect(login.status).toBe(200);
    const offboardedToken = login.body.token as string;
    const me = await call('GET', '/api/auth/me', offboardedToken);
    expect(me.status).toBe(200);
    expect((me.body.user as { offboardedAt?: string }).offboardedAt).toBeTruthy();

    expect((await call('GET', '/api/processes', offboardedToken)).status).toBe(403);
    expect((await call('GET', '/api/team', offboardedToken)).status).toBe(403);
    expect((await call('GET', `/api/users/${employeeId}/individual-records`, offboardedToken)).status).toBe(200);
    expect((await call('GET', `/api/users/${employeeId}/efficiency`, offboardedToken)).status).toBe(200);

    // O gestor não vê mais o colaborador na equipe.
    const team = await call('GET', '/api/team', managerToken);
    expect(JSON.stringify(team.body)).not.toContain(employeeId);

    // Não desliga duas vezes.
    expect((await call('POST', `/api/team/${employeeId}/offboard`, managerToken)).status).toBe(400);

    // Após 7 dias a conta é removida: a sessão deixa de valer e o login falha.
    const { purgeExpiredOffboardings } = await import('./services/offboarding.service');
    const eightDaysLater = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000);
    expect(purgeExpiredOffboardings(eightDaysLater)).toBeGreaterThanOrEqual(1);
    expect((await call('GET', '/api/auth/me', offboardedToken)).status).toBe(401);
    const relogin = await call('POST', '/api/auth/login', undefined, { email: 'saindo@teste.dev', password: PASSWORD });
    expect(relogin.status).toBe(401);
  });

  it('libera o mesmo e-mail para entrar em outra organização após a remoção', async () => {
    const managerA = await createOrganization('Org Saida', 'saida-a@teste.dev');
    const employeeToken = await hireEmployee(managerA, 'portavel@teste.dev');
    const employeeId = await whoAmI(employeeToken);
    await call('POST', `/api/team/${employeeId}/offboard`, managerA);

    const { purgeExpiredOffboardings } = await import('./services/offboarding.service');
    purgeExpiredOffboardings(new Date(Date.now() + 8 * 24 * 60 * 60 * 1000));

    const managerB = await createOrganization('Org Entrada', 'entrada-b@teste.dev');
    const invite = await call('POST', '/api/organizations/invites', managerB, {
      email: 'portavel@teste.dev',
      role: 'employee',
      jobTitle: 'Analista',
      weeklyCapacityHours: 40,
      capacityPeriod: 'week',
    });
    expect(invite.status).toBe(201);
  });

  it('libera etapas em andamento, recusa gestores e usuários de outra organização', async () => {
    const managerToken = await createOrganization('Org Pendencias', 'pendencias@teste.dev');
    const managerId = await whoAmI(managerToken);
    const employeeToken = await hireEmployee(managerToken, 'com.pendencia@teste.dev');
    const employeeId = await whoAmI(employeeToken);

    const created = await call('POST', '/api/processes', managerToken, {
      form: {
        title: 'Processo com pendência',
        description: 'Processo que ainda tem etapa aberta.',
        category: 'active',
        scheduleMode: 'occasional',
        recurrence: '',
        deadline: '15-08-2030',
        hasRelativeDeadline: false,
        deadlineRelativeValue: '',
        deadlineRelativeUnit: 'days',
        status: 'in_progress',
        steps: [
          { key: 'a', title: 'Etapa aberta', description: 'Como realizar a etapa aberta.', estimatedHours: '4', hasTimeEstimate: true, assigneeIds: [] },
        ],
        processAssigneeIds: [],
        activatorIds: [],
      },
    });
    const processId = created.body.id as string;
    const detail = await call('GET', `/api/processes/${processId}`, managerToken);
    const stepId = (detail.body.steps as Array<{ id: string }>)[0].id;
    await call('PUT', `/api/processes/${processId}/distribution`, managerToken, {
      assignees: { [stepId]: [employeeId] },
    });

    // Etapa em andamento: o colaborador sai dela e, como era o único responsável, a etapa fica pendente.
    const released = await call('POST', `/api/team/${employeeId}/offboard`, managerToken);
    expect(released.status).toBe(200);
    const afterRelease = await call('GET', `/api/processes/${processId}`, managerToken);
    const releasedStep = (afterRelease.body.steps as Array<{ id: string; assigneeIds?: string[]; status: string }>).find((item) => item.id === stepId);
    expect(releasedStep?.assigneeIds ?? []).toEqual([]);
    expect(releasedStep?.status).toBe('pending');

    expect((await call('POST', `/api/team/${managerId}/offboard`, managerToken)).status).toBe(400);
    expect((await call('POST', '/api/team/usuario-inexistente/offboard', managerToken)).status).toBe(404);

    const otherManager = await createOrganization('Org Vizinha', 'vizinha@teste.dev');
    const otherEmployee = await whoAmI(await hireEmployee(otherManager, 'de.outra@teste.dev'));
    expect((await call('POST', `/api/team/${otherEmployee}/offboard`, managerToken)).status).toBe(404);
  });

  it('a etapa com outro responsável continua com ele quando o colaborador sai', async () => {
    const managerToken = await createOrganization('Org Responsaveis', 'responsaveis@teste.dev');
    const managerId = await whoAmI(managerToken);
    const employeeToken = await hireEmployee(managerToken, 'divide.etapa@teste.dev');
    const employeeId = await whoAmI(employeeToken);
    const created = await call('POST', '/api/processes', managerToken, {
      form: {
        title: 'Etapa compartilhada',
        description: 'Processo com etapa dividida entre duas pessoas.',
        category: 'active',
        scheduleMode: 'occasional',
        recurrence: '',
        deadline: '15-08-2030',
        hasRelativeDeadline: false,
        deadlineRelativeValue: '',
        deadlineRelativeUnit: 'days',
        status: 'in_progress',
        steps: [
          { key: 'a', title: 'Etapa dividida', description: 'Como realizar a etapa dividida.', estimatedHours: '4', hasTimeEstimate: true, assigneeIds: [] },
        ],
        processAssigneeIds: [],
        activatorIds: [],
      },
    });
    const processId = created.body.id as string;
    const detail = await call('GET', `/api/processes/${processId}`, managerToken);
    const stepId = (detail.body.steps as Array<{ id: string }>)[0].id;
    await call('PUT', `/api/processes/${processId}/distribution`, managerToken, {
      assignees: { [stepId]: [employeeId, managerId] },
    });

    expect((await call('POST', `/api/team/${employeeId}/offboard`, managerToken)).status).toBe(200);
    const after = await call('GET', `/api/processes/${processId}`, managerToken);
    const step = (after.body.steps as Array<{ id: string; assigneeIds?: string[]; status: string }>).find((item) => item.id === stepId);
    expect(step?.assigneeIds).toEqual([managerId]);
    expect(step?.status).toBe('assigned');
  });
});
