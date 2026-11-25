/**
 * Integração com PostgreSQL real. Roda só com TEST_DATABASE_URL apontando para
 * um banco de teste (o nome precisa conter "test"). O esquema é recriado a cada
 * execução, então nunca use o banco de desenvolvimento.
 */
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { call, closeApp, createProcess, hireEmployee, registerOrganization, whoAmI } from '../test/harness';

const TEST_URL = process.env.TEST_DATABASE_URL?.trim() ?? '';

async function resetSchema(url: string): Promise<void> {
  if (!/test/i.test(url)) throw new Error('TEST_DATABASE_URL precisa apontar para um banco de teste.');
  const client = new Client({ connectionString: url });
  await client.connect();
  await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
  await client.end();
}

async function rawQuery<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const client = new Client({ connectionString: TEST_URL });
  await client.connect();
  try {
    const result = await client.query(sql, params);
    return result.rows as T[];
  } finally {
    await client.end();
  }
}

/** Recarrega os módulos como um reinício do servidor (memória zerada, dados vindos do banco). */
async function restartFromDatabase() {
  vi.resetModules();
  const db = await import('./index');
  await db.initDatabase();
  return db;
}

describe.skipIf(!TEST_URL)('persistência PostgreSQL (integração)', () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_URL;
    await resetSchema(TEST_URL);
  });

  afterAll(async () => {
    await closeApp();
    const db = await import('./index');
    await db.closeDatabase();
  });

  it('grava as tabelas relacionais, recarrega após reinício e cifra os comentários', async () => {
    const db = await import('./index');
    await db.initDatabase();

    const managerToken = await registerOrganization('Org Integracao', 'integracao@teste.dev');
    const managerId = (await whoAmI(managerToken)).id;
    const employeeToken = await hireEmployee(managerToken, 'integrado@teste.dev');
    const employeeId = (await whoAmI(employeeToken)).id;
    const { id, steps } = await createProcess(managerToken, 'Processo persistido', [{}, {}]);
    await call('PUT', `/api/processes/${id}/distribution`, managerToken, {
      assignees: { [steps[0].id]: [managerId], [steps[1].id]: [employeeId] },
    });
    await call('POST', `/api/steps/${steps[0].id}/complete`, managerToken, { userId: managerId, actualHours: 2 });
    await call('POST', `/api/processes/${id}/steps/${steps[1].id}/comments`, managerToken, {
      content: 'Comentário que deve ficar cifrado no banco.',
    });

    // As gravações acontecem após cada resposta; aguarda a fila de persistência.
    await db.persistWorkingDatabase();

    const processes = await rawQuery<{ id: string }>('SELECT id FROM processes WHERE id = $1', [id]);
    expect(processes).toHaveLength(1);
    const completions = await rawQuery('SELECT parent_id FROM step_completions');
    expect(completions.length).toBeGreaterThanOrEqual(1);
    const assignees = await rawQuery('SELECT value FROM step_assignees');
    expect(assignees.length).toBeGreaterThanOrEqual(2);

    const stored = await rawQuery<{ content: string }>('SELECT content FROM step_comments');
    expect(stored[0].content.startsWith('enc')).toBe(true);
    expect(stored[0].content).not.toContain('Comentário que deve');

    await closeApp();
    const restarted = await restartFromDatabase();
    const reloaded = restarted.listProcesses().find((process) => process.id === id);
    expect(reloaded?.title).toBe('Processo persistido');
    const reloadedStep = restarted.database.steps.find((step) => step.id === steps[0].id);
    expect(reloadedStep?.status).toBe('completed');
    expect(restarted.database.stepComments[0]?.content).toBe('Comentário que deve ficar cifrado no banco.');
  });

  it('converte o esquema JSONB anterior, preservando os dados, e remove as tabelas antigas', async () => {
    await resetSchema(TEST_URL);
    const legacyTables = [
      'organizations', 'users', 'invites', 'processes', 'steps', 'assignments', 'individual_records',
      'task_performances', 'monthly_history', 'step_comments', 'proxy_completion_consents', 'notifications',
      'inherited_problems', 'activity_feedbacks', 'deletion_consents', 'overload_consents',
      'management_review_topics', 'management_review_settings', 'management_review_cycles', 'management_review_responses',
    ];
    const client = new Client({ connectionString: TEST_URL });
    await client.connect();
    for (const table of legacyTables) {
      await client.query(
        `CREATE TABLE ${table} (id TEXT PRIMARY KEY, organization_id TEXT, manager_id TEXT, status TEXT, cycle_id TEXT, respondent_id TEXT, sort_order INTEGER DEFAULT 0, payload JSONB NOT NULL)`,
      );
    }
    const now = '2026-01-01T00:00:00.000Z';
    const organization = { id: 'org-legado', name: 'Empresa Legada', createdAt: now, createdBy: 'user-legado' };
    const user = {
      id: 'user-legado', email: 'legado@teste.dev', name: 'Gestor Legado', role: 'manager', organizationId: 'org-legado',
      maxCapacityHours: 40, currentLoadHours: 0, createdAt: now, updatedAt: now, password: 'senha-legada-1234',
    };
    await client.query('INSERT INTO organizations (id, organization_id, payload) VALUES ($1, $1, $2)', ['org-legado', JSON.stringify(organization)]);
    await client.query('INSERT INTO users (id, organization_id, payload) VALUES ($1, $2, $3)', ['user-legado', 'org-legado', JSON.stringify(user)]);
    await client.end();

    const restarted = await restartFromDatabase();
    expect(restarted.database.organizations.map((item) => item.name)).toEqual(['Empresa Legada']);
    expect(restarted.database.users.map((item) => item.email)).toEqual(['legado@teste.dev']);

    // Senha legada em texto simples é convertida para o hash atual no primeiro login.
    const auth = await import('../services/auth.service');
    const entered = await auth.authenticate('legado@teste.dev', 'senha-legada-1234');
    expect(entered.token).toBeTruthy();
    expect(restarted.database.users[0].password.startsWith('scrypt')).toBe(true);

    const leftover = await rawQuery(
      `SELECT 1 FROM information_schema.columns WHERE table_name = 'processes' AND column_name = 'payload'`,
    );
    expect(leftover).toHaveLength(0);
    const version = await rawQuery<{ value: string }>(`SELECT value FROM meta WHERE key = 'schema_version'`);
    expect(version[0].value).toBe('3');
  });

  it('recusa um banco de esquema mais novo que a API', async () => {
    await resetSchema(TEST_URL);
    const client = new Client({ connectionString: TEST_URL });
    await client.connect();
    await client.query(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
    await client.query(`INSERT INTO meta (key, value) VALUES ('schema_version', '99')`);
    await client.end();
    vi.resetModules();
    const db = await import('./index');
    await expect(db.initDatabase()).rejects.toThrow(/versão 99/);
  });
});
