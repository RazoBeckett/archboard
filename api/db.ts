import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";

import { connect } from "@tursodatabase/serverless";
import type { Connection } from "@tursodatabase/serverless";
import { Data, Effect, Schema, Semaphore } from "effect";

import { isDev } from "./env.js";
import { schemaStatements } from "./schema.js";

class DatabaseError extends Data.TaggedError("DatabaseError")<{ message: string; cause?: unknown }> {}
function databaseError(cause: unknown) {
  return new DatabaseError({ message: cause instanceof Error ? cause.message : "Database operation failed.", cause });
}

const sqlArgs = Schema.Array(
  Schema.Union([Schema.String, Schema.Finite, Schema.BigInt, Schema.instanceOf(Uint8Array), Schema.Null]),
);
const queryResult = Schema.Struct({
  rows: Schema.Array(Schema.Record(Schema.String, Schema.Unknown)),
  rowsAffected: Schema.Finite,
});
type Row = (typeof queryResult.Type)["rows"][number];
const initialization = Semaphore.makeUnsafe(1);
let tursoClient: Connection | undefined;
let sqliteDb: DatabaseSync | undefined;
let localEnvLoaded = false;

function loadLocalEnvFallback() {
  if (localEnvLoaded) {
    return;
  }
  localEnvLoaded = true;

  try {
    const envFile = readFileSync(resolve(process.cwd(), ".env"), "utf8");
    for (const line of envFile.split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      const key = match?.[1];
      let value = match?.[2];
      if (!key || value === undefined || process.env[key]) {
        continue;
      }
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  } catch {
    // Local dotenv files are optional; hosting platforms provide process.env.
  }
}

function requiredEnv(name: string) {
  loadLocalEnvFallback();
  const value = process.env[name]?.trim();
  if (!value) {
    throw new DatabaseError({ message: `${name} is not configured.` });
  }
  return value;
}

const getTursoDb = initialization
  .withPermits(1)(
    Effect.gen(function* () {
      if (tursoClient) {
        return tursoClient;
      }
      const client = yield* Effect.try({
        try: () =>
          connect({
            url: requiredEnv("TURSO_DATABASE_URL"),
            authToken: requiredEnv("TURSO_AUTH_TOKEN"),
          }),
        catch: databaseError,
      });
      yield* Effect.tryPromise({
        try: () => client.batch(schemaStatements, { mode: "write" }),
        catch: databaseError,
      }).pipe(Effect.withSpan("database.schema"));
      tursoClient = client;
      return client;
    }),
  )
  .pipe(Effect.withSpan("database.turso"));

const sqliteStatements = [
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
  `CREATE TABLE IF NOT EXISTS user_skills (
      skill_id TEXT NOT NULL,
      version TEXT NOT NULL,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      published_at INTEGER,
      PRIMARY KEY(skill_id, version)
    )`,
  "CREATE INDEX IF NOT EXISTS idx_user_skills_owner ON user_skills(user_id, updated_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_user_skills_published ON user_skills(published_at DESC) WHERE published_at IS NOT NULL",
];

const getSqliteDb = initialization
  .withPermits(1)(
    Effect.gen(function* () {
      if (sqliteDb) {
        return sqliteDb;
      }
      const sqlite = yield* Effect.tryPromise({ try: () => import("node:sqlite"), catch: databaseError }).pipe(
        Effect.withSpan("database.loadSqlite"),
      );
      return yield* Effect.try({
        try: () => {
          const databasePath = process.env.ARCHBOARD_DEV_DB_PATH?.trim() || "dev.db";
          const db = new sqlite.DatabaseSync(resolve(process.cwd(), databasePath));
          try {
            for (const statement of sqliteStatements) {
              db.exec(statement);
            }
          } catch (error) {
            db.close();
            throw databaseError(error);
          }
          sqliteDb = db;
          return db;
        },
        catch: databaseError,
      });
    }),
  )
  .pipe(Effect.withSpan("database.sqlite"));

export function execute(sql: string, args: Array<unknown> = []) {
  return Effect.gen(function* () {
    if (isDev) {
      const db = yield* getSqliteDb;
      const values = yield* Schema.decodeUnknownEffect(sqlArgs)(args).pipe(Effect.mapError(databaseError));
      return yield* Effect.try({
        try: () => {
          const stmt = db.prepare(sql);
          if (/^(INSERT|UPDATE|DELETE|CREATE|DROP|ALTER)/i.test(sql.trim())) {
            return { rows: [], rowsAffected: Number(stmt.run(...values).changes) };
          }
          const rows = stmt.all(...values);
          return { rows, rowsAffected: rows.length };
        },
        catch: databaseError,
      });
    }
    const client = yield* getTursoDb;
    const results: unknown = yield* Effect.tryPromise({
      try: () => client.batch([{ sql, args }]),
      catch: databaseError,
    }).pipe(Effect.withSpan("database.batch"));
    const [result] = yield* Schema.decodeUnknownEffect(Schema.NonEmptyArray(queryResult))(results).pipe(
      Effect.mapError(databaseError),
    );
    return result;
  }).pipe(Effect.withSpan("database.execute"));
}

export function row<T>(schema: Schema.Decoder<T>, value: Row | undefined) {
  return value === undefined
    ? Effect.succeed(undefined)
    : Schema.decodeUnknownEffect(schema)(value).pipe(Effect.mapError(databaseError));
}

export function rows<T>(schema: Schema.Decoder<T>, values: ReadonlyArray<Row>) {
  return Schema.decodeUnknownEffect(Schema.mutable(Schema.Array(schema)))(values).pipe(Effect.mapError(databaseError));
}
