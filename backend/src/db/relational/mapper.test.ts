import { describe, expect, it } from 'vitest';
import type { MockDatabase } from '../../store/types';
import { TABLES, type ChildDef, type ColumnDef } from './spec';
import {
  buildSchemaSql,
  encryptRow,
  flattenTables,
  fromRows,
  toRows,
  type StorageCodec,
} from './mapper';

function assignPath(target: Record<string, unknown>, path: string, value: unknown): void {
  const keys = path.split('.');
  let current = target;
  keys.slice(0, -1).forEach((key) => {
    current[key] = (current[key] as Record<string, unknown>) ?? {};
    current = current[key] as Record<string, unknown>;
  });
  current[keys[keys.length - 1]] = value;
}

function sampleValue(column: ColumnDef, seed: string): unknown {
  if (column.type === 'bool') return true;
  if (column.type === 'int') return 3;
  if (column.type === 'real') return 1.25;
  return `${column.column}-${seed}`;
}

function sampleColumns(columns: ColumnDef[], seed: string): Record<string, unknown> {
  const item: Record<string, unknown> = {};
  for (const column of columns) assignPath(item, column.field, sampleValue(column, seed));
  return item;
}

function sampleChild(child: ChildDef, seed: string): unknown {
  if (child.kind === 'record') return { alpha: `${seed}-a`, beta: `${seed}-b` };
  if (child.kind === 'strings') return [`${seed}-1`, `${seed}-2`];
  return [0, 1].map((index) => {
    const item = sampleColumns(child.columns ?? [], `${seed}${index}`);
    for (const grandchild of child.children ?? []) {
      assignPath(item, grandchild.field, sampleChild(grandchild, `${seed}${index}g`));
    }
    return item;
  });
}

/** Um item por entidade com todas as colunas e filhos preenchidos. */
function fullFixture(): MockDatabase {
  const db: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    const item = sampleColumns(table.columns, table.name);
    for (const child of table.children ?? []) assignPath(item, child.field, sampleChild(child, `${table.name}-${child.table}`));
    db[table.model] = [item];
  }
  return db as unknown as MockDatabase;
}

const reversibleCodec: StorageCodec = {
  encrypt: (value) => `enc:${value}`,
  decrypt: (value) => value.replace(/^enc:/, ''),
};

describe('mapeamento relacional', () => {
  it('ida e volta preserva todos os campos de todas as entidades', () => {
    const db = fullFixture();
    const rebuilt = fromRows(toRows(db));
    expect(rebuilt).toEqual(db);
  });

  it('campos opcionais ausentes continuam ausentes', () => {
    const db = fullFixture();
    const step = db.steps[0] as unknown as Record<string, unknown>;
    delete step.completions;
    delete step.assigneeIds;
    const rebuilt = fromRows(toRows(db));
    const rebuiltStep = rebuilt.steps[0] as unknown as Record<string, unknown>;
    expect('completions' in rebuiltStep).toBe(false);
    expect('assigneeIds' in rebuiltStep).toBe(false);
    expect(rebuiltStep.dependsOn).toEqual(step.dependsOn);
  });

  it('campos criptografados são gravados cifrados e lidos em claro', () => {
    const db = fullFixture();
    const rows = toRows(db);
    const commentTable = flattenTables().find((table) => table.name === 'step_comments');
    expect(commentTable).toBeDefined();
    const encrypted = encryptRow(commentTable!, rows.step_comments[0], reversibleCodec);
    expect(String(encrypted.content).startsWith('enc:')).toBe(true);
    const rebuilt = fromRows({ ...rows, step_comments: [encrypted] }, reversibleCodec);
    expect(rebuilt.stepComments[0].content).toBe(db.stepComments[0].content);
  });

  it('o DDL gerado não usa JSON e cria chaves estrangeiras em cascata', () => {
    const sql = buildSchemaSql();
    expect(sql.toLowerCase()).not.toContain('jsonb');
    expect(sql).not.toMatch(/\bpayload\b/);
    expect(sql).toContain('REFERENCES processes(id) ON DELETE CASCADE');
    expect(sql).toContain('CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS step_dependencies');
  });

  it('cada tabela-filha referencia a tabela pai antes de ser criada', () => {
    const order = flattenTables().map((table) => table.name);
    for (const table of flattenTables()) {
      if (!table.parent) continue;
      expect(order.indexOf(table.parent)).toBeLessThan(order.indexOf(table.name));
    }
  });
});
