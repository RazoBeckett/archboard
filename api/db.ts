import { resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";

import { connect } from "@tursodatabase/serverless";

import env from "./env.js";
import { ensureSchema } from "./schema.js";

type SqlValue = string | number | bigint | Uint8Array | null;
export type Row = Record<string, SqlValue>;
type InArgs = Array<unknown>;

interface DbResult {
  rows: Array<Row>;
  columns: Array<string>;
  columnTypes: Array<string>;
  rowsAffected: number;
  rowsRead: number;
  rowsWritten: number;
  queryDurationMs: number;
}

interface TursoLike {
  batch(
    statements: Array<string | { sql: string; args?: InArgs }>,
    options?: { mode?: string },
  ): Promise<Array<DbResult>>;
}

let tursoClient: TursoLike | undefined;
let sqliteDb: DatabaseSync | undefined;
let schemaPromise: Promise<void> | undefined;
// ---- Turso (production) ----
async function getTursoDb() {
  if (!tursoClient) {
    tursoClient = connect({
      url: env.TURSO_DATABASE_URL,
      authToken: env.TURSO_AUTH_TOKEN,
    });
  }
  const client = tursoClient;
  schemaPromise ??= ensureSchema(client).catch((error: unknown) => {
    schemaPromise = undefined;
    throw error;
  });
  await schemaPromise;
  return client;
}

// ---- SQLite (development) ----
async function getSqliteDb() {
  if (!sqliteDb) {
    const sqlite = await import("node:sqlite");
    const databasePath = env.ARCHBOARD_DEV_DB_PATH;
    const db = new sqlite.DatabaseSync(resolve(process.cwd(), databasePath));
    await ensureSqliteSchema(db);
    sqliteDb = db;
  }
  return sqliteDb;
}

function toSqlValue(value: unknown): SqlValue {
  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "bigint") {
    return value;
  }
  throw new Error("Unsupported SQL parameter type.");
}

async function ensureSqliteSchema(db: DatabaseSync) {
  const statements = [
    `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      presentation INTEGER NOT NULL DEFAULT 0,
      node_count INTEGER NOT NULL,
      compression_codec TEXT NOT NULL,
      compression_data TEXT NOT NULL,
      compression_original_size INTEGER NOT NULL,
      workspace_id TEXT
    )`,
    "CREATE INDEX IF NOT EXISTS idx_projects_user_updated ON projects(user_id, updated_at DESC)",
    `CREATE TABLE IF NOT EXISTS user_auth_tokens (
      user_id TEXT PRIMARY KEY,
      token TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL
    )`,
    "CREATE INDEX IF NOT EXISTS idx_user_auth_tokens_token ON user_auth_tokens(token)",
    `CREATE TABLE IF NOT EXISTS project_shares (
      project_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      profile_hash TEXT NOT NULL,
      format TEXT NOT NULL,
      artifact TEXT NOT NULL,
      revision TEXT NOT NULL,
      source_updated_at INTEGER NOT NULL,
      published_at INTEGER NOT NULL,
      PRIMARY KEY(project_id, user_id, format)
    )`,
    "CREATE INDEX IF NOT EXISTS idx_project_shares_public ON project_shares(profile_hash, format)",
    `CREATE TABLE IF NOT EXISTS project_live_shares (
      project_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      share_id TEXT NOT NULL UNIQUE,
      enabled INTEGER NOT NULL DEFAULT 0,
      tools INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    )`,
    "CREATE INDEX IF NOT EXISTS idx_project_live_shares_share ON project_live_shares(share_id, enabled)",
  ];
  for (const stmt of statements) {
    db.exec(stmt);
  }
}

export async function getDb() {
  if (env.isDev) {
    return getSqliteDb();
  }
  return getTursoDb();
}

export async function execute(sql: string, args: InArgs = []): Promise<DbResult> {
  if (env.isDev) {
    const db = await getSqliteDb();
    const stmt = db.prepare(sql);
    const normalizedArgs = args.map(toSqlValue);
    const isWrite = /^(INSERT|UPDATE|DELETE|CREATE|DROP|ALTER)/i.test(sql.trim());
    const writeResult = isWrite ? stmt.run(...normalizedArgs) : undefined;
    const rows = isWrite ? [] : stmt.all(...normalizedArgs);
    return {
      rows,
      columns: [],
      columnTypes: [],
      rowsAffected: writeResult ? Number(writeResult.changes) : rows.length,
      rowsRead: rows.length,
      rowsWritten: 0,
      queryDurationMs: 0,
    };
  }
  const [result] = await (await getTursoDb()).batch([{ sql, args }]);
  if (!result) {
    throw new Error("Turso batch did not return a result.");
  }
  return result;
}

export function row<T extends Row>(value: Row | undefined, isRow: (value: Row) => value is T): T | undefined {
  return value !== undefined && isRow(value) ? value : undefined;
}

export function rows<T extends Row>(values: Array<Row>, isRow: (value: Row) => value is T): Array<T> {
  return values.filter(isRow);
}
