/** Pedidos de aceite de sobrecarga somem quando deixam de valer (etapa trocada ou carga abaixo do limite). */
import { afterAll, describe, expect, it } from 'vitest';
import { MOCK_DATABASE } from './store';
import { call, closeApp, createProcess, hireEmployee, registerOrganization, whoAmI } from './test/harness';

afterAll(async () => {
  await closeApp();
});

function deadlineInDays(days: number): string {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
}

async function pendingFor(token: string, userId: string) {
  const reply = await call('GET', `/api/users/${userId}/overload-consents`, token);
  return reply.body as unknown as Array<{ id: string; decision: string }>;
}

describe('pedidos de aceite de sobrecarga acompanham a situação atual', () => {
  it('somem quando a etapa deixa de estar com a pessoa', async () => {
    const managerToken = await registerOrganization('Org Pedido Troca', 'pedido-troca@teste.dev');
    const managerId = (await whoAmI(managerToken)).id;
    const employeeToken = await hireEmployee(managerToken, 'troca.etapa@teste.dev');
    const employeeId = (await whoAmI(employeeToken)).id;

    const heavy = await createProcess(managerToken, 'Processo pesado', [{ estimatedHours: '40' }], { deadline: deadlineInDays(2) });
    await call('PUT', `/api/processes/${heavy.id}/distribution`, managerToken, {
      assignees: { [heavy.steps[0].id]: [employeeId] },
    });
    expect((await pendingFor(employeeToken, employeeId)).filter((c) => c.decision === 'pending')).toHaveLength(1);

    await call('PUT', `/api/processes/${heavy.id}/distribution`, managerToken, {
      assignees: { [heavy.steps[0].id]: [managerId] },
    });
    expect((await pendingFor(employeeToken, employeeId)).filter((c) => c.decision === 'pending')).toHaveLength(0);
  });

  it('somem quando a pessoa deixa de estar acima do limite, e a resposta antiga é recusada', async () => {
    const managerToken = await registerOrganization('Org Pedido Carga', 'pedido-carga@teste.dev');
    const employeeToken = await hireEmployee(managerToken, 'carga.baixa@teste.dev');
    const employeeId = (await whoAmI(employeeToken)).id;

    const heavy = await createProcess(managerToken, 'Processo acima do limite', [{ estimatedHours: '40' }], { deadline: deadlineInDays(2) });
    await call('PUT', `/api/processes/${heavy.id}/distribution`, managerToken, {
      assignees: { [heavy.steps[0].id]: [employeeId] },
    });
    const [pending] = (await pendingFor(employeeToken, employeeId)).filter((c) => c.decision === 'pending');
    expect(pending).toBeDefined();

    // A capacidade passa a comportar a carga: o pedido não faz mais sentido.
    const user = MOCK_DATABASE.users.find((item) => item.id === employeeId);
    if (!user) throw new Error('colaborador não encontrado');
    user.maxCapacityHours = 400;

    expect((await pendingFor(employeeToken, employeeId)).filter((c) => c.decision === 'pending')).toHaveLength(0);
    const answer = await call('POST', `/api/overload-consents/${pending.id}/respond`, employeeToken, {
      decision: 'accepted',
      message: '',
    });
    expect(answer.status).toBe(400);
  });
});
