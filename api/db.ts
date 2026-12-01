import { connect, type BatchStatement, type Connection } from "@tursodatabase/serverless";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ensureSchema } from "./schema.js";

type ResultSet = Awaited<ReturnType<Connection["batch"]>>[number];
type Row = ResultSet["rows"][number];
type InArgs = NonNullable<Exclude<BatchStatement, string>["args"]>;

let client: Connection | undefined;
let schemaPromise: Promise<void> | undefined;
let localEnvLoaded = false;
const tursoEnvNames = new Set(["TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN"]);

function loadLocalEnvFallback() {
  if (localEnvLoaded) return;
  localEnvLoaded = true;

  try {
    const envFile = readFileSync(resolve(process.cwd(), ".env"), "utf8");
    for (const line of envFile.split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (!match || !tursoEnvNames.has(match[1]) || process.env[match[1]]) continue;

      let value = match[2];
      if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      process.env[match[1]] = value;
    }
  } catch {
    // Local dotenv files are optional; hosting platforms provide process.env.
  }
}

function requiredEnv(name: string) {
  loadLocalEnvFallback();
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not configured.`);
  return value;
}

export async function getDb() {
  if (!client) {
    client = connect({
      url: requiredEnv("TURSO_DATABASE_URL"),
      authToken: requiredEnv("TURSO_AUTH_TOKEN"),
    });
  }
  schemaPromise ??= ensureSchema(client).catch((error) => {
    schemaPromise = undefined;
    throw error;
  });
  await schemaPromise;
  return client;
}

export async function execute(sql: string, args: InArgs = []): Promise<ResultSet> {
  const [result] = await (await getDb()).batch([{ sql, args }]);
  return result;
}

export function row<T extends Record<string, unknown>>(value: Row | undefined): T | undefined {
  return value as T | undefined;
}

export function rows<T extends Record<string, unknown>>(values: Row[]): T[] {
  return values as unknown as T[];
}
