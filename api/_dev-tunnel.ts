import { Effect, Schema } from "effect";

import {
  DEFAULT_LOCAL_TUNNEL_CONFIG,
  extractRequestHostname,
  isTunnelRequestHostname,
  localTunnelConfigSchema,
  normalizeTunnelBaseUrl,
} from "../src/features/collaboration/tunnelConfig.js";
import type { LocalTunnelConfig } from "../src/features/collaboration/tunnelConfig.js";
import { isDev } from "./_env.js";
import type { ApiRequest, ApiResponse } from "./_request-stream.js";
import { badRequest, readBody, runHandler, sendJson } from "./_request-stream.js";

const decodeConfig = Schema.decodeUnknownSync(localTunnelConfigSchema);

let currentConfig: LocalTunnelConfig = { ...DEFAULT_LOCAL_TUNNEL_CONFIG };

export function getDevTunnelConfig(): LocalTunnelConfig {
  return currentConfig;
}

export function isGuestTunnelRequest(req: {
  headers: {
    host?: string | Array<string> | undefined;
    "x-forwarded-host"?: string | Array<string> | undefined;
  };
}): boolean {
  if (!isDev) {
    return false;
  }
  const hostname = extractRequestHostname(req.headers);
  return isTunnelRequestHostname(hostname, currentConfig);
}

export default function handler(req: ApiRequest, res: ApiResponse) {
  return runHandler(
    res,
    Effect.gen(function* () {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
      if (req.method === "OPTIONS") {
        res.statusCode = 204;
        res.end();
        return;
      }

      if (!isDev) {
        return sendJson(res, 404, { ok: false, error: "Not available in production." });
      }

      const isGuest = isGuestTunnelRequest(req);

      if (req.method === "GET") {
        return sendJson(res, 200, { ok: true, config: currentConfig, isGuest });
      }

      if (isGuest) {
        return sendJson(res, 403, { ok: false, error: "Only the local host can change tunnel settings." });
      }

      if (req.method === "POST" || req.method === "PUT") {
        const raw = yield* readBody(req);
        if (raw.length > 16 * 1024) {
          return sendJson(res, 413, { ok: false, error: "Request payload is too large." });
        }
        const parsed = yield* Effect.try({
          try: () => decodeConfig(JSON.parse(raw.toString("utf8"))),
          catch: badRequest,
        });
        const publicUrl = parsed.publicUrl.trim() ? normalizeTunnelBaseUrl(parsed.publicUrl) : "";
        if (parsed.publicUrl.trim() && !publicUrl) {
          return sendJson(res, 400, { ok: false, error: "Enter a valid HTTP or HTTPS tunnel URL." });
        }
        const sharedProjectId = parsed.sharedProjectId?.trim() || null;
        if (parsed.enabled && !sharedProjectId) {
          return sendJson(res, 400, { ok: false, error: "Select a project to share over the tunnel." });
        }
        currentConfig = {
          enabled: parsed.enabled,
          provider: parsed.provider,
          publicUrl,
          sharedProjectId,
        };
        return sendJson(res, 200, { ok: true, config: currentConfig, isGuest: false });
      }

      res.setHeader("Allow", "GET, POST, PUT, OPTIONS");
      return sendJson(res, 405, { ok: false, error: "Method not allowed." });
    }).pipe(Effect.withSpan("devTunnel.handle")),
  );
}
