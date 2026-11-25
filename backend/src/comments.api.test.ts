/** Regras de comentário: edição só pelo autor, janela de 3 horas e comentários de outra organização. */
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { call, closeApp, createProcess, hireEmployee, registerOrganization, whoAmI } from './test/harness';

afterAll(async () => {
  await closeApp();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('comentários por etapa', () => {
  it('só o autor edita, e a edição expira após 3 horas', async () => {
    const managerToken = await registerOrganization('Org Janela Comentario', 'janela-comentario@teste.dev');
    const employeeToken = await hireEmployee(managerToken, 'comentarista@teste.dev');
    const { id, steps } = await createProcess(managerToken, 'Processo com janela de comentário');
    const created = await call('POST', `/api/processes/${id}/steps/${steps[0].id}/comments`, managerToken, { content: 'Comentário do gestor.' });
    const commentId = (created.body as unknown as Array<{ id: string }>).at(-1)!.id;

    const notAuthor = await call('PATCH', `/api/step-comments/${commentId}`, employeeToken, { content: 'Tentativa de edição.' });
    expect(notAuthor.status).toBeGreaterThanOrEqual(400);

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.now() + 4 * 60 * 60 * 1000));
    const late = await call('PATCH', `/api/step-comments/${commentId}`, managerToken, { content: 'Depois do prazo.' });
    expect(late.status).toBeGreaterThanOrEqual(400);
    const lateDelete = await call('DELETE', `/api/step-comments/${commentId}`, managerToken);
    expect(lateDelete.status).toBeGreaterThanOrEqual(400);
  });

  it('não comenta em etapa de outra organização', async () => {
    const managerToken = await registerOrganization('Org Comentario A', 'comentario-a@teste.dev');
    const otherToken = await registerOrganization('Org Comentario B', 'comentario-b@teste.dev');
    const { id, steps } = await createProcess(managerToken, 'Processo fechado da Org A');
    const outsider = await call('POST', `/api/processes/${id}/steps/${steps[0].id}/comments`, otherToken, { content: 'Invasão.' });
    expect(outsider.status).toBe(404);
    const selfId = (await whoAmI(otherToken)).id;
    expect(selfId).toBeTruthy();
  });
});
