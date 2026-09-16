import fs from 'fs';
import os from 'os';
import path from 'path';
import { createHash } from 'crypto';
import BetterSqlite3 from 'better-sqlite3';
import { encryptText, decryptText } from '../security/feedback-crypto';
import { applyPersistedDatabase, MOCK_DATABASE, sanitizeMockNotifications } from '@mock';
import type { MockDatabase, MockUser } from '@mock/types';
import { config } from '../config';
import { SCHEMA_SQL, SCHEMA_VERSION } from './schema';

let sqlite: ReturnType<typeof openSqlite> | null = null;
let databaseFilePath = '';
let lastSnapshotHash = '';
let seededOnOpen = false;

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
  'conflict_notifications',
  'feedbacks',
  'comments',
  'monthly_history',
  'manager_evaluations',
  'task_performances',
  'individual_records',
  'assignments',
  'steps',
  'processes',
  'invites',
  'users',
  'organizations',
] as const;

export function resolveDatabasePath(): string {
  const override = process.env.DATABASE_PATH?.trim() || config.databasePath;
  if (override) return path.resolve(override);
  if (process.platform === 'win32') {
    const base = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(base, 'Ascendra', 'ascendra.sqlite');
  }
  const xdg = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  return path.join(xdg, 'ascendra', 'ascendra.sqlite');
}

export function getDatabaseInfo(): { engine: 'sqlite'; path: string; seeded: boolean } {
  return { engine: 'sqlite', path: databaseFilePath, seeded: seededOnOpen };
}

function openSqlite(filePath: string) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const db = new BetterSqlite3(filePath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.pragma('secure_delete = ON');
  db.pragma('trusted_schema = OFF');
  db.exec(SCHEMA_SQL);
  return db;
}

type SqliteDatabase = ReturnType<typeof openSqlite>;

function countOrganizations(db: SqliteDatabase): number {
  const row = db.prepare('SELECT COUNT(*) AS total FROM organizations').get() as { total: number };
  return Number(row.total);
}

function readMeta(db: SqliteDatabase, key: string): string | undefined {
  const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value;
}

function writeMeta(db: SqliteDatabase, key: string, value: string): void {
  db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    key,
    value,
  );
}

function parsePayload<T>(payload: string): T {
  return JSON.parse(payload) as T;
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

/** Campos extras cifrados só em disco — a memória de trabalho permanece igual à de hoje. */
function forStorage(snapshot: MockDatabase): MockDatabase {
  return {
    ...snapshot,
    comments: snapshot.comments.map((item) => encryptClone(item, ['content'])),
    feedbacks: snapshot.feedbacks.map((item) => encryptClone(item, ['content'])),
    inheritedProblems: snapshot.inheritedProblems.map((item) =>
      encryptClone(item, ['description', 'managerNote']),
    ),
    overloadConsents: snapshot.overloadConsents.map((item) => encryptClone(item, ['message'])),
  };
}

function fromStorage(snapshot: MockDatabase): MockDatabase {
  return {
    ...snapshot,
    comments: snapshot.comments.map((item) => decryptClone(item, ['content'])),
    feedbacks: snapshot.feedbacks.map((item) => decryptClone(item, ['content'])),
    inheritedProblems: snapshot.inheritedProblems.map((item) =>
      decryptClone(item, ['description', 'managerNote']),
    ),
    overloadConsents: snapshot.overloadConsents.map((item) => decryptClone(item, ['message'])),
  };
}

function snapshotHash(snapshot: MockDatabase): string {
  return createHash('sha256').update(stringifyPayload(snapshot)).digest('hex');
}

function insertAll(db: SqliteDatabase, snapshot: MockDatabase): void {
  const stored = forStorage(snapshot);
  const users = userOrg(stored);
  const processes = processOrg(stored);

  const run = (sql: string, params: unknown[]) => db.prepare(sql).run(...params);

  for (const organization of stored.organizations) {
    run('INSERT INTO organizations (id, name, payload) VALUES (?, ?, ?)', [
      organization.id,
      organization.name,
      stringifyPayload(organization),
    ]);
  }

  for (const user of stored.users) {
    run('INSERT INTO users (id, organization_id, email, role, payload) VALUES (?, ?, ?, ?, ?)', [
      user.id,
      user.organizationId,
      user.email,
      user.role,
      stringifyPayload(user),
    ]);
  }

  for (const invite of stored.invites) {
    run('INSERT INTO invites (id, organization_id, email, token_hash, payload) VALUES (?, ?, ?, ?, ?)', [
      invite.id,
      invite.organizationId,
      invite.email,
      invite.tokenHash,
      stringifyPayload(invite),
    ]);
  }

  for (const process of stored.processes) {
    run('INSERT INTO processes (id, organization_id, manager_id, status, payload) VALUES (?, ?, ?, ?, ?)', [
      process.id,
      process.organizationId,
      process.managerId,
      process.status,
      stringifyPayload(process),
    ]);
  }

  for (const step of stored.steps) {
    run('INSERT INTO steps (id, process_id, organization_id, payload) VALUES (?, ?, ?, ?)', [
      step.id,
      step.processId,
      orgOfProcess(processes, step.processId),
      stringifyPayload(step),
    ]);
  }

  for (const assignment of stored.assignments) {
    run(
      'INSERT INTO assignments (id, process_id, step_id, organization_id, assignee_id, payload) VALUES (?, ?, ?, ?, ?, ?)',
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
    run(
      'INSERT INTO individual_records (id, organization_id, user_id, process_id, payload) VALUES (?, ?, ?, ?, ?)',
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
    run('INSERT INTO task_performances (id, organization_id, user_id, payload) VALUES (?, ?, ?, ?)', [
      performance.id,
      orgOfUser(users, performance.userId),
      performance.userId,
      stringifyPayload(performance),
    ]);
  }

  for (const evaluation of stored.managerEvaluations) {
    run('INSERT INTO manager_evaluations (id, organization_id, payload) VALUES (?, ?, ?)', [
      evaluation.id,
      orgOfUser(users, evaluation.managerId) || orgOfUser(users, evaluation.employeeId),
      stringifyPayload(evaluation),
    ]);
  }

  for (const entry of stored.monthlyHistory) {
    run(
      'INSERT INTO monthly_history (id, organization_id, user_id, month, payload) VALUES (?, ?, ?, ?, ?)',
      [entry.id, orgOfUser(users, entry.userId), entry.userId, entry.month, stringifyPayload(entry)],
    );
  }

  for (const comment of stored.comments) {
    run('INSERT INTO comments (id, organization_id, process_id, payload) VALUES (?, ?, ?, ?)', [
      comment.id,
      orgOfProcess(processes, comment.processId) || orgOfUser(users, comment.authorId),
      comment.processId,
      stringifyPayload(comment),
    ]);
  }

  for (const feedback of stored.feedbacks) {
    run('INSERT INTO feedbacks (id, organization_id, user_id, payload) VALUES (?, ?, ?, ?)', [
      feedback.id,
      orgOfUser(users, feedback.userId),
      feedback.userId,
      stringifyPayload(feedback),
    ]);
  }

  for (const conflict of stored.conflictNotifications) {
    run('INSERT INTO conflict_notifications (id, organization_id, payload) VALUES (?, ?, ?)', [
      conflict.id,
      orgOfUser(users, conflict.involvedUserIds[0]),
      stringifyPayload(conflict),
    ]);
  }

  for (const notification of stored.notifications) {
    run('INSERT INTO notifications (id, organization_id, recipient_id, payload) VALUES (?, ?, ?, ?)', [
      notification.id,
      orgOfUser(users, notification.recipientId),
      notification.recipientId,
      stringifyPayload(notification),
    ]);
  }

  for (const claim of stored.inheritedProblems) {
    run('INSERT INTO inherited_problems (id, organization_id, process_id, payload) VALUES (?, ?, ?, ?)', [
      claim.id,
      orgOfProcess(processes, claim.processId) || orgOfUser(users, claim.reporterId),
      claim.processId,
      stringifyPayload(claim),
    ]);
  }

  for (const feedback of stored.activityFeedbacks) {
    run('INSERT INTO activity_feedbacks (id, organization_id, process_id, payload) VALUES (?, ?, ?, ?)', [
      feedback.id,
      orgOfProcess(processes, feedback.processId) || orgOfUser(users, feedback.managerId),
      feedback.processId,
      stringifyPayload(feedback),
    ]);
  }

  for (const consent of stored.deletionConsents) {
    run(
      'INSERT INTO deletion_consents (id, organization_id, process_id, user_id, payload) VALUES (?, ?, ?, ?, ?)',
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
    run(
      'INSERT INTO overload_consents (id, organization_id, process_id, user_id, payload) VALUES (?, ?, ?, ?, ?)',
      [
        consent.id,
        consent.organizationId,
        consent.processId,
        consent.userId,
        stringifyPayload(consent),
      ],
    );
  }

  for (const topic of stored.managementReviewTopics) {
    run(
      'INSERT INTO management_review_topics (id, organization_id, manager_id, sort_order, payload) VALUES (?, ?, ?, ?, ?)',
      [topic.id, topic.organizationId, topic.managerId, topic.sortOrder, stringifyPayload(topic)],
    );
  }

  for (const settings of stored.managementReviewSettings) {
    run('INSERT INTO management_review_settings (manager_id, organization_id, payload) VALUES (?, ?, ?)', [
      settings.managerId,
      settings.organizationId,
      stringifyPayload(settings),
    ]);
  }

  for (const cycle of stored.managementReviewCycles) {
    run(
      'INSERT INTO management_review_cycles (id, organization_id, manager_id, status, payload) VALUES (?, ?, ?, ?, ?)',
      [cycle.id, cycle.organizationId, cycle.managerId, cycle.status, stringifyPayload(cycle)],
    );
  }

  for (const response of stored.managementReviewResponses) {
    run(
      'INSERT INTO management_review_responses (id, organization_id, cycle_id, respondent_id, payload) VALUES (?, ?, ?, ?, ?)',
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

function loadAll(db: SqliteDatabase): MockDatabase {
  const payload = <T>(sql: string): T[] =>
    (db.prepare(sql).all() as Array<{ payload: string }>).map((row) => parsePayload<T>(row.payload));

  return fromStorage({
    organizations: payload('SELECT payload FROM organizations'),
    invites: payload('SELECT payload FROM invites'),
    users: payload<MockUser>('SELECT payload FROM users'),
    processes: payload('SELECT payload FROM processes'),
    steps: payload('SELECT payload FROM steps'),
    assignments: payload('SELECT payload FROM assignments'),
    individualRecords: payload('SELECT payload FROM individual_records'),
    taskPerformances: payload('SELECT payload FROM task_performances'),
    managerEvaluations: payload('SELECT payload FROM manager_evaluations'),
    monthlyHistory: payload('SELECT payload FROM monthly_history'),
    comments: payload('SELECT payload FROM comments'),
    feedbacks: payload('SELECT payload FROM feedbacks'),
    conflictNotifications: payload('SELECT payload FROM conflict_notifications'),
    notifications: payload('SELECT payload FROM notifications'),
    inheritedProblems: payload('SELECT payload FROM inherited_problems'),
    activityFeedbacks: payload('SELECT payload FROM activity_feedbacks'),
    deletionConsents: payload('SELECT payload FROM deletion_consents'),
    overloadConsents: payload('SELECT payload FROM overload_consents'),
    managementReviewTopics: payload('SELECT payload FROM management_review_topics ORDER BY sort_order, id'),
    managementReviewSettings: payload('SELECT payload FROM management_review_settings'),
    managementReviewCycles: payload('SELECT payload FROM management_review_cycles'),
    managementReviewResponses: payload('SELECT payload FROM management_review_responses'),
  });
}

function replaceSnapshot(db: SqliteDatabase, snapshot: MockDatabase): void {
  const save = db.transaction(() => {
    db.pragma('foreign_keys = OFF');
    for (const table of WIPE_TABLES) {
      db.exec(`DELETE FROM ${table}`);
    }
    insertAll(db, snapshot);
    writeMeta(db, 'schema_version', String(SCHEMA_VERSION));
    writeMeta(db, 'updated_at', new Date().toISOString());
    db.pragma('foreign_keys = ON');
  });
  save();
}

export function persistWorkingDatabase(): void {
  if (!sqlite) return;
  sanitizeMockNotifications();
  const hash = snapshotHash(MOCK_DATABASE);
  if (hash === lastSnapshotHash) return;
  replaceSnapshot(sqlite, MOCK_DATABASE);
  lastSnapshotHash = hash;
}

export function initDatabase(): { path: string; seeded: boolean } {
  databaseFilePath = resolveDatabasePath();
  if ((process.env.DATABASE_RESET === '1' || config.databaseReset) && fs.existsSync(databaseFilePath)) {
    fs.rmSync(databaseFilePath, { force: true });
    for (const suffix of ['-wal', '-shm']) {
      const extra = `${databaseFilePath}${suffix}`;
      if (fs.existsSync(extra)) fs.rmSync(extra, { force: true });
    }
  }

  sqlite = openSqlite(databaseFilePath);
  const version = Number(readMeta(sqlite, 'schema_version') ?? 0);
  if (version > SCHEMA_VERSION) {
    throw new Error(
      `Banco de dados na versão ${version}, mas a API espera ${SCHEMA_VERSION}. Atualize o back-end.`,
    );
  }

  if (countOrganizations(sqlite) === 0) {
    seededOnOpen = true;
    lastSnapshotHash = '';
    return { path: databaseFilePath, seeded: true };
  }

  applyPersistedDatabase(loadAll(sqlite));
  lastSnapshotHash = snapshotHash(MOCK_DATABASE);
  seededOnOpen = false;
  return { path: databaseFilePath, seeded: false };
}

export function closeDatabase(): void {
  persistWorkingDatabase();
  sqlite?.close();
  sqlite = null;
}
