import "dotenv/config";
import { resolve } from "node:path";
import { cwd, env } from "node:process";

import type { Config } from "drizzle-kit";

const configuredUrl = env.DRIZZLE_DATABASE_URL?.trim();
const localDatabasePath = env.ARCHBOARD_DEV_DB_PATH?.trim() || "dev.db";
const databaseUrl =
  configuredUrl || (localDatabasePath === ":memory:" ? "file::memory:" : `file:${resolve(cwd(), localDatabasePath)}`);

export default {
  schema: "./api/schema.ts",
  out: "./drizzle",
  dialect: "turso",
  dbCredentials: {
    url: databaseUrl,
    authToken: configuredUrl ? (env.TURSO_AUTH_TOKEN ?? "") : "",
  },
} satisfies Config;
