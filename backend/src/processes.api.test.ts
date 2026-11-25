/** Ciclo de vida dos processos pela API: edição, distribuição, conclusão, comentários, exclusão e restauração. */
import { afterAll, describe, expect, it } from 'vitest';
import { call, closeApp, createProcess, hireEmployee, processPayload, registerOrganization, whoAmI } from './test/harness';

afterAll(async () => {
  await closeApp();
});

describe('processos: edição e consulta', () => {
  it('lista, detalha e atualiza um processo, recusando edição com versão antiga', async () => {
    const token = await registerOrganization('Org Edicao', 'edicao@teste.dev');
    const { id } = await createProcess(token, 'Processo original');

    const list = await call('GET', '/api/processes', token);
    expect(JSON.stringify(list.body)).toContain('Processo original');

    expect((await call('GET', '/api/processes/inexistente', token)).status).toBe(404);

    const updated = await call('PUT', `/api/processes/${id}`, token, processPayload('Processo editado'));
    expect(updated.status).toBe(200);
    expect(updated.body.title).toBe('Processo editado');

    const stale = await call('PUT', `/api/processes/${id}`, token, {
      ...processPayload('Edição antiga'),
      expectedUpdatedAt: '2020-01-01T00:00:00.000Z',
    });
    expect(stale.status).toBe(409);
    expect(String(stale.body.error)).toContain('editado');
  });

  it('recusa criar processo sem permissão para o colaborador', async () => {
    const managerToken = await registerOrganization('Org Permissao', 'permissao@teste.dev');
    const employeeToken = await hireEmployee(managerToken, 'sem.permissao@teste.dev');
    const denied = await call('POST', '/api/processes', employeeToken, processPayload('Não pode'));
    expect(denied.status).toBe(403);
  });
});

describe('distribuição de etapas', () => {
  it('consulta, valida e grava a distribuição, inclusive para colaborador', async () => {
    const managerToken = await registerOrganization('Org Distribuicao', 'distribuicao@teste.dev');
    const employeeToken = await hireEmployee(managerToken, 'responsavel@teste.dev');
    const employeeId = (await whoAmI(employeeToken)).id;
    const { id, steps } = await createProcess(managerToken, 'Processo distribuído');

    const distribution = await call('GET', `/api/processes/${id}/distribution`, managerToken);
    expect(distribution.status).toBe(200);

    const validation = await call('GET', `/api/processes/${id}/distribution/validation`, managerToken);
    expect(validation.status).toBe(200);

    const assigned = await call('PUT', `/api/processes/${id}/distribution`, managerToken, {
      assignees: { [steps[0].id]: [employeeId] },
    });
    expect(assigned.status).toBe(200);

    const employeeView = await call('GET', `/api/users/${employeeId}/related-processes`, employeeToken);
    expect(JSON.stringify(employeeView.body)).toContain('Processo distribuído');

    const employeeEdit = await call('PUT', `/api/processes/${id}/distribution`, employeeToken, {
      assignees: { [steps[0].id]: [] },
    });
    expect(employeeEdit.status).toBeGreaterThanOrEqual(400);
  });
});

describe('conclusão de etapas', () => {
  it('exige quantidade realizada, conclui etapa e concluir em nome de outro com aceite', async () => {
    const managerToken = await registerOrganization('Org Conclusao API', 'conclusao-api@teste.dev');
    const managerId = (await whoAmI(managerToken)).id;
    const employeeToken = await hireEmployee(managerToken, 'colega@teste.dev');
    const employeeId = (await whoAmI(employeeToken)).id;
    const { id, steps } = await createProcess(managerToken, 'Processo com conclusão', [
      { assigneeIds: [managerId] },
      { assigneeIds: [employeeId] },
    ]);
    await call('PUT', `/api/processes/${id}/distribution`, managerToken, {
      assignees: { [steps[0].id]: [managerId], [steps[1].id]: [employeeId] },
    });

    const zero = await call('POST', `/api/steps/${steps[0].id}/complete`, managerToken, { userId: managerId, actualHours: 0 });
    expect(zero.status).toBe(400);

    const done = await call('POST', `/api/steps/${steps[0].id}/complete`, managerToken, { userId: managerId, actualHours: 3 });
    expect(done.status).toBe(200);

    const again = await call('POST', `/api/steps/${steps[0].id}/complete`, managerToken, { userId: managerId, actualHours: 3 });
    expect(again.status).toBe(400);

    const previous = await call('GET', `/api/steps/${steps[1].id}/previous`, employeeToken);
    expect(previous.status).toBe(200);

    // O gestor conclui pela colega ausente: ela recebe o pedido de concordância.
    const proxy = await call('POST', `/api/steps/${steps[1].id}/complete-on-behalf`, managerToken, {
      onBehalfUserId: employeeId,
      actualHours: 4,
    });
    expect(proxy.status).toBe(200);

    const consents = await call('GET', `/api/users/${employeeId}/proxy-consents`, employeeToken);
    const consentId = ((consents.body as unknown as Array<{ id: string }>)[0] ?? { id: '' }).id;
    expect(consentId).not.toBe('');
    const agreed = await call('POST', `/api/proxy-consents/${consentId}/respond`, employeeToken, { decision: 'agreed' });
    expect(agreed.status).toBe(200);
  });
});

describe('comentários por etapa', () => {
  it('cria, lista, edita e apaga comentário dentro da janela de 3 horas', async () => {
    const token = await registerOrganization('Org Comentarios', 'comentarios@teste.dev');
    const { id, steps } = await createProcess(token, 'Processo com comentários');
    const stepId = steps[0].id;

    const created = await call('POST', `/api/processes/${id}/steps/${stepId}/comments`, token, { content: 'Primeiro comentário.' });
    expect(created.status).toBe(200);
    const commentId = (created.body as unknown as Array<{ id: string }>).at(-1)!.id;

    const list = await call('GET', `/api/processes/${id}/steps/${stepId}/comments`, token);
    expect(JSON.stringify(list.body)).toContain('Primeiro comentário.');

    const edited = await call('PATCH', `/api/step-comments/${commentId}`, token, { content: 'Comentário revisado.' });
    expect(edited.status).toBe(200);

    const removed = await call('DELETE', `/api/step-comments/${commentId}`, token);
    expect(removed.status).toBe(200);
    const row = (removed.body as unknown as Array<{ id: string; deletedAt?: string }>).find((c) => c.id === commentId);
    expect(row?.deletedAt).toBeTruthy();
  });
});

describe('exclusão e restauração', () => {
  it('exclui processo sem etapas concluídas de forma imediata', async () => {
    const token = await registerOrganization('Org Exclusao', 'exclusao@teste.dev');
    const { id } = await createProcess(token, 'Processo sem andamento');
    const deleted = await call('POST', `/api/processes/${id}/delete`, token, {});
    expect(deleted.status).toBe(200);
    const list = await call('GET', '/api/processes', token);
    const removedProcess = (list.body as unknown as Array<{ id: string; deletedAt?: string }>).find((p) => p.id === id);
    expect(removedProcess?.deletedAt).toBeTruthy();
  });

  it('exige escolha entre avaliar ou desconsiderar quando há etapa concluída, e restaura', async () => {
    const token = await registerOrganization('Org Restauracao', 'restauracao@teste.dev');
    const managerId = (await whoAmI(token)).id;
    const { id, steps } = await createProcess(token, 'Processo com etapa concluída', [{ assigneeIds: [managerId] }, {}]);
    await call('PUT', `/api/processes/${id}/distribution`, token, { assignees: { [steps[0].id]: [managerId] } });
    await call('POST', `/api/steps/${steps[0].id}/complete`, token, { userId: managerId, actualHours: 2 });

    const withoutMode = await call('POST', `/api/processes/${id}/delete`, token, {});
    expect(withoutMode.status).toBe(400);

    const disregarded = await call('POST', `/api/processes/${id}/delete`, token, { mode: 'disregard' });
    expect(disregarded.status).toBe(200);

    const restored = await call('POST', `/api/processes/${id}/restore`, token, {});
    expect(restored.status).toBe(200);
  });
});

describe('processo reativo', () => {
  it('ativa um modelo reativo com descrição válida e recusa descrição curta', async () => {
    const token = await registerOrganization('Org Reativo', 'reativo@teste.dev');
    const template = await createProcess(token, 'Tratar reclamação', [{}], {
      category: 'reactive',
      scheduleMode: 'occasional',
      deadline: '',
      hasRelativeDeadline: false,
    });
    const templateId = template.id;

    const short = await call('POST', '/api/processes/activate-reactive', token, {
      templateId,
      title: 'Reclamação 1',
      instanceDescription: 'curta',
    });
    expect(short.status).toBe(400);

    const ok = await call('POST', '/api/processes/activate-reactive', token, {
      templateId,
      title: 'Reclamação 1',
      instanceDescription: 'Cliente relatou atraso de três dias na entrega do pedido 4421.',
    });
    expect(ok.status).toBe(201);

    const duplicate = await call('POST', '/api/processes/activate-reactive', token, {
      templateId,
      title: 'Reclamação 2',
      instanceDescription: 'Cliente relatou atraso de três dias na entrega do pedido 4421.',
    });
    expect(duplicate.status).toBe(400);
  });
});
