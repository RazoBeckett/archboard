import { resolve } from "node:path";

import { createClient as createWebClient } from "@libsql/client/web";
import { count, eq } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { drizzle as drizzleWeb } from "drizzle-orm/libsql/web";
import { Data, Effect, Semaphore } from "effect";

import { isDev, devUserEmail, devUserId } from "./_env.js";
import { projects, schema, users } from "./_schema.js";

class DatabaseError extends Data.TaggedError("DatabaseError")<{ message: string; cause?: unknown }> {}

function databaseError(cause: unknown) {
  return new DatabaseError({ message: cause instanceof Error ? cause.message : "Database operation failed.", cause });
}

type Database = LibSQLDatabase<typeof schema>;
const initialization = Semaphore.makeUnsafe(1);
let database: Database | undefined;

function requiredEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new DatabaseError({ message: `${name} is not configured.` });
  }
  return value;
}

async function initDatabase(): Promise<Database> {
  if (!isDev) {
    const connection = createWebClient({
      url: requiredEnv("TURSO_DATABASE_URL"),
      authToken: requiredEnv("TURSO_AUTH_TOKEN"),
    });
    return drizzleWeb(connection, { schema });
  }

  // Local dev uses the Node libsql client + automatic SQLite migrations.
  const [{ createClient }, { drizzle }, { migrate }] = await Promise.all([
    import("@libsql/client"),
    import("drizzle-orm/libsql"),
    import("drizzle-orm/libsql/migrator"),
  ]);
  const databasePath = process.env.ARCHBOARD_DEV_DB_PATH?.trim() || "dev.db";
  const url = databasePath === ":memory:" ? "file::memory:" : `file:${resolve(process.cwd(), databasePath)}`;
  const connection = createClient({ url });
  const instance = drizzle(connection, { schema });
  await migrate(instance, { migrationsFolder: resolve(process.cwd(), "drizzle") });
  await instance
    .insert(users)
    .values({ id: devUserId, email: devUserEmail, createdAt: Date.now(), updatedAt: Date.now() })
    .onConflictDoNothing();
  return instance;
}

const getDatabase = initialization
  .withPermits(1)(
    Effect.gen(function* () {
      if (database) {
        return database;
      }

      const instance = yield* Effect.tryPromise({ try: initDatabase, catch: databaseError }).pipe(
        Effect.withSpan("database.connectClient"),
      );
      database = instance;
      return instance;
    }),
  )
  .pipe(Effect.withSpan("database.get"));

export function query<A>(operation: (db: Database) => Promise<A>, span: string) {
  return Effect.gen(function* () {
    const db = yield* getDatabase;
    return yield* Effect.tryPromise({ try: () => operation(db), catch: databaseError });
  }).pipe(Effect.withSpan(span));
}

export function projectCount(userId: string) {
  return Effect.gen(function* () {
    const result = yield* query(
      (db) => db.select({ count: count() }).from(projects).where(eq(projects.userId, userId)),
      "projects.countQuery",
    );
    return result[0]?.count ?? 0;
  }).pipe(Effect.withSpan("projects.count"));
}
