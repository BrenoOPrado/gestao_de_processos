/** Avaliação coletiva da gestão e notificações pela API. */
import { afterAll, describe, expect, it } from 'vitest';
import { call, closeApp, hireEmployee, registerOrganization, whoAmI } from './test/harness';

afterAll(async () => {
  await closeApp();
});

interface Topic {
  id: string;
  prompt: string;
  isDefault: boolean;
}

describe('avaliação coletiva da gestão', () => {
  it('configura frequência, cria e edita tópicos, e protege o tópico padrão', async () => {
    const managerToken = await registerOrganization('Org Gestao Avaliacao', 'gestao-avaliacao@teste.dev');

    const dashboard = await call('GET', '/api/management-reviews', managerToken);
    expect(dashboard.status).toBe(200);
    const topics = (dashboard.body.topics as unknown as Topic[]) ?? [];
    expect(topics.some((topic) => topic.isDefault)).toBe(true);
    const defaultTopic = topics.find((topic) => topic.isDefault)!;

    expect((await call('PATCH', '/api/management-reviews/settings', managerToken, { frequency: 'diaria' })).status).toBe(400);
    expect((await call('PATCH', '/api/management-reviews/settings', managerToken, { frequency: 'monthly' })).status).toBe(200);

    expect((await call('POST', '/api/management-reviews/topics', managerToken, { prompt: 'curto' })).status).toBe(400);
    const created = await call('POST', '/api/management-reviews/topics', managerToken, {
      prompt: 'A comunicação das prioridades está clara?',
    });
    expect(created.status).toBe(201);
    const extraId = created.body.id as string;

    const renamed = await call('PATCH', `/api/management-reviews/topics/${extraId}`, managerToken, {
      prompt: 'As prioridades da semana estão claras para a equipe?',
    });
    expect(renamed.status).toBe(200);

    expect((await call('DELETE', `/api/management-reviews/topics/${defaultTopic.id}`, managerToken)).status).toBeGreaterThanOrEqual(400);
    expect((await call('DELETE', `/api/management-reviews/topics/${extraId}`, managerToken)).status).toBe(200);
  });

  it('abre um ciclo, colaborador responde com nota e justificativa, e a resposta é única', async () => {
    const managerToken = await registerOrganization('Org Ciclo Gestao', 'ciclo-gestao@teste.dev');
    const employeeToken = await hireEmployee(managerToken, 'avaliador@teste.dev');
    const employeeId = (await whoAmI(employeeToken)).id;
    const dashboard = await call('GET', '/api/management-reviews', managerToken);
    const topics = (dashboard.body.topics as unknown as Topic[]) ?? [];

    const opened = await call('POST', '/api/management-reviews/request', managerToken);
    expect(opened.status).toBeLessThan(300);

    const pending = await call('GET', '/api/management-reviews/pending', employeeToken);
    const cycles = pending.body as unknown as Array<{ cycleId: string }>;
    expect(cycles.length).toBeGreaterThanOrEqual(1);
    const cycleId = cycles[0].cycleId;

    const answers = topics.map((topic) => ({ topicId: topic.id, score: 8, justification: 'Justificativa com mais de dez letras.' }));
    const invalid = await call('POST', `/api/management-reviews/${cycleId}/respond`, employeeToken, {
      answers: answers.slice(0, 0),
    });
    expect(invalid.status).toBe(400);

    const responded = await call('POST', `/api/management-reviews/${cycleId}/respond`, employeeToken, { answers });
    expect(responded.status).toBe(200);

    const again = await call('POST', `/api/management-reviews/${cycleId}/respond`, employeeToken, { answers });
    expect(again.status).toBe(400);

    const efficiency = await call('GET', '/api/management-reviews/team-efficiency', managerToken);
    expect(efficiency.status).toBe(200);
    const manager = await call('GET', '/api/management-reviews', managerToken);
    expect(manager.status).toBe(200);
    expect(JSON.stringify(manager.body)).not.toContain(employeeId);

    expect((await call('GET', '/api/management-reviews/team-efficiency', employeeToken)).status).toBe(403);
  });
});

describe('notificações', () => {
  it('lista, marca como lidas, dispensa uma e limpa todas', async () => {
    const managerToken = await registerOrganization('Org Notificacoes', 'notificacoes@teste.dev');
    await hireEmployee(managerToken, 'avisado@teste.dev');

    const list = await call('GET', '/api/notifications', managerToken);
    expect(list.status).toBe(200);

    expect((await call('POST', '/api/notifications/read-all', managerToken)).status).toBe(200);

    const items = (list.body as unknown as Array<{ id: string }>) ?? [];
    if (items.length > 0) {
      expect((await call('DELETE', `/api/notifications/${items[0].id}`, managerToken)).status).toBe(200);
    }
    expect((await call('POST', '/api/notifications/clear-all', managerToken)).status).toBe(200);
    const after = await call('GET', '/api/notifications', managerToken);
    expect(after.body as unknown as unknown[]).toEqual([]);
  });
});
