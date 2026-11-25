import { Pool, type PoolClient } from 'pg';
import { encryptText, decryptText } from '../security/feedback-crypto';
import { applyPersistedDatabase, MOCK_DATABASE, sanitizeMockNotifications } from '../store';
import type { MockDatabase } from '../store/types';
import { config } from '../config';
import { META_SQL, SCHEMA_SQL, SCHEMA_VERSION } from './schema';
import {
  encryptRow,
  flattenTables,
  fromRows,
  toRows,
  type Row,
  type RowSet,
  type SqlTable,
  type StorageCodec,
} from './relational/mapper';
import { dropLegacyTables, hasLegacySchema, loadLegacyDatabase } from './relational/legacy';

const DEFAULT_DATABASE_URL = 'postgresql://ascendra:ascendra@127.0.0.1:5432/ascendra';
const CONNECT_ATTEMPTS = 60;
const CONNECT_WAIT_MS = 1000;

const ENCRYPTING_CODEC: StorageCodec = {
  encrypt: (value) => encryptText(value) ?? value,
  decrypt: (value) => decryptText(value) ?? value,
};

const TABLES: SqlTable[] = flattenTables();

/** Estado da última gravação: tabela → id → linha serializada (valores em claro). */
type RowState = Map<string, Map<string, string>>;

let pool: Pool | null = null;
let rowState: RowState = new Map();
let persistChain: Promise<void> = Promise.resolve();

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

export function getDatabaseInfo(): { engine: 'postgres'; target: string } {
  return { engine: 'postgres', target: redactDatabaseUrl(resolveDatabaseUrl()) };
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

async function writeMeta(client: Pool | PoolClient, key: string, value: string): Promise<void> {
  await client.query(
    'INSERT INTO meta (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
    [key, value],
  );
}

async function readMeta(client: Pool | PoolClient, key: string): Promise<string | undefined> {
  const result = await client.query<{ value: string }>('SELECT value FROM meta WHERE key = $1', [key]);
  return result.rows[0]?.value;
}

async function countOrganizations(client: Pool | PoolClient): Promise<number> {
  const result = await client.query<{ total: number }>('SELECT COUNT(*)::int AS total FROM organizations');
  return Number(result.rows[0]?.total ?? 0);
}

// ─── Estado e diferenças ──────────────────────────────────────────────────────

function computeState(rows: RowSet): RowState {
  const state: RowState = new Map();
  for (const table of TABLES) {
    const byId = new Map<string, string>();
    for (const row of rows[table.name] ?? []) byId.set(String(row.id), JSON.stringify(row));
    state.set(table.name, byId);
  }
  return state;
}

interface ChangePlan {
  /** Linhas novas ou alteradas, na ordem das tabelas (pais antes de filhos). */
  upserts: { table: SqlTable; rows: Row[] }[];
  /** Ids removidos por tabela, na ordem das tabelas. */
  deletes: { table: SqlTable; ids: string[] }[];
  isEmpty: boolean;
  nextState: RowState;
}

function planChanges(previous: RowState, next: RowSet): ChangePlan {
  const nextState = computeState(next);
  const upserts: ChangePlan['upserts'] = [];
  const deletes: ChangePlan['deletes'] = [];

  for (const table of TABLES) {
    const before = previous.get(table.name) ?? new Map<string, string>();
    const after = nextState.get(table.name) ?? new Map<string, string>();
    const changed: Row[] = [];
    for (const row of next[table.name] ?? []) {
      const id = String(row.id);
      if (before.get(id) !== after.get(id)) changed.push(row);
    }
    const removed = [...before.keys()].filter((id) => !after.has(id));
    if (changed.length > 0) upserts.push({ table, rows: changed });
    if (removed.length > 0) deletes.push({ table, ids: removed });
  }

  return {
    upserts,
    deletes,
    isEmpty: upserts.length === 0 && deletes.length === 0,
    nextState,
  };
}

// ─── Gravação ─────────────────────────────────────────────────────────────────

async function upsertRow(client: PoolClient, table: SqlTable, row: Row): Promise<void> {
  const columns = table.columns.map((column) => column.name);
  const placeholders = columns.map((_, index) => `$${index + 1}`).join(', ');
  const updates = columns
    .filter((column) => column !== 'id')
    .map((column) => `${column} = EXCLUDED.${column}`)
    .join(', ');
  await client.query(
    `INSERT INTO ${table.name} (${columns.join(', ')}) VALUES (${placeholders}) ON CONFLICT (id) DO UPDATE SET ${updates}`,
    columns.map((column) => row[column] ?? null),
  );
}

async function applyPlan(plan: ChangePlan): Promise<void> {
  if (!pool) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Remoção de filhos antes dos pais.
    for (const { table, ids } of [...plan.deletes].reverse()) {
      await client.query(`DELETE FROM ${table.name} WHERE id = ANY($1::text[])`, [ids]);
    }
    for (const { table, rows } of plan.upserts) {
      for (const row of rows) {
        await upsertRow(client, table, encryptRow(table, row, ENCRYPTING_CODEC));
      }
    }
    await writeMeta(client, 'updated_at', new Date().toISOString());
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function persistNow(): Promise<void> {
  if (!pool) return;
  sanitizeMockNotifications();
  const plan = planChanges(rowState, toRows(MOCK_DATABASE));
  if (plan.isEmpty) return;
  await applyPlan(plan);
  rowState = plan.nextState;
}

export function persistWorkingDatabase(): Promise<void> {
  persistChain = persistChain.then(persistNow, persistNow);
  return persistChain;
}

// ─── Leitura e inicialização ──────────────────────────────────────────────────

async function loadRelational(client: Pool | PoolClient): Promise<MockDatabase> {
  const rows: RowSet = {};
  for (const table of TABLES) {
    const result = await client.query(`SELECT * FROM ${table.name}`);
    rows[table.name] = result.rows as Row[];
  }
  return fromRows(rows, ENCRYPTING_CODEC);
}

async function wipeAll(client: PoolClient): Promise<void> {
  const names = [...TABLES].reverse().map((table) => table.name);
  await client.query(`TRUNCATE TABLE ${names.join(', ')} CASCADE`);
}

export async function initDatabase(): Promise<{ engine: 'postgres'; target: string }> {
  const databaseUrl = resolveDatabaseUrl();
  const reset = process.env.DATABASE_RESET === '1' || config.databaseReset;
  pool = new Pool({ connectionString: databaseUrl, max: 8 });
  await waitForDatabase(pool);
  await pool.query(META_SQL);

  // Migração única: o esquema JSONB (v2) é convertido para o relacional.
  let migrated: MockDatabase | null = null;
  if (await hasLegacySchema(pool)) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      if (!reset && (await countOrganizations(client)) > 0) {
        migrated = await loadLegacyDatabase(client);
      }
      await dropLegacyTables(client);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  await pool.query(SCHEMA_SQL);

  if (reset) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await wipeAll(client);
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

  if (migrated) {
    // Grava todas as linhas no esquema novo a partir do estado migrado.
    applyPersistedDatabase(migrated);
    rowState = new Map();
    await persistNow();
  } else if ((await countOrganizations(pool)) > 0) {
    applyPersistedDatabase(await loadRelational(pool));
    rowState = computeState(toRows(MOCK_DATABASE));
  } else {
    rowState = computeState(toRows(MOCK_DATABASE));
  }

  await writeMeta(pool, 'schema_version', String(SCHEMA_VERSION));
  return { engine: 'postgres', target: redactDatabaseUrl(databaseUrl) };
}

export async function closeDatabase(): Promise<void> {
  await persistWorkingDatabase();
  await pool?.end();
  pool = null;
}
