/** Validações de convite e cadastro, carga com urgência, análises mensais e detalhe do processo para o colaborador. */
import { afterAll, describe, expect, it } from 'vitest';
import { PASSWORD, call, closeApp, createProcess, hireEmployee, registerOrganization, whoAmI } from './test/harness';

afterAll(async () => {
  await closeApp();
});

describe('validações de convite', () => {
  it('recusa e-mail, cargo e capacidade inválidos, e e-mail já cadastrado', async () => {
    const managerToken = await registerOrganization('Org Validacao Convite', 'validacao-convite@teste.dev');
    const base = { role: 'employee', jobTitle: 'Analista', weeklyCapacityHours: 40, capacityPeriod: 'week' };

    expect((await call('POST', '/api/organizations/invites', managerToken, { ...base, email: 'nao-e-email' })).status).toBe(400);
    expect((await call('POST', '/api/organizations/invites', managerToken, { ...base, email: 'ok@teste.dev', jobTitle: '' })).status).toBe(400);
    expect((await call('POST', '/api/organizations/invites', managerToken, { ...base, email: 'ok@teste.dev', weeklyCapacityHours: -5 })).status).toBe(400);
    expect((await call('POST', '/api/organizations/invites', managerToken, { ...base, email: 'ok@teste.dev', capacityPeriod: 'ano' })).status).toBe(400);
    expect((await call('POST', '/api/organizations/invites', managerToken, { ...base, email: 'validacao-convite@teste.dev' })).status).toBe(400);

    const manager = await call('POST', '/api/organizations/invites', managerToken, {
      email: 'novo.gestor@teste.dev',
      role: 'manager',
      jobTitle: 'Coordenador',
      weeklyCapacityHours: 20,
      capacityPeriod: 'day',
    });
    expect(manager.status).toBe(201);
  });

  it('recusa aceitar convite com nome curto ou senhas diferentes, e reenviar convite já usado', async () => {
    const managerToken = await registerOrganization('Org Aceite Convite', 'aceite-convite@teste.dev');
    const invite = await call('POST', '/api/organizations/invites', managerToken, {
      email: 'aceite@teste.dev',
      role: 'employee',
      jobTitle: 'Analista',
      weeklyCapacityHours: 40,
      capacityPeriod: 'week',
    });
    const url = new URL(invite.body.acceptUrl as string);
    const inviteId = url.searchParams.get('invite');
    const rawToken = url.searchParams.get('token');

    const shortName = await call('POST', '/api/auth/register/invite', undefined, {
      inviteId, token: rawToken, name: 'A', password: PASSWORD, confirmPassword: PASSWORD,
    });
    expect(shortName.status).toBe(400);

    const mismatch = await call('POST', '/api/auth/register/invite', undefined, {
      inviteId, token: rawToken, name: 'Pessoa Aceite', password: PASSWORD, confirmPassword: 'outra-senha-2026',
    });
    expect(mismatch.status).toBe(400);

    await call('POST', '/api/auth/register/invite', undefined, {
      inviteId, token: rawToken, name: 'Pessoa Aceite', password: PASSWORD, confirmPassword: PASSWORD,
    });
    const resendUsed = await call('POST', `/api/organizations/invites/${inviteId}/resend`, managerToken);
    expect(resendUsed.status).toBe(400);

    expect((await call('POST', '/api/organizations/invites/inexistente/resend', managerToken)).status).toBe(404);
  });
});

describe('validações de cadastro de organização', () => {
  it('recusa dados inválidos e aceita cores da marca', async () => {
    const base = { name: 'Gestora', email: 'cadastro.valido@teste.dev', password: PASSWORD, confirmPassword: PASSWORD, jobTitle: 'Gerente' };
    expect((await call('POST', '/api/auth/register/organization', undefined, { ...base, organizationName: 'A' })).status).toBe(400);
    expect((await call('POST', '/api/auth/register/organization', undefined, { ...base, organizationName: 'Org Nome', name: 'G' })).status).toBe(400);
    expect((await call('POST', '/api/auth/register/organization', undefined, { ...base, organizationName: 'Org Email', email: 'sem-arroba' })).status).toBe(400);
    expect((await call('POST', '/api/auth/register/organization', undefined, {
      ...base, organizationName: 'Org Cor', email: 'cor@teste.dev', brandColors: { primary: 'nao-e-cor' },
    })).status).toBe(400);
    expect((await call('POST', '/api/auth/register/organization', undefined, {
      ...base, organizationName: 'Org Cor Valida', email: 'cor-valida@teste.dev',
      brandColors: { primary: '#3F51B5', secondary: '#6C4CE8', accent: '#C9992A' },
    })).status).toBe(201);
  });
});

describe('carga, análises e detalhe do processo para o colaborador', () => {
  it('mostra a carga com urgência, o detalhe do gestor e a análise mensal após avaliar', async () => {
    const managerToken = await registerOrganization('Org Carga Urgencia', 'carga-urgencia@teste.dev');
    const managerId = (await whoAmI(managerToken)).id;
    const employeeToken = await hireEmployee(managerToken, 'carga.urgente@teste.dev');
    const employeeId = (await whoAmI(employeeToken)).id;

    const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const deadline = `${String(soon.getDate()).padStart(2, '0')}-${String(soon.getMonth() + 1).padStart(2, '0')}-${soon.getFullYear()}`;
    const { id, steps } = await createProcess(managerToken, 'Processo com urgência', [{ estimatedHours: '6' }, { estimatedHours: '3' }], { deadline });
    await call('PUT', `/api/processes/${id}/distribution`, managerToken, {
      assignees: { [steps[0].id]: [employeeId], [steps[1].id]: [managerId] },
    });

    const workload = await call('GET', `/api/users/${employeeId}/workload`, employeeToken);
    expect(workload.status).toBe(200);
    const detail = await call('GET', `/api/users/${employeeId}/workload/detail`, managerToken);
    expect(detail.status).toBe(200);

    const processDetail = await call('GET', `/api/users/${employeeId}/processes/${id}/detail`, employeeToken);
    expect(processDetail.status).toBe(200);
    expect(processDetail.body.userStepIds).toEqual([steps[0].id]);

    await call('POST', `/api/steps/${steps[0].id}/complete`, employeeToken, { userId: employeeId, actualHours: 5 });
    await call('POST', `/api/steps/${steps[1].id}/complete`, managerToken, { userId: managerId, actualHours: 2 });
    const evaluated = await call('POST', `/api/processes/${id}/feedback`, managerToken, {
      managerId,
      overallScore: 9,
      attributions: [{ stepId: steps[0].id, impact: 'positive' }],
    });
    expect(evaluated.status).toBe(201);

    const analytics = await call('GET', '/api/analytics/monthly-efficiency', managerToken);
    expect(analytics.status).toBe(200);
    expect(JSON.stringify(analytics.body)).toContain(employeeId);
  });
});
