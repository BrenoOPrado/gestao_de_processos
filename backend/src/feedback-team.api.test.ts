/**
 * Avaliação, problemas herdados, consentimentos e consultas da equipe pela API.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { call, closeApp, createProcess, hireEmployee, registerOrganization, whoAmI } from './test/harness';

afterAll(async () => {
  await closeApp();
});

async function setupTeam(name: string, email: string) {
  const managerToken = await registerOrganization(name, email);
  const managerId = (await whoAmI(managerToken)).id;
  const employeeToken = await hireEmployee(managerToken, `colab.${email}`);
  const employeeId = (await whoAmI(employeeToken)).id;
  return { managerToken, managerId, employeeToken, employeeId };
}

describe('problema herdado da etapa anterior', () => {
  it('colaborador reporta, gestor confirma e o registro aparece no processo', async () => {
    const { managerToken, managerId, employeeToken, employeeId } = await setupTeam('Org Herdado', 'herdado@teste.dev');
    const { id, steps } = await createProcess(managerToken, 'Processo com problema herdado', [{}, {}]);
    await call('PUT', `/api/processes/${id}/distribution`, managerToken, {
      assignees: { [steps[0].id]: [managerId], [steps[1].id]: [employeeId] },
    });
    await call('POST', `/api/steps/${steps[0].id}/complete`, managerToken, { userId: managerId, actualHours: 3 });

    const reported = await call('POST', `/api/steps/${steps[1].id}/complete`, employeeToken, {
      userId: employeeId,
      actualHours: 5,
      inheritedProblem: {
        attributedStepId: steps[0].id,
        description: 'O dado recebido na etapa anterior veio incompleto.',
      },
    });
    expect(reported.status).toBe(200);

    const pending = await call('GET', '/api/inherited-problems/pending', managerToken);
    const claims = pending.body as unknown as Array<{ id: string; status: string }>;
    expect(claims.length).toBeGreaterThanOrEqual(1);

    const forProcess = await call('GET', `/api/processes/${id}/inherited-problems`, managerToken);
    expect(forProcess.status).toBe(200);

    const resolved = await call('POST', `/api/inherited-problems/${claims[0].id}/resolve`, managerToken, {
      decision: 'confirmed',
      managerNote: 'Confirmado após conferência com a etapa anterior.',
    });
    expect(resolved.status).toBe(200);
  });
});

describe('avaliação do processo concluído', () => {
  it('gestor avalia, colaborador vê a própria auditoria e o gestor não entra na eficiência', async () => {
    const { managerToken, managerId, employeeToken, employeeId } = await setupTeam('Org Avaliacao', 'avaliacao@teste.dev');
    const { id, steps } = await createProcess(managerToken, 'Processo avaliado', [{}, {}]);
    await call('PUT', `/api/processes/${id}/distribution`, managerToken, {
      assignees: { [steps[0].id]: [managerId], [steps[1].id]: [employeeId] },
    });
    await call('POST', `/api/steps/${steps[0].id}/complete`, managerToken, { userId: managerId, actualHours: 4 });
    await call('POST', `/api/steps/${steps[1].id}/complete`, employeeToken, { userId: employeeId, actualHours: 6 });

    const context = await call('GET', `/api/processes/${id}/feedback-context`, managerToken);
    expect(context.status).toBe(200);

    const evaluated = await call('POST', `/api/processes/${id}/feedback`, managerToken, {
      managerId,
      overallScore: 7,
      attributions: [{ stepId: steps[1].id, impact: 'negative', comment: 'Entrega atrasou um dia.' }],
      optionalNotes: 'Bom andamento geral.',
    });
    expect(evaluated.status).toBe(201);

    const feedbacks = await call('GET', `/api/processes/${id}/feedbacks`, managerToken);
    expect(feedbacks.status).toBe(200);
    expect((await call('GET', `/api/processes/${id}/feedbacks`, employeeToken)).status).toBe(403);

    const audit = await call('GET', `/api/users/${employeeId}/feedback-audit`, employeeToken);
    expect(audit.status).toBe(200);
    expect(JSON.stringify(audit.body)).toContain(id);

    const managerAudit = await call('GET', `/api/users/${managerId}/feedback-audit`, managerToken);
    expect(managerAudit.body as unknown as unknown[]).toEqual([]);

    const efficiency = await call('GET', `/api/users/${employeeId}/efficiency`, employeeToken);
    expect(efficiency.status).toBe(200);

    const pending = await call('GET', `/api/managers/${managerId}/pending-feedback`, managerToken);
    expect(JSON.stringify(pending.body)).not.toContain(id);
  });
});

describe('equipe, carga e consentimentos', () => {
  it('consulta carga, processos e registros, e responde à sobrecarga com mensagem', async () => {
    const { managerToken, managerId, employeeToken, employeeId } = await setupTeam('Org Equipe', 'equipe@teste.dev');
    const twoDays = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    const dd = String(twoDays.getDate()).padStart(2, '0');
    const mm = String(twoDays.getMonth() + 1).padStart(2, '0');
    const deadline = `${dd}-${mm}-${twoDays.getFullYear()}`;
    const { id, steps } = await createProcess(managerToken, 'Processo pesado', [{ estimatedHours: '40' }], { deadline });

    const heavy = await call('PUT', `/api/processes/${id}/distribution`, managerToken, {
      assignees: { [steps[0].id]: [employeeId] },
    });
    expect(heavy.status).toBe(200);

    expect((await call('GET', `/api/users/${employeeId}/workload`, employeeToken)).status).toBe(200);
    expect((await call('GET', `/api/users/${employeeId}/workload/detail`, managerToken)).status).toBe(200);
    expect((await call('GET', `/api/users/${employeeId}/related-processes`, employeeToken)).status).toBe(200);
    expect((await call('GET', `/api/users/${employeeId}/active-steps`, employeeToken)).status).toBe(200);
    expect((await call('GET', `/api/users/${employeeId}/reactive-templates`, employeeToken)).status).toBe(200);
    expect((await call('GET', `/api/users/${employeeId}/individual-records`, managerToken)).status).toBe(200);
    expect((await call('GET', `/api/users/${employeeId}/deletion-consents`, employeeToken)).status).toBe(200);
    expect((await call('GET', `/api/users/${employeeId}/proxy-consents`, employeeToken)).status).toBe(200);
    expect((await call('GET', `/api/team/available`, managerToken)).status).toBeLessThan(500);
    expect((await call('GET', '/api/analytics/monthly-efficiency', managerToken)).status).toBe(200);
    expect((await call('GET', '/api/analytics/monthly-efficiency', employeeToken)).status).toBe(403);
    expect((await call('GET', `/api/users/${managerId}/workload/detail`, employeeToken)).status).toBe(403);

    const consents = await call('GET', `/api/users/${employeeId}/overload-consents`, employeeToken);
    const pending = (consents.body as unknown as Array<{ id: string; decision: string }>).find((item) => item.decision === 'pending');
    expect(pending).toBeDefined();

    const short = await call('POST', `/api/overload-consents/${pending!.id}/respond`, employeeToken, { decision: 'declined', message: 'curta' });
    expect(short.status).toBe(400);

    const declined = await call('POST', `/api/overload-consents/${pending!.id}/respond`, employeeToken, {
      decision: 'declined',
      message: 'Já tenho outras entregas urgentes esta semana.',
    });
    expect(declined.status).toBe(200);
  });
});
