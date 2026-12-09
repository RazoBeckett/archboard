import type { DatabaseSync as DatabaseSyncCtor } from "node:sqlite";

import { afterEach, describe, expect, it, vi } from "vitest";

import handler from "../../api/projects.js";

type NodeSqliteModule = { DatabaseSync: typeof DatabaseSyncCtor };

type Database = Awaited<ReturnType<typeof loadDatabase>>;

async function loadDatabase() {
  return import("../../api/db.js");
}

vi.mock("../../api/env.js", () => ({
  default: {
    NODE_ENV: "test",
    isDev: true,
    isProduction: false,
    workosClientId: "",
    workosApiKey: "",
    workosApiBaseUrl: "https://example.test",
    devUserId: "current-account",
    devUserEmail: "current@example.test",
    devProfileHash: "098f6bcd4621d373cade4e832627b4f6",
    TURSO_DATABASE_URL: "",
    TURSO_AUTH_TOKEN: "",
    ARCHBOARD_DEV_DB_PATH: "archboard-test.db",
    PORT: 3000,
  },
}));

vi.mock("node:sqlite", async (importOriginal) => {
  const { DatabaseSync } = await importOriginal<NodeSqliteModule>();
  return {
    DatabaseSync: class extends DatabaseSync {
      constructor() {
        super(":memory:");
      }
    },
  };
});

afterEach(() => {
  vi.restoreAllMocks();
});

function project(id: string, name = "Updated") {
  return {
    id,
    name,
    createdAt: 1,
    updatedAt: 2,
    nodeCount: 0,
    compression: { codec: "deflate", data: "", originalSize: 0 },
  };
}

async function post(body: ReturnType<typeof project>) {
  const response = { statusCode: 0, setHeader: vi.fn(), end: vi.fn<(body?: string | Buffer) => void>() };
  await handler({ method: "POST", headers: {}, body }, response);
  const payload = response.end.mock.calls[0]?.[0];
  return { status: response.statusCode, body: JSON.parse(payload?.toString() ?? "null") };
}

async function insertOtherOwnerProject(id: string, execute?: Database["execute"]) {
  const run = execute ?? (await loadDatabase()).execute;
  await run(
    `INSERT INTO projects(id,user_id,name,created_at,updated_at,node_count,compression_codec,compression_data,compression_original_size)
     VALUES(?, ?, ?, 1, 1, 0, 'deflate', '', 0)`,
    [id, "other-account", "Original"],
  );
}

async function projectOwnerAndName(id: string) {
  const db = await loadDatabase();
  const result = await db.execute("SELECT user_id, name FROM projects WHERE id = ?", [id]);
  return result.rows[0];
}

describe("POST project ownership", () => {
  it("updates a project under the same owner", async () => {
    expect(await post(project("owned", "Original"))).toMatchObject({ status: 200, body: { ok: true } });
    expect(await post(project("owned"))).toMatchObject({
      status: 200,
      body: { ok: true, project: { name: "Updated" } },
    });
    expect(await projectOwnerAndName("owned")).toEqual({ user_id: "current-account", name: "Updated" });
  });

  it("returns not found when another account already owns the ID", async () => {
    await insertOtherOwnerProject("foreign");
    expect(await post(project("foreign"))).toEqual({
      status: 404,
      body: { ok: false, error: "Project not found." },
    });
    expect(await projectOwnerAndName("foreign")).toEqual({ user_id: "other-account", name: "Original" });
  });

  it("cannot overwrite a different owner inserted after the ownership lookup", async () => {
    const db = await loadDatabase();
    const execute = db.execute;
    vi.spyOn(db, "execute").mockImplementationOnce(async (sql, args) => {
      const result = await execute(sql, args);
      await insertOtherOwnerProject("race", execute);
      return result;
    });

    expect(await post(project("race"))).toEqual({ status: 404, body: { ok: false, error: "Project not found." } });
    expect(await projectOwnerAndName("race")).toEqual({ user_id: "other-account", name: "Original" });
  });
});
