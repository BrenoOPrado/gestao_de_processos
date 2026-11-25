/** Ramos de consentimento, convites expirados, códigos de senha, contas gestoras e tokens. */
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import {
  PASSWORD,
  call,
  closeApp,
  createProcess,
  hireEmployee,
  lastResetCode,
  registerOrganization,
  whoAmI,
} from './test/harness';

afterAll(async () => {
  await closeApp();
});

afterEach(() => {
  vi.useRealTimers();
});

async function workersSetup(name: string, email: string) {
  const managerToken = await registerOrganization(name, email);
  const managerId = (await whoAmI(managerToken)).id;
  const employeeToken = await hireEmployee(managerToken, `ramo.${email}`);
  const employeeId = (await whoAmI(employeeToken)).id;
  return { managerToken, managerId, employeeToken, employeeId };
}

describe('consentimento para exclusão de processo com etapa concluída', () => {
  it('colaborador pede avaliação ou concorda em desconsiderar', async () => {
    const { managerToken, managerId, employeeToken, employeeId } = await workersSetup('Org Consentimento', 'consentimento@teste.dev');
    const { id, steps } = await createProcess(managerToken, 'Processo a excluir', [{}, {}]);
    await call('PUT', `/api/processes/${id}/distribution`, managerToken, {
      assignees: { [steps[0].id]: [managerId], [steps[1].id]: [employeeId] },
    });
    await call('POST', `/api/steps/${steps[1].id}/complete`, employeeToken, { userId: employeeId, actualHours: 5 });

    const deleted = await call('POST', `/api/processes/${id}/delete`, managerToken, { mode: 'disregard' });
    expect(deleted.status).toBe(200);

    const consents = await call('GET', `/api/users/${employeeId}/deletion-consents`, employeeToken);
    const pending = (consents.body as unknown as Array<{ id: string; decision: string }>).find((item) => item.decision === 'pending');
    expect(pending).toBeDefined();

    const requested = await call('POST', `/api/deletion-consents/${pending!.id}/respond`, employeeToken, {
      decision: 'request_evaluation',
    });
    expect(requested.status).toBe(200);

    // Segundo processo: o colaborador concorda em desconsiderar.
    const second = await createProcess(managerToken, 'Outro processo a excluir', [{}, {}]);
    await call('PUT', `/api/processes/${second.id}/distribution`, managerToken, {
      assignees: { [second.steps[1].id]: [employeeId] },
    });
    await call('POST', `/api/steps/${second.steps[1].id}/complete`, employeeToken, { userId: employeeId, actualHours: 2 });
    await call('POST', `/api/processes/${second.id}/delete`, managerToken, { mode: 'disregard' });
    const secondConsents = await call('GET', `/api/users/${employeeId}/deletion-consents`, employeeToken);
    const secondPending = (secondConsents.body as unknown as Array<{ id: string; decision: string }>).find((item) => item.decision === 'pending');
    const agreed = await call('POST', `/api/deletion-consents/${secondPending!.id}/respond`, employeeToken, {
      decision: 'agree_disregard',
    });
    expect(agreed.status).toBe(200);
  });
});

describe('conclusão por procuração recusada e sobrecarga aceita', () => {
  it('colaborador recusa a conclusão feita pelo gestor e aceita uma atribuição pesada', async () => {
    const { managerToken, managerId, employeeToken, employeeId } = await workersSetup('Org Procuracao', 'procuracao@teste.dev');
    const { id, steps } = await createProcess(managerToken, 'Processo por procuração', [{}, {}]);
    await call('PUT', `/api/processes/${id}/distribution`, managerToken, {
      assignees: { [steps[0].id]: [managerId], [steps[1].id]: [employeeId] },
    });
    await call('POST', `/api/steps/${steps[1].id}/complete-on-behalf`, managerToken, {
      onBehalfUserId: employeeId,
      actualHours: 7,
    });
    const consents = await call('GET', `/api/users/${employeeId}/proxy-consents`, employeeToken);
    const consentId = (consents.body as unknown as Array<{ id: string }>)[0].id;
    const disagreed = await call('POST', `/api/proxy-consents/${consentId}/respond`, employeeToken, { decision: 'disagreed' });
    expect(disagreed.status).toBe(200);

    // Atribuição que excede 95% da capacidade: o colaborador aceita com mensagem.
    const twoDays = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    const deadline = `${String(twoDays.getDate()).padStart(2, '0')}-${String(twoDays.getMonth() + 1).padStart(2, '0')}-${twoDays.getFullYear()}`;
    const heavy = await createProcess(managerToken, 'Processo pesado', [{ estimatedHours: '40' }], { deadline });
    await call('PUT', `/api/processes/${heavy.id}/distribution`, managerToken, {
      assignees: { [heavy.steps[0].id]: [employeeId] },
    });
    const overload = await call('GET', `/api/users/${employeeId}/overload-consents`, employeeToken);
    const pending = (overload.body as unknown as Array<{ id: string; decision: string }>).find((item) => item.decision === 'pending');
    const accepted = await call('POST', `/api/overload-consents/${pending!.id}/respond`, employeeToken, {
      decision: 'accepted',
      message: 'Aceito a atribuição e reorganizo as outras entregas.',
    });
    expect(accepted.status).toBe(200);
  });
});

describe('convite expirado', () => {
  it('recusa aceitar um convite depois de 12 horas', async () => {
    const managerToken = await registerOrganization('Org Expira', 'expira@teste.dev');
    const invite = await call('POST', '/api/organizations/invites', managerToken, {
      email: 'atrasado@teste.dev',
      role: 'employee',
      jobTitle: 'Analista',
      weeklyCapacityHours: 40,
      capacityPeriod: 'week',
    });
    const url = new URL(invite.body.acceptUrl as string);

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.now() + 13 * 60 * 60 * 1000));

    const accepted = await call('POST', '/api/auth/register/invite', undefined, {
      inviteId: url.searchParams.get('invite'),
      token: url.searchParams.get('token'),
      name: 'Atrasado',
      password: PASSWORD,
      confirmPassword: PASSWORD,
    });
    expect(accepted.status).toBeGreaterThanOrEqual(400);
    expect(String(accepted.body.error)).toMatch(/expir/i);
  });
});

describe('código de redefinição de senha', () => {
  it('recusa código expirado e bloqueia após tentativas erradas', async () => {
    await registerOrganization('Org Codigo', 'codigo@teste.dev');
    await call('POST', '/api/auth/password/forgot', undefined, { email: 'codigo@teste.dev' });
    const code = lastResetCode();

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const wrong = await call('POST', '/api/auth/password/reset', undefined, {
        email: 'codigo@teste.dev',
        code: '000000',
        password: 'nova-senha-2026',
        confirmPassword: 'nova-senha-2026',
      });
      expect(wrong.status).toBeGreaterThanOrEqual(400);
    }
    const blocked = await call('POST', '/api/auth/password/reset', undefined, {
      email: 'codigo@teste.dev',
      code,
      password: 'nova-senha-2026',
      confirmPassword: 'nova-senha-2026',
    });
    expect(blocked.status).toBeGreaterThanOrEqual(400);

    await call('POST', '/api/auth/password/forgot', undefined, { email: 'codigo@teste.dev' });
    const fresh = lastResetCode();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.now() + 30 * 60 * 1000));
    const expired = await call('POST', '/api/auth/password/reset', undefined, {
      email: 'codigo@teste.dev',
      code: fresh,
      password: 'nova-senha-2026',
      confirmPassword: 'nova-senha-2026',
    });
    expect(expired.status).toBeGreaterThanOrEqual(400);
  });
});

describe('exclusão de conta gestora', () => {
  it('passa a criação para outro gestor e, sendo o único, remove a organização', async () => {
    const creatorToken = await registerOrganization('Org Sucessao', 'sucessao@teste.dev');
    const invite = await call('POST', '/api/organizations/invites', creatorToken, {
      email: 'sucessor@teste.dev',
      role: 'manager',
      jobTitle: 'Diretor',
      weeklyCapacityHours: 40,
      capacityPeriod: 'week',
    });
    const url = new URL(invite.body.acceptUrl as string);
    await call('POST', '/api/auth/register/invite', undefined, {
      inviteId: url.searchParams.get('invite'),
      token: url.searchParams.get('token'),
      name: 'Sucessor',
      password: PASSWORD,
      confirmPassword: PASSWORD,
    });

    const preview = await call('GET', '/api/auth/me/deletion', creatorToken);
    expect(preview.body.deletesOrganization).toBe(false);
    expect((await call('DELETE', '/api/auth/me', creatorToken)).status).toBe(200);

    const successorLogin = await call('POST', '/api/auth/login', undefined, { email: 'sucessor@teste.dev', password: PASSWORD });
    expect(successorLogin.status).toBe(200);
    const successorToken = successorLogin.body.token as string;
    const org = await call('GET', '/api/organization', successorToken);
    expect(org.status).toBe(200);

    const lastPreview = await call('GET', '/api/auth/me/deletion', successorToken);
    expect(lastPreview.body.deletesOrganization).toBe(true);
    expect((await call('DELETE', '/api/auth/me', successorToken)).status).toBe(200);
    const gone = await call('POST', '/api/auth/login', undefined, { email: 'sucessor@teste.dev', password: PASSWORD });
    expect(gone.status).toBe(401);
  });
});

describe('sessão com token adulterado', () => {
  it('recusa token com assinatura inválida', async () => {
    const token = await registerOrganization('Org Token', 'token@teste.dev');
    const [header, payload] = token.split('.');
    const forged = `${header}.${payload}.assinatura-invalida`;
    expect((await call('GET', '/api/auth/me', forged)).status).toBe(401);
  });
});

describe('reativação com responsáveis e prazo na ativação', () => {
  it('ativa o modelo reativo já atribuindo colaborador e prazo', async () => {
    const managerToken = await registerOrganization('Org Reativo Pleno', 'reativo-pleno@teste.dev');
    const employeeToken = await hireEmployee(managerToken, 'reativo.pleno@teste.dev');
    const employeeId = (await whoAmI(employeeToken)).id;
    const template = await createProcess(managerToken, 'Modelo de incidente', [{}], {
      category: 'reactive',
      scheduleMode: 'occasional',
      deadline: '',
      hasRelativeDeadline: false,
    });
    const activated = await call('POST', '/api/processes/activate-reactive', managerToken, {
      templateId: template.id,
      title: 'Incidente em produção 9',
      instanceDescription: 'Falha intermitente no login de clientes da região norte.',
      deadline: '20-12-2030',
      assigneeIds: [employeeId],
    });
    expect(activated.status).toBe(201);
    const list = await call('GET', `/api/users/${employeeId}/related-processes`, employeeToken);
    expect(JSON.stringify(list.body)).toContain('Incidente em produção 9');
  });
});
