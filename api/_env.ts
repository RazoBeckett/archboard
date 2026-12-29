import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function loadEnv() {
  if (typeof process === "undefined" || typeof process.cwd !== "function") {
    return;
  }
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
    // Cloudflare Workers and hosting platforms provide bindings via env / process.env directly.
  }
}

loadEnv();

const configuredEnvironment = process.env.ENVIRONMENT?.trim().toLowerCase() || "prod";
if (configuredEnvironment !== "dev" && configuredEnvironment !== "prod" && configuredEnvironment !== "production") {
  throw new Error(`ENVIRONMENT must be either "dev" or "prod"; received "${configuredEnvironment}".`);
}

export const environment = configuredEnvironment === "dev" ? "dev" : "prod";
export const isDev = environment === "dev";
export const isProduction = !isDev;
export function getWorkosClientId(): string {
  const configured = process.env.ENVIRONMENT?.trim().toLowerCase() || "prod";
  const dev = configured === "dev";
  return (dev ? process.env.STAGE_WORKOS_CLIENT_ID : process.env.PROD_TEST_WORKOS_CLIENT_ID)?.trim() ?? "";
}

export function getWorkosApiKey(): string {
  const configured = process.env.ENVIRONMENT?.trim().toLowerCase() || "prod";
  const dev = configured === "dev";
  return (dev ? process.env.STAGE_WORKOS_API_KEY : process.env.PROD_TEST_WORKOS_API_KEY)?.trim() ?? "";
}

export const workosClientId = getWorkosClientId();
export const workosApiKey = getWorkosApiKey();
export const workosApiBaseUrl = "https://api.workos.com";

export const devUserId = "dev-user";
export const devUserEmail = "dev@localhost";
export const devProfileHash = "098f6bcd4621d373cade4e832627b4f6";
