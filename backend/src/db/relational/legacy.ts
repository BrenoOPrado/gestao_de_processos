/**
 * Migração única do esquema JSONB (versão 2) para o relacional (versão 3).
 *
 * Lê as linhas `payload` das tabelas antigas, devolve o working set para
 * conversão e remove as tabelas antigas. Não é usado depois da migração.
 */
import type { Pool, PoolClient } from 'pg';
import { decryptText } from '../../security/feedback-crypto';
import type { MockDatabase, MockUser } from '../../store/types';

export const LEGACY_TABLES = [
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

type Client = Pool | PoolClient;

export async function hasLegacySchema(client: Client): Promise<boolean> {
  const result = await client.query(
    `SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'processes' AND column_name = 'payload'`,
  );
  return (result.rowCount ?? 0) > 0;
}

function parsePayload<T>(payload: unknown): T {
  if (typeof payload === 'string') return JSON.parse(payload) as T;
  return payload as T;
}

function decryptFields<T>(items: T[], fields: string[]): T[] {
  return items.map((item) => {
    const next: Record<string, unknown> = { ...(item as Record<string, unknown>) };
    for (const field of fields) {
      const value = next[field];
      if (typeof value === 'string' && value.length > 0) {
        next[field] = decryptText(value) ?? value;
      }
    }
    return next as T;
  });
}

export async function loadLegacyDatabase(client: Client): Promise<MockDatabase> {
  const payload = async <T>(sql: string): Promise<T[]> => {
    const result = await client.query<{ payload: unknown }>(sql);
    return result.rows.map((row) => parsePayload<T>(row.payload));
  };

  return {
    organizations: await payload('SELECT payload FROM organizations'),
    invites: await payload('SELECT payload FROM invites'),
    users: await payload<MockUser>('SELECT payload FROM users'),
    processes: await payload('SELECT payload FROM processes'),
    steps: await payload('SELECT payload FROM steps'),
    assignments: await payload('SELECT payload FROM assignments'),
    individualRecords: await payload('SELECT payload FROM individual_records'),
    taskPerformances: await payload('SELECT payload FROM task_performances'),
    monthlyHistory: await payload('SELECT payload FROM monthly_history'),
    stepComments: decryptFields(
      await payload<MockDatabase['stepComments'][number]>('SELECT payload FROM step_comments'),
      ['content'],
    ),
    proxyCompletionConsents: await payload('SELECT payload FROM proxy_completion_consents'),
    notifications: await payload('SELECT payload FROM notifications'),
    inheritedProblems: decryptFields(
      await payload<MockDatabase['inheritedProblems'][number]>('SELECT payload FROM inherited_problems'),
      ['description', 'managerNote'],
    ),
    activityFeedbacks: await payload('SELECT payload FROM activity_feedbacks'),
    deletionConsents: await payload('SELECT payload FROM deletion_consents'),
    overloadConsents: decryptFields(
      await payload<MockDatabase['overloadConsents'][number]>('SELECT payload FROM overload_consents'),
      ['message'],
    ),
    managementReviewTopics: await payload(
      'SELECT payload FROM management_review_topics ORDER BY sort_order, id',
    ),
    managementReviewSettings: await payload('SELECT payload FROM management_review_settings'),
    managementReviewCycles: await payload('SELECT payload FROM management_review_cycles'),
    managementReviewResponses: await payload('SELECT payload FROM management_review_responses'),
  };
}

export async function dropLegacyTables(client: Client): Promise<void> {
  await client.query(`DROP TABLE IF EXISTS ${LEGACY_TABLES.join(', ')} CASCADE`);
}
