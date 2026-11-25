/**
 * Mapeamento objeto ↔ linhas relacionais, guiado por `spec.ts`.
 *
 * Funções puras (sem I/O): usadas pela sincronização do PostgreSQL, pelo DDL e
 * pelos testes de ida e volta.
 */
import type { MockDatabase } from '../../store/types';
import { TABLES, type ChildDef, type ColumnDef, type ColumnType, type TableDef } from './spec';

export type Scalar = string | number | boolean | null;
export type Row = Record<string, Scalar>;
export type RowSet = Record<string, Row[]>;

export interface StorageCodec {
  encrypt(value: string): string;
  decrypt(value: string): string;
}

export const PLAIN_CODEC: StorageCodec = {
  encrypt: (value) => value,
  decrypt: (value) => value,
};

export interface SqlColumn {
  name: string;
  type: ColumnType;
  primary?: boolean;
  encrypted?: boolean;
}

export interface SqlTable {
  name: string;
  /** Tabela pai (apenas tabelas-filhas). */
  parent?: string;
  columns: SqlColumn[];
  references: { column: string; table: string }[];
  uniqueLower: string[];
  unique: string[][];
}

// ─── Caminhos no objeto ───────────────────────────────────────────────────────

function getPath(source: unknown, path: string): unknown {
  let current: unknown = source;
  for (const key of path.split('.')) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

function setPath(target: Record<string, unknown>, path: string, value: unknown): void {
  const keys = path.split('.');
  let current = target;
  keys.slice(0, -1).forEach((key) => {
    if (typeof current[key] !== 'object' || current[key] === null) current[key] = {};
    current = current[key] as Record<string, unknown>;
  });
  current[keys[keys.length - 1]] = value;
}

function toScalar(value: unknown, type: ColumnType): Scalar {
  if (value === undefined || value === null) return null;
  if (type === 'bool') return Boolean(value);
  if (type === 'int' || type === 'real') return Number(value);
  return String(value);
}

function encodeColumns(columns: ColumnDef[], item: unknown): Row {
  const row: Row = {};
  for (const column of columns) {
    row[column.column] = toScalar(getPath(item, column.field), column.type);
  }
  return row;
}

// ─── Objeto → linhas ──────────────────────────────────────────────────────────

function emitChild(child: ChildDef, parentId: string, value: unknown, out: RowSet): void {
  const rows = (out[child.table] ??= []);

  if (child.kind === 'record') {
    const entries = Object.entries((value as Record<string, unknown> | undefined) ?? {});
    for (const [key, entry] of entries) {
      rows.push({ id: `${parentId}#${key}`, parent_id: parentId, key, value: String(entry) });
    }
    return;
  }

  const items = Array.isArray(value) ? value : [];
  items.forEach((item, position) => {
    const id = `${parentId}#${position}`;
    if (child.kind === 'strings') {
      rows.push({ id, parent_id: parentId, position, value: String(item) });
      return;
    }
    rows.push({ ...encodeColumns(child.columns ?? [], item), id, parent_id: parentId, position });
    for (const grandchild of child.children ?? []) {
      emitChild(grandchild, id, getPath(item, grandchild.field), out);
    }
  });
}

/** Converte o working set em linhas por tabela (valores em claro). */
export function toRows(db: MockDatabase): RowSet {
  const out: RowSet = {};
  for (const table of TABLES) {
    const rows = (out[table.name] ??= []);
    const items = db[table.model] as unknown[];
    for (const item of items) {
      const row = encodeColumns(table.columns, item);
      rows.push(row);
      for (const child of table.children ?? []) {
        emitChild(child, String(row.id), getPath(item, child.field), out);
      }
    }
  }
  return out;
}

// ─── Linhas → objeto ──────────────────────────────────────────────────────────

function decodeColumns(columns: ColumnDef[], row: Row, codec: StorageCodec): Record<string, unknown> {
  const item: Record<string, unknown> = {};
  for (const column of columns) {
    const stored = row[column.column];
    if (stored === null || stored === undefined) continue;
    const value =
      column.encrypted && typeof stored === 'string' && stored.length > 0
        ? codec.decrypt(stored)
        : stored;
    setPath(item, column.field, value);
  }
  return item;
}

type Index = Map<string, Map<string, Row[]>>;

function indexByParent(rows: RowSet): Index {
  const index: Index = new Map();
  for (const [table, list] of Object.entries(rows)) {
    const byParent = new Map<string, Row[]>();
    for (const row of list) {
      const parent = String(row.parent_id ?? '');
      const bucket = byParent.get(parent) ?? [];
      bucket.push(row);
      byParent.set(parent, bucket);
    }
    index.set(table, byParent);
  }
  return index;
}

function buildChild(child: ChildDef, index: Index, parentId: string, codec: StorageCodec): unknown {
  const rows = index.get(child.table)?.get(parentId) ?? [];
  if (rows.length === 0 && child.optional) return undefined;

  if (child.kind === 'record') {
    const record: Record<string, string> = {};
    for (const row of rows) record[String(row.key)] = String(row.value);
    return record;
  }

  const ordered = [...rows].sort((a, b) => Number(a.position) - Number(b.position));
  if (child.kind === 'strings') return ordered.map((row) => String(row.value));

  return ordered.map((row) => {
    const item = decodeColumns(child.columns ?? [], row, codec);
    for (const grandchild of child.children ?? []) {
      const value = buildChild(grandchild, index, String(row.id), codec);
      if (value !== undefined) setPath(item, grandchild.field, value);
    }
    return item;
  });
}

function buildEntity(table: TableDef, rows: Row[], index: Index, codec: StorageCodec): unknown[] {
  return rows.map((row) => {
    const item = decodeColumns(table.columns, row, codec);
    for (const child of table.children ?? []) {
      const value = buildChild(child, index, String(row.id), codec);
      if (value !== undefined) setPath(item, child.field, value);
    }
    return item;
  });
}

/** Reconstrói o working set a partir das linhas por tabela. */
export function fromRows(rows: RowSet, codec: StorageCodec = PLAIN_CODEC): MockDatabase {
  const index = indexByParent(rows);
  const db: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    db[table.model] = buildEntity(table, rows[table.name] ?? [], index, codec);
  }
  return db as unknown as MockDatabase;
}

/** Aplica a cifragem às colunas marcadas, para gravação. */
export function encryptRow(table: SqlTable, row: Row, codec: StorageCodec): Row {
  const next: Row = { ...row };
  for (const column of table.columns) {
    const value = next[column.name];
    if (column.encrypted && typeof value === 'string' && value.length > 0) {
      next[column.name] = codec.encrypt(value);
    }
  }
  return next;
}

// ─── Esquema (DDL) ────────────────────────────────────────────────────────────

function entityColumns(columns: ColumnDef[]): SqlColumn[] {
  return columns.map((column) => ({
    name: column.column,
    type: column.type,
    primary: column.primary,
    encrypted: column.encrypted,
  }));
}

function childColumns(child: ChildDef): SqlColumn[] {
  if (child.kind === 'record') {
    return [
      { name: 'key', type: 'text' },
      { name: 'value', type: 'text' },
    ];
  }
  if (child.kind === 'strings') {
    return [
      { name: 'position', type: 'int' },
      { name: 'value', type: 'text' },
    ];
  }
  return [
    { name: 'position', type: 'int' },
    ...entityColumns(child.columns ?? []),
  ];
}

function flattenChild(child: ChildDef, parent: string, out: SqlTable[]): void {
  out.push({
    name: child.table,
    parent,
    columns: [{ name: 'id', type: 'text', primary: true }, { name: 'parent_id', type: 'text' }, ...childColumns(child)],
    references: [{ column: 'parent_id', table: parent }],
    uniqueLower: [],
    unique: [],
  });
  for (const grandchild of child.children ?? []) {
    flattenChild(grandchild, child.table, out);
  }
}

/** Todas as tabelas, pais antes de filhos, na ordem de criação. */
export function flattenTables(): SqlTable[] {
  const out: SqlTable[] = [];
  for (const table of TABLES) {
    out.push({
      name: table.name,
      columns: entityColumns(table.columns),
      references: table.references ?? [],
      uniqueLower: table.uniqueLower ?? [],
      unique: table.unique ?? [],
    });
    for (const child of table.children ?? []) flattenChild(child, table.name, out);
  }
  return out;
}

const SQL_TYPE: Record<ColumnType, string> = {
  text: 'TEXT',
  int: 'INTEGER',
  real: 'DOUBLE PRECISION',
  bool: 'BOOLEAN',
};

/** DDL completo do esquema relacional. */
export function buildSchemaSql(): string {
  const tables = flattenTables();
  const statements: string[] = [];

  for (const table of tables) {
    const lines = table.columns.map((column) =>
      column.primary ? `  ${column.name} TEXT PRIMARY KEY` : `  ${column.name} ${SQL_TYPE[column.type]}`,
    );
    for (const reference of table.references) {
      lines.push(
        `  FOREIGN KEY (${reference.column}) REFERENCES ${reference.table}(id) ON DELETE CASCADE`,
      );
    }
    statements.push(`CREATE TABLE IF NOT EXISTS ${table.name} (\n${lines.join(',\n')}\n);`);
    // Evolução aditiva: colunas novas entram em bancos que já existem.
    for (const column of table.columns) {
      if (column.primary) continue;
      statements.push(
        `ALTER TABLE ${table.name} ADD COLUMN IF NOT EXISTS ${column.name} ${SQL_TYPE[column.type]};`,
      );
    }
  }

  for (const table of tables) {
    for (const column of table.columns) {
      if (column.primary) continue;
      if (column.name === 'parent_id' || column.name.endsWith('_id')) {
        statements.push(`CREATE INDEX IF NOT EXISTS idx_${table.name}_${column.name} ON ${table.name} (${column.name});`);
      }
    }
    for (const column of table.uniqueLower) {
      statements.push(
        `CREATE UNIQUE INDEX IF NOT EXISTS uq_${table.name}_${column}_lower ON ${table.name} (LOWER(${column}));`,
      );
    }
    for (const columns of table.unique) {
      statements.push(
        `CREATE UNIQUE INDEX IF NOT EXISTS uq_${table.name}_${columns.join('_')} ON ${table.name} (${columns.join(', ')});`,
      );
    }
  }

  return statements.join('\n');
}

/** Nomes das tabelas em ordem de criação (pais antes de filhos). */
export function tableNames(): string[] {
  return flattenTables().map((table) => table.name);
}
