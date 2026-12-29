import { describe, expect, it } from "vite-plus/test";

import { extractClientIp, resolveDevIdentity } from "../../../../api/collaboration/dev-ws-server";
import {
  COSMOS_OBJECT_NAMES,
  cosmosNameForSeed,
  normalizeIpAddress,
} from "../../../../src/features/collaboration/cosmosNames";
import {
  buildTunnelProjectUrl,
  evaluateTunnelAccess,
  extractRequestHostname,
  isRemoteBrowserHost,
  isTunnelRequestHostname,
  normalizeTunnelBaseUrl,
} from "../../../../src/features/collaboration/tunnelConfig";

describe("cosmosNames", () => {
  it("normalizes forwarded and IPv6-mapped IP addresses", () => {
    expect(normalizeIpAddress("203.0.113.9, 10.0.0.1")).toBe("203.0.113.9");
    expect(normalizeIpAddress("::ffff:192.168.1.10")).toBe("192.168.1.10");
    expect(normalizeIpAddress("::1")).toBe("127.0.0.1");
    expect(normalizeIpAddress("[2001:db8::1]")).toBe("2001:db8::1");
    expect(normalizeIpAddress("")).toBe("127.0.0.1");
  });

  it("assigns deterministic cosmos object names per seed", () => {
    const first = cosmosNameForSeed("ip-abc123");
    const second = cosmosNameForSeed("ip-abc123");
    expect(first).toBe(second);
    expect(COSMOS_OBJECT_NAMES).toContain(first);
  });
});

describe("dev collaborator identity", () => {
  it("prefers tunnel proxy headers for client IP", () => {
    expect(
      extractClientIp({
        headers: {
          "cf-connecting-ip": "198.51.100.4",
          "x-forwarded-for": "203.0.113.9, 10.0.0.1",
        },
        socket: { remoteAddress: "127.0.0.1" },
      }),
    ).toBe("198.51.100.4");

    expect(
      extractClientIp({
        headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.1" },
        socket: { remoteAddress: "127.0.0.1" },
      }),
    ).toBe("203.0.113.9");

    expect(
      extractClientIp({
        headers: {},
        socket: { remoteAddress: "::ffff:10.0.0.2" },
      }),
    ).toBe("10.0.0.2");
  });

  it("hashes IPs into anonymous user IDs with cosmos object names", () => {
    const alice = resolveDevIdentity("203.0.113.9");
    const bob = resolveDevIdentity("198.51.100.4");
    expect(alice.userId).toMatch(/^ip-[a-f0-9]{12}$/);
    expect(alice.userId).not.toContain("203.0.113.9");
    expect(alice.email).toBe("");
    expect(COSMOS_OBJECT_NAMES).toContain(alice.name);
    expect(alice.userId).not.toBe(bob.userId);
    expect(resolveDevIdentity("::ffff:203.0.113.9")).toEqual(alice);
  });
});

describe("tunnelConfig", () => {
  it("normalizes tunnel base URLs and builds project links", () => {
    expect(normalizeTunnelBaseUrl("https://demo.ngrok-free.app/")).toBe("https://demo.ngrok-free.app");
    expect(normalizeTunnelBaseUrl("demo.trycloudflare.com")).toBe("https://demo.trycloudflare.com");
    expect(normalizeTunnelBaseUrl("ftp://invalid.example.com")).toBe("");
    expect(buildTunnelProjectUrl("https://demo.ngrok-free.app/", "proj 1")).toBe(
      "https://demo.ngrok-free.app/project/proj%201",
    );
  });

  it("detects remote tunnel browser hostnames", () => {
    expect(isRemoteBrowserHost("localhost")).toBe(false);
    expect(isRemoteBrowserHost("127.0.0.1")).toBe(false);
    expect(isRemoteBrowserHost("::1")).toBe(false);
    expect(isRemoteBrowserHost("abc.ngrok-free.app")).toBe(true);
    expect(isRemoteBrowserHost("abc.trycloudflare.com")).toBe(true);
    expect(isRemoteBrowserHost("laptop.tailnet.ts.net")).toBe(true);
  });

  it("extracts request hostname preferring x-forwarded-host", () => {
    expect(
      extractRequestHostname({
        "x-forwarded-host": "demo.ngrok-free.app:443, proxy.local",
        host: "localhost:5173",
      }),
    ).toBe("demo.ngrok-free.app");
    expect(extractRequestHostname({ host: "localhost:5173" })).toBe("localhost");
    expect(extractRequestHostname({ host: "[::1]:5173" })).toBe("[::1]");
  });

  it("restricts tunnel requests strictly to the configured shared project", () => {
    const activeConfig = {
      enabled: true,
      provider: "ngrok" as const,
      publicUrl: "https://demo.ngrok-free.app",
      sharedProjectId: "proj-shared",
    };
    const disabledConfig = { ...activeConfig, enabled: false };

    expect(isTunnelRequestHostname("localhost", activeConfig)).toBe(false);
    expect(isTunnelRequestHostname("demo.ngrok-free.app", activeConfig)).toBe(true);

    // Local host always allowed
    expect(
      evaluateTunnelAccess({ hostname: "localhost", method: "GET", url: "/api/projects", config: activeConfig }),
    ).toEqual({ kind: "allow" });

    // Disabled tunnel blocks non-asset requests
    expect(
      evaluateTunnelAccess({
        hostname: "demo.ngrok-free.app",
        method: "GET",
        url: "/project/proj-shared",
        config: disabledConfig,
      }),
    ).toMatchObject({ kind: "deny", status: 403 });

    // Root redirects straight into the shared project
    expect(
      evaluateTunnelAccess({ hostname: "demo.ngrok-free.app", method: "GET", url: "/", config: activeConfig }),
    ).toEqual({ kind: "redirect", location: "/project/proj-shared" });

    // Shared project page & API allowed
    expect(
      evaluateTunnelAccess({
        hostname: "demo.ngrok-free.app",
        method: "GET",
        url: "/project/proj-shared",
        config: activeConfig,
      }),
    ).toEqual({ kind: "allow" });
    expect(
      evaluateTunnelAccess({
        hostname: "demo.ngrok-free.app",
        method: "GET",
        url: "/api/projects?projectId=proj-shared",
        config: activeConfig,
      }),
    ).toEqual({ kind: "allow" });
    expect(
      evaluateTunnelAccess({
        hostname: "demo.ngrok-free.app",
        method: "GET",
        url: "/api/collab/ws?projectId=proj-shared",
        config: activeConfig,
      }),
    ).toEqual({ kind: "allow" });
    expect(
      evaluateTunnelAccess({
        hostname: "demo.ngrok-free.app",
        method: "GET",
        url: "/@vite/client",
        config: activeConfig,
      }),
    ).toEqual({ kind: "allow" });

    // Other projects, project listing, host config, and sensitive APIs blocked
    expect(
      evaluateTunnelAccess({
        hostname: "demo.ngrok-free.app",
        method: "GET",
        url: "/project/other-proj",
        config: activeConfig,
      }),
    ).toMatchObject({ kind: "deny", status: 403 });
    expect(
      evaluateTunnelAccess({
        hostname: "demo.ngrok-free.app",
        method: "GET",
        url: "/api/projects",
        config: activeConfig,
      }),
    ).toMatchObject({ kind: "deny", status: 403 });
    expect(
      evaluateTunnelAccess({
        hostname: "demo.ngrok-free.app",
        method: "GET",
        url: "/api/projects?projectId=other-proj",
        config: activeConfig,
      }),
    ).toMatchObject({ kind: "deny", status: 403 });
    expect(
      evaluateTunnelAccess({
        hostname: "demo.ngrok-free.app",
        method: "GET",
        url: "/api/collab/ws?projectId=other-proj",
        config: activeConfig,
      }),
    ).toMatchObject({ kind: "deny", status: 403 });
    expect(
      evaluateTunnelAccess({
        hostname: "demo.ngrok-free.app",
        method: "POST",
        url: "/api/dev-tunnel",
        config: activeConfig,
      }),
    ).toMatchObject({ kind: "deny", status: 403 });
    expect(
      evaluateTunnelAccess({
        hostname: "demo.ngrok-free.app",
        method: "GET",
        url: "/api/profile",
        config: activeConfig,
      }),
    ).toMatchObject({ kind: "deny", status: 403 });
    expect(
      evaluateTunnelAccess({
        hostname: "demo.ngrok-free.app",
        method: "GET",
        url: "/api/workspaces",
        config: activeConfig,
      }),
    ).toMatchObject({ kind: "deny", status: 403 });
    expect(
      evaluateTunnelAccess({
        hostname: "demo.ngrok-free.app",
        method: "GET",
        url: "/settings",
        config: activeConfig,
      }),
    ).toMatchObject({ kind: "deny", status: 403 });
  });
});
