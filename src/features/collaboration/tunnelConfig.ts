import { Data, Effect, Schema } from "effect";

export const tunnelProviderSchema = Schema.Literals(["ngrok", "cloudflare", "tailscale", "custom"]);
export type TunnelProvider = typeof tunnelProviderSchema.Type;

export const localTunnelConfigSchema = Schema.Struct({
  enabled: Schema.Boolean,
  provider: tunnelProviderSchema,
  publicUrl: Schema.String,
  sharedProjectId: Schema.NullOr(Schema.String),
});
export type LocalTunnelConfig = typeof localTunnelConfigSchema.Type;

export const DEFAULT_LOCAL_TUNNEL_CONFIG: LocalTunnelConfig = {
  enabled: false,
  provider: "ngrok",
  publicUrl: "",
  sharedProjectId: null,
};

export type TunnelProviderMeta = {
  id: TunnelProvider;
  label: string;
  placeholder: string;
  command: (port: string) => string;
  hint: string;
};

export const DEFAULT_TUNNEL_PROVIDER_META: TunnelProviderMeta = {
  id: "ngrok",
  label: "ngrok",
  placeholder: "https://your-name.ngrok-free.app",
  command: (port) => `ngrok http ${port}`,
  hint: "Run ngrok against your local dev port, then paste the forwarding URL below.",
};

export const TUNNEL_PROVIDERS: ReadonlyArray<TunnelProviderMeta> = [
  DEFAULT_TUNNEL_PROVIDER_META,
  {
    id: "cloudflare",
    label: "Cloudflare",
    placeholder: "https://your-tunnel.trycloudflare.com",
    command: (port) => `cloudflared tunnel --url http://localhost:${port}`,
    hint: "Start a quick Cloudflare Tunnel and paste the trycloudflare.com URL below.",
  },
  {
    id: "tailscale",
    label: "Tailscale",
    placeholder: "https://your-machine.tailnet.ts.net",
    command: (port) => `tailscale serve ${port}`,
    hint: "Share privately on your tailnet with serve, or use `tailscale funnel` for public links.",
  },
  {
    id: "custom",
    label: "Custom",
    placeholder: "https://your-domain.example.com",
    command: (port) => `http://localhost:${port}`,
    hint: "Enter any HTTPS or HTTP base URL that forwards to this local server.",
  },
];

export class TunnelConfigError extends Data.TaggedError("TunnelConfigError")<{
  readonly message: string;
}> {}

export type LocalTunnelConfigResponse = {
  config: LocalTunnelConfig;
  isGuest: boolean;
};

const decodeTunnelConfig = Schema.decodeUnknownSync(
  Schema.Struct({
    ok: Schema.Literal(true),
    config: localTunnelConfigSchema,
    isGuest: Schema.optional(Schema.Boolean),
  }),
);

export function normalizeTunnelBaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return "";
  }
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

export function buildTunnelProjectUrl(baseUrl: string, projectId: string): string {
  const normalized = normalizeTunnelBaseUrl(baseUrl);
  const path = `/project/${encodeURIComponent(projectId)}`;
  return normalized ? `${normalized}${path}` : path;
}

export function isRemoteBrowserHost(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  if (!normalized) {
    return false;
  }
  return (
    normalized !== "localhost" &&
    normalized !== "127.0.0.1" &&
    normalized !== "::1" &&
    normalized !== "[::1]" &&
    !normalized.endsWith(".localhost")
  );
}

export function extractRequestHostname(headers: {
  host?: string | Array<string> | undefined;
  "x-forwarded-host"?: string | Array<string> | undefined;
}): string {
  const forwarded = headers["x-forwarded-host"];
  const rawForwarded = typeof forwarded === "string" ? forwarded : Array.isArray(forwarded) ? (forwarded[0] ?? "") : "";
  const host = headers.host;
  const rawHost = typeof host === "string" ? host : Array.isArray(host) ? (host[0] ?? "") : "";
  const first = (rawForwarded || rawHost).split(",")[0]?.trim() ?? "";
  if (!first) {
    return "";
  }
  if (first.startsWith("[")) {
    const closeBracket = first.indexOf("]");
    return closeBracket >= 0 ? first.slice(0, closeBracket + 1).toLowerCase() : first.toLowerCase();
  }
  return first.split(":")[0]?.toLowerCase() ?? "";
}

export function extractUrlHostname(rawUrl: string): string {
  const normalized = normalizeTunnelBaseUrl(rawUrl);
  if (!normalized) {
    return "";
  }
  try {
    return new URL(normalized).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function isTunnelRequestHostname(hostname: string, config: LocalTunnelConfig): boolean {
  const normalized = hostname.trim().toLowerCase();
  if (!normalized) {
    return false;
  }
  const tunnelHost = extractUrlHostname(config.publicUrl);
  if (tunnelHost && normalized === tunnelHost) {
    return true;
  }
  return isRemoteBrowserHost(normalized);
}

const STATIC_ASSET_PREFIXES = [
  "/@vite/",
  "/@fs/",
  "/@id/",
  "/@react-refresh",
  "/node_modules/",
  "/src/",
  "/assets/",
  "/skills/",
  "/fonts/",
];
const STATIC_ASSET_EXTENSIONS =
  /\.(?:js|mjs|cjs|ts|tsx|jsx|css|map|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf|json|md)$/i;

function isStaticAssetPath(pathname: string): boolean {
  if (pathname === "/favicon.ico" || pathname === "/favicon.svg" || pathname === "/robots.txt") {
    return true;
  }
  if (STATIC_ASSET_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return true;
  }
  return !pathname.startsWith("/api/") && STATIC_ASSET_EXTENSIONS.test(pathname);
}

function safeDecodeSegment(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export type TunnelAccessDecision =
  | { readonly kind: "allow" }
  | { readonly kind: "redirect"; readonly location: string }
  | { readonly kind: "deny"; readonly status: number; readonly error: string };

export function evaluateTunnelAccess(input: {
  hostname: string;
  method: string;
  url: string;
  config: LocalTunnelConfig;
}): TunnelAccessDecision {
  const { hostname, method, url, config } = input;
  if (!isTunnelRequestHostname(hostname, config)) {
    return { kind: "allow" };
  }

  const parsed = new URL(url || "/", "http://localhost");
  const pathname = parsed.pathname;
  const upperMethod = method.toUpperCase();

  if (isStaticAssetPath(pathname)) {
    return { kind: "allow" };
  }

  if (!config.enabled || !config.sharedProjectId) {
    return { kind: "deny", status: 403, error: "This tunnel is not currently sharing a project." };
  }

  const sharedId = config.sharedProjectId;
  const sharedPath = `/project/${encodeURIComponent(sharedId)}`;

  if (pathname === "/api/dev-tunnel") {
    if (upperMethod === "GET" || upperMethod === "OPTIONS") {
      return { kind: "allow" };
    }
    return { kind: "deny", status: 403, error: "Only the local host can change tunnel settings." };
  }

  if (pathname === "/api/fonts") {
    return upperMethod === "GET" || upperMethod === "OPTIONS"
      ? { kind: "allow" }
      : { kind: "deny", status: 405, error: "Method not allowed." };
  }

  if (pathname === "/api/collab/ws") {
    const requestedProjectId = parsed.searchParams.get("projectId")?.trim() ?? "";
    if (requestedProjectId === sharedId) {
      return { kind: "allow" };
    }
    return { kind: "deny", status: 403, error: "Access restricted to the shared project." };
  }

  if (pathname === "/api/projects") {
    if (upperMethod === "OPTIONS") {
      return { kind: "allow" };
    }
    if (upperMethod === "GET") {
      const requestedProjectId = parsed.searchParams.get("projectId")?.trim() ?? "";
      if (requestedProjectId === sharedId) {
        return { kind: "allow" };
      }
      return { kind: "deny", status: 403, error: "Access restricted to the shared project." };
    }
    if (upperMethod === "POST") {
      // Body project.id is checked inside api/_projects.ts before writing.
      return { kind: "allow" };
    }
    return { kind: "deny", status: 403, error: "Only the shared project can be accessed over this tunnel." };
  }

  if (
    pathname.startsWith("/api/") ||
    pathname === "/view-archboard-dig" ||
    pathname === "/view-archboard-dig/" ||
    pathname.startsWith("/__archboard/") ||
    /^\/[a-f0-9]{32}\/(?:profile|live)\//.test(pathname) ||
    pathname.startsWith("/live/presentation/")
  ) {
    return { kind: "deny", status: 403, error: "Access restricted to the shared project." };
  }

  if (pathname === "/" || pathname === "/projects" || pathname === "/projects/") {
    return { kind: "redirect", location: sharedPath };
  }

  const projectMatch = pathname.match(/^\/project\/([^/]+)\/?$/);
  if (projectMatch?.[1] && safeDecodeSegment(projectMatch[1]) === sharedId) {
    return { kind: "allow" };
  }

  return { kind: "deny", status: 403, error: "Access restricted to the shared project." };
}

export function getLocalTunnelConfig(): Effect.Effect<LocalTunnelConfigResponse, TunnelConfigError> {
  return Effect.gen(function* () {
    const response = yield* Effect.tryPromise({
      try: () => fetch("/api/dev-tunnel", { method: "GET", headers: { Accept: "application/json" } }),
      catch: () => new TunnelConfigError({ message: "Could not reach local tunnel configuration." }),
    });
    if (!response.ok) {
      return yield* new TunnelConfigError({ message: "Could not load tunnel configuration." });
    }
    const payload: unknown = yield* Effect.tryPromise({
      try: () => response.json(),
      catch: () => new TunnelConfigError({ message: "Invalid tunnel configuration response." }),
    });
    return yield* Effect.try({
      try: () => {
        const decoded = decodeTunnelConfig(payload);
        return { config: decoded.config, isGuest: decoded.isGuest ?? false };
      },
      catch: () => new TunnelConfigError({ message: "Unexpected tunnel configuration format." }),
    });
  }).pipe(Effect.withSpan("tunnel.getConfig"));
}

export function saveLocalTunnelConfig(
  config: LocalTunnelConfig,
): Effect.Effect<LocalTunnelConfigResponse, TunnelConfigError> {
  return Effect.gen(function* () {
    const response = yield* Effect.tryPromise({
      try: () =>
        fetch("/api/dev-tunnel", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(config),
        }),
      catch: () => new TunnelConfigError({ message: "Could not save tunnel configuration." }),
    });
    if (!response.ok) {
      return yield* new TunnelConfigError({ message: "Could not save tunnel configuration." });
    }
    const payload: unknown = yield* Effect.tryPromise({
      try: () => response.json(),
      catch: () => new TunnelConfigError({ message: "Invalid tunnel configuration response." }),
    });
    return yield* Effect.try({
      try: () => {
        const decoded = decodeTunnelConfig(payload);
        return { config: decoded.config, isGuest: decoded.isGuest ?? false };
      },
      catch: () => new TunnelConfigError({ message: "Unexpected tunnel configuration format." }),
    });
  }).pipe(Effect.withSpan("tunnel.saveConfig"));
}
