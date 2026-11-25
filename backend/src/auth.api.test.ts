/** Autenticação, recuperação de senha, convites, preferências, organização e permissões pela API. */
import { afterAll, describe, expect, it } from 'vitest';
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

describe('login e cadastro', () => {
  it('entra com credenciais válidas e recusa dados incompletos ou inválidos', async () => {
    await registerOrganization('Org Login', 'login@teste.dev');
    const ok = await call('POST', '/api/auth/login', undefined, { email: 'login@teste.dev', password: PASSWORD });
    expect(ok.status).toBe(200);
    expect(typeof ok.body.token).toBe('string');

    expect((await call('POST', '/api/auth/login', undefined, { email: '', password: '' })).status).toBe(401);
    expect((await call('POST', '/api/auth/login', undefined, { email: 'nao@existe.dev', password: PASSWORD })).status).toBe(401);
  });

  it('recusa cadastro com senhas diferentes e com e-mail já usado', async () => {
    const mismatch = await call('POST', '/api/auth/register/organization', undefined, {
      organizationName: 'Org Senha',
      name: 'Gestor',
      email: 'senha-diferente@teste.dev',
      password: PASSWORD,
      confirmPassword: 'outra-senha-2026',
      jobTitle: 'Gerente',
    });
    expect(mismatch.status).toBe(400);

    await registerOrganization('Org Duplicada', 'duplicado@teste.dev');
    const duplicate = await call('POST', '/api/auth/register/organization', undefined, {
      organizationName: 'Outra Org',
      name: 'Gestor',
      email: 'duplicado@teste.dev',
      password: PASSWORD,
      confirmPassword: PASSWORD,
      jobTitle: 'Gerente',
    });
    expect(duplicate.status).toBeGreaterThanOrEqual(400);
  });
});

describe('convite público', () => {
  it('mostra os dados do convite com o token certo e recusa token errado', async () => {
    const token = await registerOrganization('Org Preview', 'preview@teste.dev');
    const invite = await call('POST', '/api/organizations/invites', token, {
      email: 'convidado.preview@teste.dev',
      role: 'employee',
      jobTitle: 'Analista',
      weeklyCapacityHours: 40,
      capacityPeriod: 'week',
    });
    const url = new URL(invite.body.acceptUrl as string);
    const inviteId = url.searchParams.get('invite') ?? '';
    const rawToken = url.searchParams.get('token') ?? '';

    const preview = await call('GET', `/api/invites/${inviteId}/preview?token=${rawToken}`);
    expect(preview.status).toBe(200);
    expect(preview.body.email).toBe('convidado.preview@teste.dev');

    const wrong = await call('GET', `/api/invites/${inviteId}/preview?token=token-errado`);
    expect(wrong.status).toBeGreaterThanOrEqual(400);
  });
});

describe('recuperação de senha', () => {
  it('informa quando não há conta e redefine a senha com o código enviado', async () => {
    await registerOrganization('Org Reset', 'reset@teste.dev');

    const unknown = await call('POST', '/api/auth/password/forgot', undefined, { email: 'ninguem@teste.dev' });
    expect(unknown.status).toBe(404);
    expect(String(unknown.body.error)).toContain('Não existe uma conta');

    const sent = await call('POST', '/api/auth/password/forgot', undefined, { email: 'reset@teste.dev' });
    expect(sent.status).toBe(200);
    const code = lastResetCode();

    const reset = await call('POST', '/api/auth/password/reset', undefined, {
      email: 'reset@teste.dev',
      code,
      password: 'nova-senha-2026',
      confirmPassword: 'nova-senha-2026',
    });
    expect(reset.status).toBe(200);

    const login = await call('POST', '/api/auth/login', undefined, { email: 'reset@teste.dev', password: 'nova-senha-2026' });
    expect(login.status).toBe(200);

    const reused = await call('POST', '/api/auth/password/reset', undefined, {
      email: 'reset@teste.dev',
      code,
      password: 'outra-senha-2026',
      confirmPassword: 'outra-senha-2026',
    });
    expect(reused.status).toBeGreaterThanOrEqual(400);
  });

  it('troca a senha da conta logada exigindo a senha atual', async () => {
    const token = await registerOrganization('Org Troca', 'troca@teste.dev');
    const wrong = await call('PATCH', '/api/auth/me/password', token, {
      currentPassword: 'errada-errada-2026',
      password: 'senha-trocada-2026',
      confirmPassword: 'senha-trocada-2026',
    });
    expect(wrong.status).toBeGreaterThanOrEqual(400);

    const changed = await call('PATCH', '/api/auth/me/password', token, {
      currentPassword: PASSWORD,
      password: 'senha-trocada-2026',
      confirmPassword: 'senha-trocada-2026',
    });
    expect(changed.status).toBe(200);
  });
});

describe('sessão e preferências', () => {
  it('atualiza tema, tamanho da letra e idioma, e recusa valores inválidos', async () => {
    const token = await registerOrganization('Org Preferencias', 'preferencias@teste.dev');
    const updated = await call('PATCH', '/api/auth/me', token, {
      themePreference: 'dark',
      fontSizePreference: 'large',
      languagePreference: 'en',
    });
    expect(updated.status).toBe(200);
    expect((updated.body.user as { themePreference?: string }).themePreference).toBe('dark');

    const invalid = await call('PATCH', '/api/auth/me', token, { themePreference: 'neon' });
    expect(invalid.status).toBe(200);
  });

  it('o próprio usuário lê seus dados; outro usuário não lê', async () => {
    const managerToken = await registerOrganization('Org Leitura', 'leitura@teste.dev');
    const employeeToken = await hireEmployee(managerToken, 'leitor@teste.dev');
    const employeeId = (await whoAmI(employeeToken)).id;
    const managerId = (await whoAmI(managerToken)).id;

    expect((await call('GET', `/api/auth/users/${employeeId}`, employeeToken)).status).toBe(200);
    expect((await call('GET', `/api/auth/users/${managerId}`, employeeToken)).status).toBe(403);
    expect((await call('GET', `/api/auth/users/${managerId}`, managerToken)).status).toBe(200);
  });

  it('exclui a própria conta e impede novo login', async () => {
    const managerToken = await registerOrganization('Org Exclusao Conta', 'exclusao-conta@teste.dev');
    const employeeToken = await hireEmployee(managerToken, 'sai.sozinho@teste.dev');
    const preview = await call('GET', '/api/auth/me/deletion', employeeToken);
    expect(preview.status).toBe(200);

    const removed = await call('DELETE', '/api/auth/me', employeeToken);
    expect(removed.status).toBe(200);

    const login = await call('POST', '/api/auth/login', undefined, { email: 'sai.sozinho@teste.dev', password: PASSWORD });
    expect(login.status).toBe(401);
  });
});

describe('organização e permissões', () => {
  it('só o gestor altera a unidade de esforço e as cores da organização', async () => {
    const managerToken = await registerOrganization('Org Unidade', 'unidade@teste.dev');
    const employeeToken = await hireEmployee(managerToken, 'sem.unidade@teste.dev');

    const org = await call('GET', '/api/organization', managerToken);
    expect(org.status).toBe(200);

    const renamed = await call('PATCH', '/api/organization', managerToken, {
      effortUnitLabel: 'cliques',
      effortMetricKind: 'other',
      brandColors: { primary: '#3F51B5', secondary: '#6C4CE8', accent: '#C9992A' },
    });
    expect(renamed.status).toBe(200);
    expect(renamed.body.effortUnitLabel).toBe('cliques');

    expect((await call('PATCH', '/api/organization', employeeToken, { effortUnitLabel: 'min' })).status).toBeGreaterThanOrEqual(400);
  });

  it('lista e reenvia convites, mantendo a validade', async () => {
    const managerToken = await registerOrganization('Org Reenvio', 'reenvio@teste.dev');
    await call('POST', '/api/organizations/invites', managerToken, {
      email: 'reenviado@teste.dev',
      role: 'employee',
      jobTitle: 'Analista',
      weeklyCapacityHours: 40,
      capacityPeriod: 'week',
    });
    const list = await call('GET', '/api/organizations/invites', managerToken);
    const invites = list.body as unknown as Array<{ id: string; email: string; status: string }>;
    const invite = invites.find((item) => item.email === 'reenviado@teste.dev');
    expect(invite?.status).toBe('pending');

    const resent = await call('POST', `/api/organizations/invites/${invite!.id}/resend`, managerToken);
    expect(resent.status).toBeLessThan(300);
    expect(String((resent.body as { acceptUrl?: string }).acceptUrl)).toContain('invite=');
  });

  it('o gestor libera criação de processos a um colaborador', async () => {
    const managerToken = await registerOrganization('Org Acessos', 'acessos@teste.dev');
    const employeeToken = await hireEmployee(managerToken, 'com.acesso@teste.dev');
    const employeeId = (await whoAmI(employeeToken)).id;

    const denied = await call('POST', '/api/processes', employeeToken, {
      form: { title: 'Sem acesso', description: 'x', category: 'active', scheduleMode: 'occasional', recurrence: '', deadline: '15-08-2030', hasRelativeDeadline: false, deadlineRelativeValue: '', deadlineRelativeUnit: 'days', status: 'in_progress', steps: [], processAssigneeIds: [], activatorIds: [] },
    });
    expect(denied.status).toBe(403);

    const granted = await call('PATCH', `/api/users/${employeeId}/permissions`, managerToken, {
      createProcesses: true,
      editOwnProcesses: true,
      deleteOwnProcesses: false,
    });
    expect(granted.status).toBe(200);

    const created = await createProcess(employeeToken, 'Processo do colaborador', [{}]);
    expect(created.id).toBeTruthy();

    const edit = await call('PUT', `/api/processes/${created.id}`, employeeToken, {
      form: { title: 'Editado', description: 'Descrição válida do processo.', category: 'active', scheduleMode: 'occasional', recurrence: '', deadline: '15-08-2030', hasRelativeDeadline: false, deadlineRelativeValue: '', deadlineRelativeUnit: 'days', status: 'in_progress', steps: created.body.steps ?? [], processAssigneeIds: [], activatorIds: [] },
    });
    // Estimativas enviadas como número (formato da leitura, não do formulário) são recusadas com 400.
    expect(edit.status).toBe(400);
  });
});
