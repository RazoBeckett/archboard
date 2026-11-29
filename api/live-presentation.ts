import Database from "better-sqlite3";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { inflateSync, strFromU8 } from "fflate";

type HeaderValue = string | string[] | undefined;
type ApiRequest = {
  method?: string;
  url?: string;
  headers: Record<string, HeaderValue>;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
};
type ApiResponse = {
  statusCode: number;
  setHeader: (name: string, value: string) => void;
  end: (body?: string | Buffer) => void;
};

const indexFile = resolve(process.cwd(), "dist/index.html");
const databasePath = resolve(process.cwd(), process.env.ARCHBOARD_SQLITE_PATH ?? "./data/archboard.sqlite");
mkdirSync(dirname(databasePath), { recursive: true });
const db = new Database(databasePath);
db.pragma("journal_mode = DELETE");
db.pragma("foreign_keys = ON");
db.exec(`CREATE TABLE IF NOT EXISTS project_live_shares (
  project_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  share_id TEXT NOT NULL UNIQUE,
  enabled INTEGER NOT NULL DEFAULT 0,
  tools INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
); CREATE INDEX IF NOT EXISTS idx_project_live_shares_share ON project_live_shares(share_id, enabled);`);

let jwksCache: { clientId: string; hostname: string; issuer: string; jwks: ReturnType<typeof createRemoteJWKSet> } | null = null;

function loadLocalEnvFallback() {
  if (process.env.WORKOS_CLIENT_ID || process.env.VITE_WORKOS_CLIENT_ID) return;
  try {
    for (const line of readFileSync(resolve(process.cwd(), ".env"), "utf8").split(/\r?\n/)) {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
    }
  } catch { /* Environment variables may be supplied by the hosting platform. */ }
}

async function workosJwks() {
  loadLocalEnvFallback();
  const clientId = process.env.WORKOS_CLIENT_ID ?? process.env.VITE_WORKOS_CLIENT_ID ?? "";
  const hostname = process.env.WORKOS_API_HOSTNAME ?? "api.workos.com";
  if (!clientId) return null;
  if (!jwksCache || jwksCache.clientId !== clientId || jwksCache.hostname !== hostname) {
    let issuer = `https://${hostname}/`;
    let jwksUrl = `https://${hostname}/sso/jwks/${clientId}`;
    try {
      const discovery = await fetch(`https://${hostname}/user_management/${clientId}/.well-known/openid-configuration`);
      if (discovery.ok) {
        const metadata = await discovery.json() as { issuer?: string; jwks_uri?: string };
        if (metadata.issuer) issuer = metadata.issuer;
        if (metadata.jwks_uri) jwksUrl = metadata.jwks_uri;
      }
    } catch { /* Fallback to the environment API origin and legacy JWKS URL. */ }
    jwksCache = { clientId, hostname, issuer, jwks: createRemoteJWKSet(new URL(jwksUrl)) };
  }
  return { clientId, issuer: jwksCache.issuer, jwks: jwksCache.jwks };
}

function header(req: ApiRequest, name: string) {
  const value = req.headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

function requestUrl(req: ApiRequest) {
  return new URL(req.url ?? "/", "https://archboard.local");
}

function sendJson(res: ApiResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function sendHtml(res: ApiResponse, status: number, html: string) {
  res.statusCode = status;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(html);
}

async function readBody(req: ApiRequest): Promise<Buffer> {
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === "string") return Buffer.from(req.body);
  if (req.body && typeof req.body === "object") return Buffer.from(JSON.stringify(req.body));
  const chunks: Buffer[] = [];
  for await (const chunk of req as unknown as AsyncIterable<Buffer | string>) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

async function authenticate(req: ApiRequest) {
  const config = await workosJwks();
  if (!config) throw Object.assign(new Error("WorkOS client is not configured."), { status: 500 });
  const match = (header(req, "authorization") ?? "").match(/^Bearer\s+(.+)$/i);
  if (!match) throw Object.assign(new Error("Authentication required."), { status: 401 });
  const verified = await jwtVerify(match[1], config.jwks, { issuer: config.issuer });
  const tokenClientId = typeof verified.payload.client_id === "string" ? verified.payload.client_id : "";
  if (tokenClientId && tokenClientId !== config.clientId) {
    throw Object.assign(new Error("Access token was issued for a different WorkOS application."), { status: 401 });
  }
  const userId = typeof verified.payload.sub === "string" ? verified.payload.sub : "";
  if (!userId) throw Object.assign(new Error("Access token has no subject."), { status: 401 });
  const email = typeof verified.payload.email === "string" ? verified.payload.email : null;
  const now = Date.now();
  db.prepare(`INSERT INTO users(id, email, created_at, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET email=COALESCE(excluded.email, users.email), updated_at=excluded.updated_at`).run(userId, email, now, now);
  return { userId, email };
}

function shareIdFromRequest(req: ApiRequest) {
  const url = requestUrl(req);
  const match = url.pathname.match(/^\/live\/presentation\/([^/]+)\/?$/);
  if (match) {
    try { return decodeURIComponent(match[1]); } catch { return match[1]; }
  }
  return url.searchParams.get("shareId") ?? "";
}

function wantsJson(req: ApiRequest) {
  return (header(req, "accept") ?? "").includes("application/json") || requestUrl(req).searchParams.get("response") === "json";
}

function publicSharePath(shareId: string) {
  return `/live/presentation/${shareId}`;
}

function settingsPayload(row: { share_id: string; enabled: number; tools: number } | undefined) {
  const enabled = row?.enabled === 1;
  return {
    ok: true as const,
    enabled,
    tools: row?.tools === 1,
    sharePath: enabled && row ? publicSharePath(row.share_id) : "",
  };
}

async function handleSettingsGet(req: ApiRequest, res: ApiResponse, projectId: string) {
  let auth: { userId: string };
  try { auth = await authenticate(req); }
  catch (error) { return sendJson(res, (error as { status?: number }).status ?? 401, { ok: false, error: error instanceof Error ? error.message : "Authentication failed." }); }
  const row = db.prepare("SELECT share_id, enabled, tools FROM project_live_shares WHERE project_id = ? AND user_id = ?").get(projectId, auth.userId) as { share_id: string; enabled: number; tools: number } | undefined;
  return sendJson(res, 200, settingsPayload(row));
}

async function handleSettingsPost(req: ApiRequest, res: ApiResponse) {
  let auth: { userId: string };
  try { auth = await authenticate(req); }
  catch (error) { return sendJson(res, (error as { status?: number }).status ?? 401, { ok: false, error: error instanceof Error ? error.message : "Authentication failed." }); }

  let body: { projectId?: unknown; enabled?: unknown; tools?: unknown };
  try {
    const raw = await readBody(req);
    if (raw.length > 64 * 1024) return sendJson(res, 413, { ok: false, error: "Settings payload is too large." });
    body = JSON.parse(raw.toString("utf8")) as typeof body;
  } catch {
    return sendJson(res, 400, { ok: false, error: "Invalid settings body." });
  }
  const projectId = typeof body.projectId === "string" ? body.projectId : "";
  if (!projectId || typeof body.enabled !== "boolean" || typeof body.tools !== "boolean") {
    return sendJson(res, 400, { ok: false, error: "projectId, enabled, and tools are required." });
  }
  const project = db.prepare("SELECT id FROM projects WHERE id = ? AND user_id = ?").get(projectId, auth.userId);
  if (!project) return sendJson(res, 404, { ok: false, error: "Project not found." });

  const existing = db.prepare("SELECT share_id FROM project_live_shares WHERE project_id = ?").get(projectId) as { share_id: string } | undefined;
  const shareId = existing?.share_id ?? randomUUID();
  db.prepare(`INSERT INTO project_live_shares(project_id, user_id, share_id, enabled, tools, updated_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(project_id) DO UPDATE SET enabled = excluded.enabled, tools = excluded.tools, updated_at = excluded.updated_at`)
    .run(projectId, auth.userId, shareId, body.enabled ? 1 : 0, body.tools ? 1 : 0, Date.now());
  return sendJson(res, 200, {
    ok: true as const,
    enabled: body.enabled,
    tools: body.tools,
    sharePath: body.enabled ? publicSharePath(shareId) : "",
  });
}

function handlePublicPresentation(res: ApiResponse, shareId: string) {
  const row = db.prepare(`SELECT s.enabled, s.tools, p.name, p.compression_data
    FROM project_live_shares s JOIN projects p ON p.id = s.project_id WHERE s.share_id = ?`).get(shareId) as { enabled: number; tools: number; name: string; compression_data: string } | undefined;
  if (!row || row.enabled !== 1) return sendJson(res, 404, { ok: false, error: "This presentation link is not available." });
  let diagram: { nodes?: unknown; edges?: unknown };
  try {
    diagram = JSON.parse(strFromU8(inflateSync(Buffer.from(row.compression_data, "base64")))) as typeof diagram;
  } catch {
    return sendJson(res, 500, { ok: false, error: "The shared diagram could not be read." });
  }
  if (!Array.isArray(diagram.nodes) || !Array.isArray(diagram.edges)) {
    return sendJson(res, 500, { ok: false, error: "The shared diagram is invalid." });
  }
  return sendJson(res, 200, { ok: true, name: row.name, presentation: row.tools === 1, nodes: diagram.nodes, edges: diagram.edges });
}

async function handleHtml(res: ApiResponse) {
  try {
    const html = await readFile(indexFile, "utf8");
    sendHtml(res, 200, html);
  } catch {
    sendHtml(res, 500, "<!doctype html><html><body><h1>Archboard presentation is unavailable</h1><p>The presentation bundle could not be loaded.</p></body></html>");
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Accept");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Max-Age", "86400");
  if (req.method === "OPTIONS") { res.statusCode = 204; res.end(); return; }

  try {
    if (req.method === "GET") {
      const projectId = requestUrl(req).searchParams.get("projectId");
      if (projectId) return await handleSettingsGet(req, res, projectId);
      const shareId = shareIdFromRequest(req);
      if (!shareId) return sendJson(res, 400, { ok: false, error: "A share id is required." });
      if (wantsJson(req)) return handlePublicPresentation(res, shareId);
      return await handleHtml(res);
    }
    if (req.method === "POST") return await handleSettingsPost(req, res);
    res.setHeader("Allow", "GET, POST, OPTIONS");
    return sendJson(res, 405, { ok: false, error: "Method not allowed." });
  } catch (error) {
    return sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : "Unexpected server error." });
  }
}