import { createHash } from "node:crypto";

import { Effect, Schema } from "effect";

import { remoteProjectSchema } from "../src/lib/projectContract.js";
import type { RemoteProject } from "../src/lib/projectContract.js";
import type { ApiRequest, ApiResponse } from "./_request-stream.js";
import { RequestError, readBody, runHandler, sendJson, decodeMetadata, badRequest } from "./_request-stream.js";
import { authenticate } from "./workos-user.js";
export type { ApiRequest, ApiResponse } from "./_request-stream.js";
import { handleSkills } from "./_skills.js";
import { execute, projectCount, rows } from "./db.js";
import { devUserEmail, devUserId, isDev } from "./env.js";
const projectRowSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  created_at: Schema.Finite,
  updated_at: Schema.Finite,
  presentation: Schema.Finite,
  node_count: Schema.Finite,
  compression_data: Schema.String,
  compression_original_size: Schema.Finite,
  workspace_id: Schema.NullOr(Schema.String),
});
const FREE_PROJECT_LIMIT = 25;
const projectLimit = isDev ? Number.POSITIVE_INFINITY : FREE_PROJECT_LIMIT;
const PROJECT_NOT_FOUND = { ok: false, error: "Project not found." };
function rowToProject(row: typeof projectRowSchema.Type): RemoteProject {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    presentation: row.presentation === 1,
    nodeCount: row.node_count,
    compression: { codec: "deflate", data: row.compression_data, originalSize: row.compression_original_size },
    workspaceId: row.workspace_id ?? null,
  };
}

function listProjects(userId: string) {
  return Effect.gen(function* () {
    const result = yield* execute(`SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC`, [userId]);
    return (yield* rows(projectRowSchema, result.rows)).map(rowToProject);
  }).pipe(Effect.withSpan("projects.list"));
}

const decodeProject = Schema.decodeUnknownSync(remoteProjectSchema);

export default function handler(req: ApiRequest, res: ApiResponse) {
  return runHandler(
    res,
    Effect.gen(function* () {
      const requestUrl = new URL(req.url ?? "/api/projects", "http://localhost");
      if (requestUrl.pathname === "/api/skills" || requestUrl.searchParams.get("resource") === "skills") {
        return yield* handleSkills(req, res, authenticate);
      }

      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
      if (req.method === "OPTIONS") {
        res.statusCode = 204;
        res.end();
        return;
      }

      const auth = isDev ? { userId: devUserId, email: devUserEmail } : yield* authenticate(req);
      const [pathname = ""] = (req.url ?? "").split("?");
      const profileMatch = pathname.match(/^\/([a-f0-9]{32})\/profile\/?$/);
      if (profileMatch && req.method === "GET") {
        const hash = profileMatch[1];

        const email = auth.email?.trim().toLowerCase() ?? "";
        if (!email || createHash("md5").update(email).digest("hex") !== hash) {
          return sendJson(res, 403, { ok: false, error: "Profile hash does not belong to the authenticated user." });
        }
        const count = yield* projectCount(auth.userId);
        return sendJson(res, 200, {
          ok: true,
          profile: {
            id: auth.userId,
            name: email.split("@")[0],
            email,
            projectCount: count,
            projectLimit,
            profileUrl: `/${hash}`,
            profileApiUrl: `/${hash}/profile`,
          },
        });
      }
      if (req.method === "GET") {
        const count = yield* projectCount(auth.userId);
        return sendJson(res, 200, {
          ok: true,
          limit: projectLimit,
          count,
          projects: yield* listProjects(auth.userId),
        });
      }

      if (req.method === "POST") {
        const raw = yield* readBody(req);
        if (raw.length > 6 * 1024 * 1024) {
          return sendJson(res, 413, { ok: false, error: "Project payload is too large." });
        }
        const source = yield* Effect.try({
          try: () => decodeProject(JSON.parse(raw.toString("utf8"))),
          catch: badRequest,
        });
        if (Buffer.byteLength(source.compression.data, "utf8") > 5 * 1024 * 1024) {
          return yield* new RequestError({ status: 400, message: "Compressed project exceeds 5 MB." });
        }
        const project = {
          ...source,
          name: source.name.slice(0, 160),
          presentation: source.presentation ?? false,
          workspaceId: source.workspaceId ?? null,
        };
        const existing = (yield* execute("SELECT user_id FROM projects WHERE id = ?", [project.id])).rows[0];
        if (existing && existing.user_id !== auth.userId) {
          return sendJson(res, 404, PROJECT_NOT_FOUND);
        }
        const count = yield* projectCount(auth.userId);

        if (!existing && count >= projectLimit) {
          return sendJson(res, 403, {
            ok: false,
            error: `Free accounts are limited to ${FREE_PROJECT_LIMIT} projects.`,
            limit: projectLimit,
            count,
          });
        }
        const saved = yield* execute(
          `INSERT INTO projects(id,user_id,name,created_at,updated_at,presentation,node_count,compression_codec,compression_data,compression_original_size,workspace_id)
        VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,updated_at=excluded.updated_at,presentation=excluded.presentation,node_count=excluded.node_count,
         compression_codec=excluded.compression_codec,compression_data=excluded.compression_data,compression_original_size=excluded.compression_original_size,workspace_id=excluded.workspace_id
        WHERE projects.user_id = excluded.user_id AND projects.updated_at <= excluded.updated_at`,
          [
            project.id,
            auth.userId,
            project.name,
            project.createdAt,
            project.updatedAt,
            project.presentation ? 1 : 0,
            project.nodeCount,
            project.compression.codec,
            project.compression.data,
            project.compression.originalSize,
            project.workspaceId ?? null,
          ],
        );
        if (saved.rowsAffected === 0) {
          const current = (yield* execute("SELECT user_id FROM projects WHERE id = ?", [project.id])).rows[0];
          if (current?.user_id === auth.userId) {
            return sendJson(res, 409, {
              ok: false,
              error: "A newer project revision is already saved. Reload before saving.",
            });
          }
          return sendJson(res, 404, PROJECT_NOT_FOUND);
        }
        return sendJson(res, 200, { ok: true, project });
      }

      if (req.method === "DELETE") {
        const raw = yield* readBody(req);
        const value = raw.length ? decodeMetadata(JSON.parse(raw.toString("utf8"))) : {};
        const ids = Array.isArray(value.ids) ? value.ids.filter((id): id is string => typeof id === "string") : [];
        if (!ids.length) {
          return sendJson(res, 400, { ok: false, error: "Project ids are required." });
        }
        for (const id of ids) {
          yield* execute("DELETE FROM projects WHERE id = ? AND user_id = ?", [id, auth.userId]);
        }
        return sendJson(res, 200, { ok: true, deleted: ids.length });
      }

      return sendJson(res, 405, { ok: false, error: "Method not allowed." });
    }).pipe(Effect.withSpan("projects.handle")),
  );
}
