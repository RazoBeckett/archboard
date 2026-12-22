import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { Effect, Schema } from "effect";
import { inflateSync, strFromU8 } from "fflate";

import type { ApiRequest, ApiResponse } from "./_request-stream.js";
import { readBody, runHandler, sendJson, header, decodeMetadata, badRequest } from "./_request-stream.js";
import { execute, row } from "./db.js";
import { devUserId, isDev } from "./env.js";
import { authenticate } from "./workos-user.js";
const indexFile = resolve(process.cwd(), "dist/index.html");
function requestUrl(req: ApiRequest) {
  return new URL(req.url ?? "/", "https://archboard.local");
}

function sendHtml(res: ApiResponse, status: number, html: string) {
  res.statusCode = status;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(html);
}

function shareIdFromRequest(req: ApiRequest) {
  const url = requestUrl(req);
  const shareId = url.pathname.match(/^\/live\/presentation\/([^/]+)\/?$/)?.[1];
  if (shareId) {
    try {
      return decodeURIComponent(shareId);
    } catch {
      return shareId;
    }
  }
  return url.searchParams.get("shareId") ?? "";
}

function wantsJson(req: ApiRequest) {
  return (
    (header(req, "accept") ?? "").includes("application/json") ||
    requestUrl(req).searchParams.get("response") === "json"
  );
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

function handleSettingsGet(req: ApiRequest, res: ApiResponse, projectId: string) {
  return Effect.gen(function* () {
    const auth = isDev ? { userId: devUserId } : yield* authenticate(req);
    const share = yield* row(
      Schema.Struct({ share_id: Schema.String, enabled: Schema.Finite, tools: Schema.Finite }),
      (yield* execute("SELECT share_id, enabled, tools FROM project_live_shares WHERE project_id = ? AND user_id = ?", [
        projectId,
        auth.userId,
      ])).rows[0],
    );
    return sendJson(res, 200, settingsPayload(share));
  }).pipe(Effect.withSpan("presentation.handleSettingsGet"));
}

function handleSettingsPost(req: ApiRequest, res: ApiResponse) {
  return Effect.gen(function* () {
    const auth = isDev ? { userId: devUserId } : yield* authenticate(req);
    let body: { projectId?: unknown; enabled?: unknown; tools?: unknown };
    try {
      const raw = yield* readBody(req);
      if (raw.length > 64 * 1024) {
        return sendJson(res, 413, { ok: false, error: "Settings payload is too large." });
      }
      body = decodeMetadata(JSON.parse(raw.toString("utf8")));
    } catch {
      return sendJson(res, 400, { ok: false, error: "Invalid settings body." });
    }
    const projectId = typeof body.projectId === "string" ? body.projectId : "";
    if (!projectId || typeof body.enabled !== "boolean" || typeof body.tools !== "boolean") {
      return sendJson(res, 400, { ok: false, error: "projectId, enabled, and tools are required." });
    }
    const project = (yield* execute("SELECT id FROM projects WHERE id = ? AND user_id = ?", [projectId, auth.userId]))
      .rows[0];
    if (!project) {
      return sendJson(res, 404, { ok: false, error: "Project not found." });
    }

    const existing = yield* row(
      Schema.Struct({ share_id: Schema.String }),
      (yield* execute("SELECT share_id FROM project_live_shares WHERE project_id = ?", [projectId])).rows[0],
    );
    const shareId = existing?.share_id ?? randomUUID();
    yield* execute(
      `INSERT INTO project_live_shares(project_id, user_id, share_id, enabled, tools, updated_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(project_id) DO UPDATE SET enabled = excluded.enabled, tools = excluded.tools, updated_at = excluded.updated_at`,
      [projectId, auth.userId, shareId, body.enabled ? 1 : 0, body.tools ? 1 : 0, Date.now()],
    );
    return sendJson(res, 200, {
      ok: true as const,
      enabled: body.enabled,
      tools: body.tools,
      sharePath: body.enabled ? publicSharePath(shareId) : "",
    });
  }).pipe(Effect.withSpan("presentation.handleSettingsPost"));
}

function handlePublicPresentation(res: ApiResponse, shareId: string) {
  return Effect.gen(function* () {
    const share = yield* row(
      Schema.Struct({
        enabled: Schema.Finite,
        tools: Schema.Finite,
        name: Schema.String,
        compression_data: Schema.String,
      }),
      (yield* execute(
        `SELECT s.enabled, s.tools, p.name, p.compression_data
    FROM project_live_shares s JOIN projects p ON p.id = s.project_id WHERE s.share_id = ?`,
        [shareId],
      )).rows[0],
    );
    if (share?.enabled !== 1) {
      return sendJson(res, 404, { ok: false, error: "This presentation link is not available." });
    }
    let diagram: { nodes?: unknown; edges?: unknown };
    try {
      diagram = decodeMetadata(JSON.parse(strFromU8(inflateSync(Buffer.from(share.compression_data, "base64")))));
    } catch {
      return sendJson(res, 500, { ok: false, error: "The shared diagram could not be read." });
    }
    if (!Array.isArray(diagram.nodes) || !Array.isArray(diagram.edges)) {
      return sendJson(res, 500, { ok: false, error: "The shared diagram is invalid." });
    }
    return sendJson(res, 200, {
      ok: true,
      name: share.name,
      presentation: share.tools === 1,
      nodes: diagram.nodes,
      edges: diagram.edges,
    });
  }).pipe(Effect.withSpan("presentation.handlePublicPresentation"));
}

function handleHtml(res: ApiResponse) {
  return Effect.gen(function* () {
    const html = yield* Effect.tryPromise({ try: () => readFile(indexFile, "utf8"), catch: badRequest })
      .pipe(Effect.withSpan("presentation.readHtml"))
      .pipe(Effect.catch(() => Effect.succeed(null)));
    if (html !== null) {
      sendHtml(res, 200, html);
    } else {
      sendHtml(
        res,
        500,
        "<!doctype html><html><body><h1>Archboard presentation is unavailable</h1><p>The presentation bundle could not be loaded.</p></body></html>",
      );
    }
  }).pipe(Effect.withSpan("presentation.handleHtml"));
}

export default function handler(req: ApiRequest, res: ApiResponse) {
  return runHandler(
    res,
    Effect.gen(function* () {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Accept");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Max-Age", "86400");
      if (req.method === "OPTIONS") {
        res.statusCode = 204;
        res.end();
        return;
      }

      if (req.method === "GET") {
        const projectId = requestUrl(req).searchParams.get("projectId");
        if (projectId) {
          return yield* handleSettingsGet(req, res, projectId);
        }
        const shareId = shareIdFromRequest(req);
        if (!shareId) {
          return sendJson(res, 400, { ok: false, error: "A share id is required." });
        }
        if (wantsJson(req)) {
          return yield* handlePublicPresentation(res, shareId);
        }
        return yield* handleHtml(res);
      }
      if (req.method === "POST") {
        return yield* handleSettingsPost(req, res);
      }
      res.setHeader("Allow", "GET, POST, OPTIONS");
      return sendJson(res, 405, { ok: false, error: "Method not allowed." });
    }).pipe(Effect.withSpan("presentation.handle")),
  );
}
