import { readFileSync } from "node:fs";
import { resolve } from "node:path";

let runtimeEnv: Record<string, string | undefined> = {};

/** Called by Cloudflare Workers fetch() on each request with the real Worker env bindings. */
export function setRuntimeEnv(env: Record<string, string | undefined>): void {
  runtimeEnv = env;
}

export function getEnv(name: string): string {
  const fromRuntime = runtimeEnv[name];
  if (typeof fromRuntime === "string" && fromRuntime.trim().length > 0) {
    return fromRuntime.trim();
  }
  const fromProcess = typeof process !== "undefined" ? process.env[name] : undefined;
  return typeof fromProcess === "string" ? fromProcess.trim() : "";
}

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

const configuredEnvironment = getEnv("ENVIRONMENT").toLowerCase() || "prod";
if (configuredEnvironment !== "dev" && configuredEnvironment !== "prod" && configuredEnvironment !== "production") {
  throw new Error(`ENVIRONMENT must be either "dev" or "prod"; received "${configuredEnvironment}".`);
}

export const environment = configuredEnvironment === "dev" ? "dev" : "prod";
export const isDev = environment === "dev";
export const isProduction = !isDev;
export function getWorkosClientId(): string {
  const configured = getEnv("ENVIRONMENT").toLowerCase() || "prod";
  const dev = configured === "dev";
  return dev ? getEnv("STAGE_WORKOS_CLIENT_ID") : getEnv("PROD_TEST_WORKOS_CLIENT_ID");
}

export function getWorkosApiKey(): string {
  const configured = getEnv("ENVIRONMENT").toLowerCase() || "prod";
  const dev = configured === "dev";
  return dev ? getEnv("STAGE_WORKOS_API_KEY") : getEnv("PROD_TEST_WORKOS_API_KEY");
}

export const workosClientId = getWorkosClientId();
export const workosApiKey = getWorkosApiKey();
export const workosApiBaseUrl = "https://api.workos.com";

export const devUserId = "dev-user";
export const devUserEmail = "dev@localhost";
export const devProfileHash = "098f6bcd4621d373cade4e832627b4f6";
