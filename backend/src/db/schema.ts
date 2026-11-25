/**
 * Esquema relacional do Ascendra (PostgreSQL).
 *
 * O DDL é gerado a partir de `relational/spec.ts`, a mesma especificação usada
 * para mapear objetos em linhas. Cada entidade tem colunas próprias; listas e
 * registros viram tabelas-filhas com chave estrangeira (ON DELETE CASCADE).
 */
import { buildSchemaSql } from './relational/mapper';

export const SCHEMA_VERSION = 3;

export const META_SQL = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export const SCHEMA_SQL = buildSchemaSql();
