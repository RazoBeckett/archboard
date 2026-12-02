import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function loadEnv() {
  try {
    const envFile = readFileSync(resolve(process.cwd(), ".env"), "utf8");
    for (const line of envFile.split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (!match || process.env[match[1]]) continue;
      let value = match[2];
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      process.env[match[1]] = value;
    }
  } catch {
    // Hosting platforms provide process.env directly.
  }
}

loadEnv();

const explicitEnvironment = process.env.ENVIRONMENT?.trim().toLowerCase();
const viteEnvironment = process.env.VITE_ARCHBOARD_ENVIRONMENT?.trim().toLowerCase();

export const isDev = explicitEnvironment
  ? explicitEnvironment === "dev"
  : viteEnvironment === "dev";
export const isProduction = !isDev;

if (isProduction) {
  if (!process.env.WORKOS_CLIENT_ID && !process.env.VITE_WORKOS_CLIENT_ID) {
    throw new Error("Production mode: WORKOS_CLIENT_ID or VITE_WORKOS_CLIENT_ID is required.");
  }
  if (!process.env.TURSO_DATABASE_URL) {
    throw new Error("Production mode: TURSO_DATABASE_URL is required.");
  }
  if (!process.env.TURSO_AUTH_TOKEN) {
    throw new Error("Production mode: TURSO_AUTH_TOKEN is required.");
  }
}

export const devUserId = "dev-user";
export const devUserEmail = "dev@localhost";
export const devProfileHash = "098f6bcd4621d373cade4e832627b4f6";
