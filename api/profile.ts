import { createHash } from "node:crypto";

import { Effect, Schema } from "effect";

import type { ApiRequest, ApiResponse } from "./_request-stream.js";
import { runHandler, sendJson, header } from "./_request-stream.js";
import { getOrCreateAuthToken } from "./auth-tokens.js";
import { execute, row } from "./db.js";
import { devProfileHash, devUserEmail, devUserId, isDev, workosApiBaseUrl } from "./env.js";
import { verifyUser, resolveWorkOSUserEmail } from "./workos-user.js";
const FREE_PROJECT_LIMIT = 25;
const projectLimit = isDev ? Number.POSITIVE_INFINITY : FREE_PROJECT_LIMIT;
function resolveEmail(userId: string, baseUrl: string) {
  return Effect.gen(function* () {
    const stored = yield* row(
      Schema.Struct({ email: Schema.optional(Schema.Unknown) }),
      (yield* execute("SELECT email FROM users WHERE id = ?", [userId])).rows[0],
    );
    const storedEmail = normalizedEmail(stored?.email);
    if (storedEmail) {
      return storedEmail;
    }

    return (yield* resolveWorkOSUserEmail(baseUrl, userId)) ?? "";
  }).pipe(Effect.withSpan("profile.resolveEmail"));
}

function normalizedEmail(value: unknown) {
  if (typeof value !== "string") {
    return "";
  }
  const email = value.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

function profileHashFor(email: string) {
  return createHash("md5").update(email).digest("hex");
}

export default function handler(req: ApiRequest, res: ApiResponse) {
  return runHandler(
    res,
    Effect.gen(function* () {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Archboard-Email");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
      if (req.method === "OPTIONS") {
        res.statusCode = 204;
        res.end();
        return;
      }
      if (req.method !== "GET" && req.method !== "POST" && req.method !== "DELETE") {
        return sendJson(res, 405, { ok: false, error: "Method not allowed." });
      }

      if (isDev) {
        const now = Date.now();
        yield* execute(
          `INSERT INTO users(id, email, created_at, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET email=excluded.email, updated_at=excluded.updated_at`,
          [devUserId, devUserEmail, now, now],
        );
        const authToken = yield* getOrCreateAuthToken(devUserId, devUserEmail);
        const countRow = (yield* row(
          Schema.Struct({ count: Schema.Finite }),
          (yield* execute("SELECT COUNT(*) AS count FROM projects WHERE user_id = ?", [devUserId])).rows[0],
        )) ?? { count: 0 };

        if (req.method === "POST") {
          return sendJson(res, 200, { ok: true, authToken });
        }
        if (req.method === "DELETE") {
          const result = yield* execute("DELETE FROM user_auth_tokens WHERE user_id = ?", [devUserId]);
          return sendJson(res, 200, { ok: true, deleted: result.rowsAffected > 0 });
        }
        return sendJson(res, 200, {
          ok: true,
          profile: {
            id: devUserId,
            name: "dev",
            email: devUserEmail,
            authToken,
            projectCount: countRow.count,
            projectLimit,
            profileUrl: `/${devProfileHash}`,
            profileApiUrl: `/${devProfileHash}/profile`,
          },
        });
      }

      const baseUrl = workosApiBaseUrl;
      const { userId } = yield* verifyUser(req);
      const [pathname = ""] = (req.url ?? "").split("?");
      const requestUrl = new URL(req.url ?? "", "http://localhost");
      const routeHash =
        requestUrl.searchParams.get("profileHash") ?? pathname.match(/^\/([a-f0-9]{32})\/profile\/?$/)?.[1];
      if (!routeHash || !/^[a-f0-9]{32}$/.test(routeHash)) {
        return sendJson(res, 403, { ok: false, error: "A valid profile hash is required." });
      }

      const existingToken = yield* row(
        Schema.Struct({ token: Schema.optional(Schema.Unknown) }),
        (yield* execute("SELECT token FROM user_auth_tokens WHERE user_id = ?", [userId])).rows[0],
      );
      const authToken = typeof existingToken?.token === "string" && existingToken.token ? existingToken.token : null;

      const storedRow = yield* row(
        Schema.Struct({ email: Schema.optional(Schema.Unknown) }),
        (yield* execute("SELECT email FROM users WHERE id = ?", [userId])).rows[0],
      );
      const storedEmail = normalizedEmail(storedRow?.email);
      const sessionEmail = normalizedEmail(header(req, "x-archboard-email"));
      const sessionEmailMatchesRoute = sessionEmail !== "" && profileHashFor(sessionEmail) === routeHash;
      if (storedEmail && profileHashFor(storedEmail) !== routeHash) {
        return sendJson(res, 403, { ok: false, error: "Profile hash does not belong to the authenticated user." });
      }
      if (sessionEmail && !sessionEmailMatchesRoute) {
        return sendJson(res, 403, { ok: false, error: "Session email does not match the profile hash." });
      }

      if (req.method === "POST") {
        let email = storedEmail;
        let workosEmail = "";
        if (!email) {
          workosEmail = yield* resolveEmail(userId, baseUrl);
          if (workosEmail && profileHashFor(workosEmail) === routeHash) {
            email = workosEmail;
          }
        }
        if (!email) {
          return sendJson(res, 422, {
            ok: false,
            error: "Could not determine a valid email for this profile. Sign in again.",
          });
        }
        if (!storedEmail && workosEmail === email) {
          yield* execute(
            `INSERT INTO users(id, email, created_at, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET email=excluded.email, updated_at=excluded.updated_at`,
            [userId, email, Date.now(), Date.now()],
          );
        }
        const createdToken = yield* getOrCreateAuthToken(userId, email);
        return sendJson(res, 200, { ok: true, authToken: createdToken });
      }

      if (req.method === "DELETE") {
        const result = yield* execute("DELETE FROM user_auth_tokens WHERE user_id = ?", [userId]);
        return sendJson(res, 200, { ok: true, deleted: result.rowsAffected > 0 });
      }

      const countRow = (yield* row(
        Schema.Struct({ count: Schema.Finite }),
        (yield* execute("SELECT COUNT(*) AS count FROM projects WHERE user_id = ?", [userId])).rows[0],
      )) ?? { count: 0 };
      let workosEmail = "";
      if (!storedEmail) {
        workosEmail = yield* resolveEmail(userId, baseUrl);
        if (workosEmail && profileHashFor(workosEmail) !== routeHash) {
          return sendJson(res, 403, { ok: false, error: "Profile hash does not belong to the authenticated user." });
        }
      }
      let profileEmail = storedEmail;
      if (workosEmail) {
        profileEmail = workosEmail;
      }
      if (workosEmail) {
        yield* execute(
          `INSERT INTO users(id, email, created_at, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET email=excluded.email, updated_at=excluded.updated_at`,
          [userId, profileEmail, Date.now(), Date.now()],
        );
      }
      return sendJson(res, 200, {
        ok: true,
        profile: {
          id: userId,
          name: profileEmail ? profileEmail.split("@")[0] : "",
          email: profileEmail,
          authToken,
          projectCount: countRow.count,
          projectLimit,
          profileUrl: `/${routeHash}`,
          profileApiUrl: `/${routeHash}/profile`,
        },
      });
    }).pipe(Effect.withSpan("profile.handle")),
  );
}
