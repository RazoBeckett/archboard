import type { DatabaseSync as NodeDatabaseSync } from "node:sqlite";

import { Effect, Schema } from "effect";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { handleSkills } from "../../api/_skills.js";
import { execute } from "../../api/db.js";
import { skillVersionSchema } from "../../src/features/skills/skills.model";

vi.mock("../../api/env.js", () => ({ isDev: true, devUserId: "dev", devUserEmail: "dev@example.test" }));
vi.mock("node:sqlite", async (importOriginal) => {
  const { DatabaseSync } = await importOriginal<{ DatabaseSync: typeof NodeDatabaseSync }>();
  return {
    DatabaseSync: class extends DatabaseSync {
      constructor() {
        super(":memory:");
      }
    },
  };
});

beforeEach(() =>
  Effect.runPromise(
    Effect.gen(function* () {
      yield* execute("DELETE FROM user_skills");
      yield* execute("DELETE FROM users");
      yield* execute(
        "INSERT INTO users(id,email,created_at,updated_at) VALUES('alice','alice@example.test',1,1),('anonymous',NULL,1,1)",
      );
      for (const [id, owner, published] of [
        ["public", "alice", 2],
        ["draft", "alice", null],
        ["unnamed", "anonymous", 1],
      ] as const) {
        yield* execute(
          "INSERT INTO user_skills(skill_id,version,user_id,name,description,content,created_at,updated_at,published_at) VALUES(?,'1',?,?,'','Guidance',1,1,?)",
          [id, owner, id, published],
        );
      }
    }),
  ),
);

async function list(url: string) {
  const auth = vi.fn(() => Effect.succeed({ userId: "alice", email: "alice@example.test" }));
  const response = { statusCode: 0, setHeader: vi.fn(), end: vi.fn<(body?: string | Buffer) => void>() };
  await Effect.runPromise(handleSkills({ method: "GET", url, headers: {} }, response, auth));
  const payload: unknown = JSON.parse(response.end.mock.calls[0]?.[0]?.toString() ?? "null");
  return {
    response,
    auth,
    body: Schema.decodeUnknownSync(
      Schema.Struct({ ok: Schema.Literal(true), skills: Schema.mutable(Schema.Array(skillVersionSchema)) }),
    )(payload),
  };
}

describe("skill library listings", () => {
  it("includes publisher names for public skills and excludes unpublished drafts", async () => {
    const { response, auth, body } = await list("/api/skills");
    expect(response.statusCode).toBe(200);
    expect(auth).not.toHaveBeenCalled();
    expect(body.skills).toEqual([
      expect.objectContaining({ id: "public", publisherName: "alice" }),
      expect.objectContaining({ id: "unnamed", publisherName: "Archboard community member" }),
    ]);
    expect(JSON.stringify(body)).not.toContain("alice@example.test");
  });

  it("keeps owned drafts in the authenticated listing without including other owners", async () => {
    const { auth, body } = await list("/api/skills?mine=true");
    expect(auth).toHaveBeenCalledOnce();
    expect(body.skills).toHaveLength(2);
    expect(body.skills).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "public" }),
        expect.objectContaining({ id: "draft", publishedAt: null }),
      ]),
    );
  });
});
