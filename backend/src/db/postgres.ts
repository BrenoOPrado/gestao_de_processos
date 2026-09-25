import { createHash } from 'crypto';
import { Pool, type PoolClient } from 'pg';
import { encryptText, decryptText } from '../security/feedback-crypto';
import { applyPersistedDatabase, MOCK_DATABASE, sanitizeMockNotifications } from '@mock';
import type { MockDatabase, MockUser } from '@mock/types';
import { config } from '../config';
import { SCHEMA_SQL, SCHEMA_VERSION } from './schema';

const DEFAULT_DATABASE_URL = 'postgresql://ascendra:ascendra@127.0.0.1:5432/ascendra';
const CONNECT_ATTEMPTS = 60;
const CONNECT_WAIT_MS = 1000;

let pool: Pool | null = null;
let lastSnapshotHash = '';
let seededOnOpen = false;
let persistChain: Promise<void> = Promise.resolve();

const WIPE_TABLES = [
  'management_review_responses',
  'management_review_cycles',
  'management_review_settings',
  'management_review_topics',
  'overload_consents',
  'deletion_consents',
  'activity_feedbacks',
  'inherited_problems',
  'notifications',
  'proxy_completion_consents',
  'step_comments',
  'monthly_history',
  'task_performances',
  'individual_records',
  'assignments',
  'steps',
  'processes',
  'invites',
  'users',
  'organizations',
] as const;

const DISCARDED_TABLES = [
  'manager_evaluations',
  'comments',
  'feedbacks',
  'conflict_notifications',
] as const;

export function resolveDatabaseUrl(): string {
  return (process.env.DATABASE_URL?.trim() || config.databaseUrl || DEFAULT_DATABASE_URL).trim();
}

export function redactDatabaseUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.password) parsed.password = '***';
    return parsed.toString();
  } catch {
    return 'postgresql://***';
  }
}

export function getDatabaseInfo(): { engine: 'postgres'; target: string; seeded: boolean } {
  return { engine: 'postgres', target: redactDatabaseUrl(resolveDatabaseUrl()), seeded: seededOnOpen };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForDatabase(active: Pool): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt < CONNECT_ATTEMPTS; attempt += 1) {
    try {
      await active.query('SELECT 1');
      return;
    } catch (error) {
      lastError = error;
      await sleep(CONNECT_WAIT_MS);
    }
  }
  const detail = lastError instanceof Error ? lastError.message : String(lastError ?? '');
  throw new Error(
    `Não foi possível conectar ao PostgreSQL (${redactDatabaseUrl(resolveDatabaseUrl())}). Suba o banco com docker compose up -d postgres e confira DATABASE_URL. ${detail}`,
  );
}

function parsePayload<T>(payload: unknown): T {
  if (typeof payload === 'string') return JSON.parse(payload) as T;
  return payload as T;
}

function stringifyPayload(value: unknown): string {
  return JSON.stringify(value);
}

function userOrg(db: MockDatabase): Map<string, string> {
  return new Map(db.users.map((user) => [user.id, user.organizationId]));
}

function processOrg(db: MockDatabase): Map<string, string> {
  return new Map(db.processes.map((process) => [process.id, process.organizationId]));
}

function orgOfUser(users: Map<string, string>, userId?: string): string {
  return (userId && users.get(userId)) || '';
}

function orgOfProcess(processes: Map<string, string>, processId?: string): string {
  return (processId && processes.get(processId)) || '';
}

function encryptClone<T>(item: T, fields: string[]): T {
  const next: Record<string, unknown> = { ...(item as Record<string, unknown>) };
  for (const field of fields) {
    const value = next[field];
    if (typeof value === 'string' && value.length > 0) {
      next[field] = encryptText(value) ?? value;
    }
  }
  return next as T;
}

function decryptClone<T>(item: T, fields: string[]): T {
  const next: Record<string, unknown> = { ...(item as Record<string, unknown>) };
  for (const field of fields) {
    const value = next[field];
    if (typeof value === 'string' && value.length > 0) {
      next[field] = decryptText(value) ?? value;
    }
  }
  return next as T;
}

function forStorage(snapshot: MockDatabase): MockDatabase {
  return {
    ...snapshot,
    stepComments: snapshot.stepComments.map((item) => encryptClone(item, ['content'])),
    inheritedProblems: snapshot.inheritedProblems.map((item) =>
      encryptClone(item, ['description', 'managerNote']),
    ),
    overloadConsents: snapshot.overloadConsents.map((item) => encryptClone(item, ['message'])),
  };
}

function fromStorage(snapshot: MockDatabase): MockDatabase {
  return {
    ...snapshot,
    stepComments: snapshot.stepComments.map((item) => decryptClone(item, ['content'])),
    inheritedProblems: snapshot.inheritedProblems.map((item) =>
      decryptClone(item, ['description', 'managerNote']),
    ),
    overloadConsents: snapshot.overloadConsents.map((item) => decryptClone(item, ['message'])),
  };
}

function snapshotHash(snapshot: MockDatabase): string {
  return createHash('sha256').update(stringifyPayload(snapshot)).digest('hex');
}

async function readMeta(client: Pool | PoolClient, key: string): Promise<string | undefined> {
  const result = await client.query<{ value: string }>('SELECT value FROM meta WHERE key = $1', [key]);
  return result.rows[0]?.value;
}

async function writeMeta(client: PoolClient, key: string, value: string): Promise<void> {
  await client.query(
    'INSERT INTO meta (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
    [key, value],
  );
}

async function countOrganizations(client: Pool | PoolClient): Promise<number> {
  const result = await client.query<{ total: string }>('SELECT COUNT(*)::int AS total FROM organizations');
  return Number(result.rows[0]?.total ?? 0);
}

async function tableExists(client: Pool | PoolClient, table: string): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    'SELECT to_regclass($1) IS NOT NULL AS exists',
    [`public.${table}`],
  );
  return Boolean(result.rows[0]?.exists);
}

async function insertAll(client: PoolClient, snapshot: MockDatabase): Promise<void> {
  const stored = forStorage(snapshot);
  const users = userOrg(stored);
  const processes = processOrg(stored);

  const run = (sql: string, params: unknown[]) => client.query(sql, params);

  for (const organization of stored.organizations) {
    await run('INSERT INTO organizations (id, name, payload) VALUES ($1, $2, $3::jsonb)', [
      organization.id,
      organization.name,
      stringifyPayload(organization),
    ]);
  }

  for (const user of stored.users) {
    await run('INSERT INTO users (id, organization_id, email, role, payload) VALUES ($1, $2, $3, $4, $5::jsonb)', [
      user.id,
      user.organizationId,
      user.email,
      user.role,
      stringifyPayload(user),
    ]);
  }

  for (const invite of stored.invites) {
    await run(
      'INSERT INTO invites (id, organization_id, email, token_hash, payload) VALUES ($1, $2, $3, $4, $5::jsonb)',
      [invite.id, invite.organizationId, invite.email, invite.tokenHash, stringifyPayload(invite)],
    );
  }

  for (const process of stored.processes) {
    await run(
      'INSERT INTO processes (id, organization_id, manager_id, status, payload) VALUES ($1, $2, $3, $4, $5::jsonb)',
      [process.id, process.organizationId, process.managerId, process.status, stringifyPayload(process)],
    );
  }

  for (const step of stored.steps) {
    await run('INSERT INTO steps (id, process_id, organization_id, payload) VALUES ($1, $2, $3, $4::jsonb)', [
      step.id,
      step.processId,
      orgOfProcess(processes, step.processId),
      stringifyPayload(step),
    ]);
  }

  for (const assignment of stored.assignments) {
    await run(
      'INSERT INTO assignments (id, process_id, step_id, organization_id, assignee_id, payload) VALUES ($1, $2, $3, $4, $5, $6::jsonb)',
      [
        assignment.id,
        assignment.processId,
        assignment.stepId,
        orgOfProcess(processes, assignment.processId) || orgOfUser(users, assignment.assigneeId),
        assignment.assigneeId,
        stringifyPayload(assignment),
      ],
    );
  }

  for (const record of stored.individualRecords) {
    await run(
      'INSERT INTO individual_records (id, organization_id, user_id, process_id, payload) VALUES ($1, $2, $3, $4, $5::jsonb)',
      [
        record.id,
        orgOfUser(users, record.userId) || orgOfProcess(processes, record.processId),
        record.userId,
        record.processId,
        stringifyPayload(record),
      ],
    );
  }

  for (const performance of stored.taskPerformances) {
    await run('INSERT INTO task_performances (id, organization_id, user_id, payload) VALUES ($1, $2, $3, $4::jsonb)', [
      performance.id,
      orgOfUser(users, performance.userId),
      performance.userId,
      stringifyPayload(performance),
    ]);
  }

  for (const entry of stored.monthlyHistory) {
    await run(
      'INSERT INTO monthly_history (id, organization_id, user_id, month, payload) VALUES ($1, $2, $3, $4, $5::jsonb)',
      [entry.id, orgOfUser(users, entry.userId), entry.userId, entry.month, stringifyPayload(entry)],
    );
  }

  for (const comment of stored.stepComments) {
    await run(
      'INSERT INTO step_comments (id, organization_id, process_id, step_id, payload) VALUES ($1, $2, $3, $4, $5::jsonb)',
      [
        comment.id,
        orgOfProcess(processes, comment.processId) || orgOfUser(users, comment.authorId),
        comment.processId,
        comment.stepId,
        stringifyPayload(comment),
      ],
    );
  }

  for (const consent of stored.proxyCompletionConsents) {
    await run(
      'INSERT INTO proxy_completion_consents (id, organization_id, process_id, user_id, payload) VALUES ($1, $2, $3, $4, $5::jsonb)',
      [
        consent.id,
        orgOfProcess(processes, consent.processId) || orgOfUser(users, consent.userId),
        consent.processId,
        consent.userId,
        stringifyPayload(consent),
      ],
    );
  }

  for (const notification of stored.notifications) {
    await run(
      'INSERT INTO notifications (id, organization_id, recipient_id, payload) VALUES ($1, $2, $3, $4::jsonb)',
      [notification.id, orgOfUser(users, notification.recipientId), notification.recipientId, stringifyPayload(notification)],
    );
  }

  for (const claim of stored.inheritedProblems) {
    await run(
      'INSERT INTO inherited_problems (id, organization_id, process_id, payload) VALUES ($1, $2, $3, $4::jsonb)',
      [
        claim.id,
        orgOfProcess(processes, claim.processId) || orgOfUser(users, claim.reporterId),
        claim.processId,
        stringifyPayload(claim),
      ],
    );
  }

  for (const feedback of stored.activityFeedbacks) {
    await run(
      'INSERT INTO activity_feedbacks (id, organization_id, process_id, payload) VALUES ($1, $2, $3, $4::jsonb)',
      [
        feedback.id,
        orgOfProcess(processes, feedback.processId) || orgOfUser(users, feedback.managerId),
        feedback.processId,
        stringifyPayload(feedback),
      ],
    );
  }

  for (const consent of stored.deletionConsents) {
    await run(
      'INSERT INTO deletion_consents (id, organization_id, process_id, user_id, payload) VALUES ($1, $2, $3, $4, $5::jsonb)',
      [
        consent.id,
        orgOfProcess(processes, consent.processId) || orgOfUser(users, consent.userId),
        consent.processId,
        consent.userId,
        stringifyPayload(consent),
      ],
    );
  }

  for (const consent of stored.overloadConsents) {
    await run(
      'INSERT INTO overload_consents (id, organization_id, process_id, user_id, payload) VALUES ($1, $2, $3, $4, $5::jsonb)',
      [consent.id, consent.organizationId, consent.processId, consent.userId, stringifyPayload(consent)],
    );
  }

  for (const topic of stored.managementReviewTopics) {
    await run(
      'INSERT INTO management_review_topics (id, organization_id, manager_id, sort_order, payload) VALUES ($1, $2, $3, $4, $5::jsonb)',
      [topic.id, topic.organizationId, topic.managerId, topic.sortOrder, stringifyPayload(topic)],
    );
  }

  for (const settings of stored.managementReviewSettings) {
    await run('INSERT INTO management_review_settings (manager_id, organization_id, payload) VALUES ($1, $2, $3::jsonb)', [
      settings.managerId,
      settings.organizationId,
      stringifyPayload(settings),
    ]);
  }

  for (const cycle of stored.managementReviewCycles) {
    await run(
      'INSERT INTO management_review_cycles (id, organization_id, manager_id, status, payload) VALUES ($1, $2, $3, $4, $5::jsonb)',
      [cycle.id, cycle.organizationId, cycle.managerId, cycle.status, stringifyPayload(cycle)],
    );
  }

  for (const response of stored.managementReviewResponses) {
    await run(
      'INSERT INTO management_review_responses (id, organization_id, cycle_id, respondent_id, payload) VALUES ($1, $2, $3, $4, $5::jsonb)',
      [
        response.id,
        response.organizationId,
        response.cycleId,
        response.respondentId,
        stringifyPayload(response),
      ],
    );
  }
}

async function loadAll(client: Pool | PoolClient): Promise<MockDatabase> {
  const payload = async <T>(sql: string): Promise<T[]> => {
    const result = await client.query<{ payload: unknown }>(sql);
    return result.rows.map((row) => parsePayload<T>(row.payload));
  };

  const payloadIfExists = async <T>(table: string, sql: string): Promise<T[]> => {
    if (!(await tableExists(client, table))) return [];
    return payload<T>(sql);
  };

  return fromStorage({
    organizations: await payload('SELECT payload FROM organizations'),
    invites: await payload('SELECT payload FROM invites'),
    users: await payload<MockUser>('SELECT payload FROM users'),
    processes: await payload('SELECT payload FROM processes'),
    steps: await payload('SELECT payload FROM steps'),
    assignments: await payload('SELECT payload FROM assignments'),
    individualRecords: await payload('SELECT payload FROM individual_records'),
    taskPerformances: await payload('SELECT payload FROM task_performances'),
    monthlyHistory: await payload('SELECT payload FROM monthly_history'),
    stepComments: await payloadIfExists('step_comments', 'SELECT payload FROM step_comments'),
    proxyCompletionConsents: await payloadIfExists(
      'proxy_completion_consents',
      'SELECT payload FROM proxy_completion_consents',
    ),
    notifications: await payload('SELECT payload FROM notifications'),
    inheritedProblems: await payload('SELECT payload FROM inherited_problems'),
    activityFeedbacks: await payload('SELECT payload FROM activity_feedbacks'),
    deletionConsents: await payload('SELECT payload FROM deletion_consents'),
    overloadConsents: await payload('SELECT payload FROM overload_consents'),
    managementReviewTopics: await payload(
      'SELECT payload FROM management_review_topics ORDER BY sort_order, id',
    ),
    managementReviewSettings: await payload('SELECT payload FROM management_review_settings'),
    managementReviewCycles: await payload('SELECT payload FROM management_review_cycles'),
    managementReviewResponses: await payload('SELECT payload FROM management_review_responses'),
  });
}

async function wipeBusinessTables(client: PoolClient): Promise<void> {
  await client.query(`TRUNCATE TABLE ${WIPE_TABLES.join(', ')} CASCADE`);
}

async function replaceSnapshot(snapshot: MockDatabase): Promise<void> {
  if (!pool) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await wipeBusinessTables(client);
    await insertAll(client, snapshot);
    await writeMeta(client, 'schema_version', String(SCHEMA_VERSION));
    await writeMeta(client, 'updated_at', new Date().toISOString());
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function dropDiscardedTables(active: Pool): Promise<void> {
  for (const table of DISCARDED_TABLES) {
    await active.query(`DROP TABLE IF EXISTS ${table}`);
  }
}

async function persistNow(): Promise<void> {
  if (!pool) return;
  sanitizeMockNotifications();
  const hash = snapshotHash(MOCK_DATABASE);
  if (hash === lastSnapshotHash) return;
  await replaceSnapshot(MOCK_DATABASE);
  lastSnapshotHash = hash;
}

export function persistWorkingDatabase(): Promise<void> {
  persistChain = persistChain.then(persistNow, persistNow);
  return persistChain;
}

export async function initDatabase(): Promise<{ engine: 'postgres'; target: string; seeded: boolean }> {
  const databaseUrl = resolveDatabaseUrl();
  pool = new Pool({ connectionString: databaseUrl, max: 8 });
  await waitForDatabase(pool);
  await pool.query(SCHEMA_SQL);
  await dropDiscardedTables(pool);

  if (process.env.DATABASE_RESET === '1' || config.databaseReset) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await wipeBusinessTables(client);
      await writeMeta(client, 'schema_version', String(SCHEMA_VERSION));
      await writeMeta(client, 'updated_at', new Date().toISOString());
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  const version = Number((await readMeta(pool, 'schema_version')) ?? 0);
  if (version > SCHEMA_VERSION) {
    throw new Error(
      `Banco de dados na versão ${version}, mas a API espera ${SCHEMA_VERSION}. Atualize o back-end.`,
    );
  }

  if ((await countOrganizations(pool)) === 0) {
    lastSnapshotHash = '';
    await persistWorkingDatabase();
    seededOnOpen = false;
    return { engine: 'postgres', target: redactDatabaseUrl(databaseUrl), seeded: false };
  }

  applyPersistedDatabase(await loadAll(pool));
  lastSnapshotHash = snapshotHash(MOCK_DATABASE);
  seededOnOpen = false;
  return { engine: 'postgres', target: redactDatabaseUrl(databaseUrl), seeded: false };
}

export async function closeDatabase(): Promise<void> {
  await persistWorkingDatabase();
  await pool?.end();
  pool = null;
}
