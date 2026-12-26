import { Effect } from "effect";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { confirmLiveShareSettings, listRemoteProjects } from "../../../../src/features/projects/project-api";
import { logger } from "../../../../src/lib/logger";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("remote project response validation", () => {
  it("uses confirmed settings after a failed attempt to disable public access", async () => {
    const settings = { enabled: true, tools: false, sharePath: "/live/presentation/example" };
    const fetch = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(Response.json(settings));
    vi.stubGlobal("fetch", fetch);
    const result = await Effect.runPromise(confirmLiveShareSettings(async () => "token", "p", false, false));
    expect(result.settings).toEqual(settings);
    expect(result.warning).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("never confirms a disable when both the write and readback fail", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(Effect.runPromise(confirmLiveShareSettings(async () => "token", "p", false, false))).rejects.toThrow();
  });

  it("accepts the development server's JSON null for an unlimited project limit", async () => {
    vi.spyOn(logger, "debug").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ ok: true, limit: null, count: 0, projects: [] }), { status: 200 }),
        ),
    );
    expect(await Effect.runPromise(listRemoteProjects(async () => "test-token"))).toMatchObject({
      limit: null,
      projects: [],
    });
  });
  it("rejects malformed project data instead of trusting a generic assertion", async () => {
    vi.spyOn(logger, "debug").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ ok: true, limit: 25, count: 1, projects: [{ id: 42 }] }), { status: 200 }),
        ),
    );
    await expect(Effect.runPromise(listRemoteProjects(async () => "test-token"))).rejects.toThrow();
  });
});
