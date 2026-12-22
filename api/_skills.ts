import { randomUUID } from "node:crypto";

import { Effect, Schema } from "effect";

import type { ApiRequest, ApiResponse } from "./_request-stream.js";
import { readBody, badRequest } from "./_request-stream.js";
import { execute, row, rows } from "./db.js";
import { isDev } from "./env.js";
type Authenticator = (req: ApiRequest) => Effect.Effect<{ userId: string; email: string | null }, Error>;
const HOSTED_SKILL_LIMIT = 2;
const SKILL_CONTENT_LIMIT_BYTES = 512 * 1024;
const saveSkillSchema = Schema.Struct({
  action: Schema.Literal("save"),
  skillId: Schema.optional(Schema.NonEmptyString),
  version: Schema.Trim.check(Schema.isMinLength(1), Schema.isMaxLength(32)),
  name: Schema.Trim.check(Schema.isMinLength(1), Schema.isMaxLength(100)),
  description: Schema.Trim.check(Schema.isMaxLength(500)),
  content: Schema.NonEmptyString,
});
const publishSkillSchema = Schema.Struct({
  action: Schema.Literals(["publish", "unpublish"]),
  skillId: Schema.NonEmptyString,
  version: Schema.Trim.check(Schema.isMinLength(1), Schema.isMaxLength(32)),
});
const skillMutationSchema = Schema.Union([saveSkillSchema, publishSkillSchema]);
const skillRowSchema = Schema.Struct({
  skill_id: Schema.String,
  version: Schema.String,
  name: Schema.String,
  description: Schema.String,
  content: Schema.String,
  created_at: Schema.Finite,
  updated_at: Schema.Finite,
  published_at: Schema.NullOr(Schema.Finite),
});

type SkillRow = typeof skillRowSchema.Type;

function sendJson(res: ApiResponse, status: number, payload: unknown, isPublic = false) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", isPublic ? "public, max-age=60, stale-while-revalidate=300" : "no-store");
  res.end(JSON.stringify(payload));
}

function presentSkill(skill: SkillRow) {
  return {
    id: skill.skill_id,
    version: skill.version,
    name: skill.name,
    description: skill.description,
    content: skill.content,
    createdAt: skill.created_at,
    updatedAt: skill.updated_at,
    publishedAt: skill.published_at,
  };
}

function publisherDisplayName(email: string | null) {
  const localPart = email?.split("@")[0]?.trim();
  return localPart || "Archboard community member";
}

function listSkills(userId: string | null) {
  return Effect.gen(function* () {
    const result = userId
      ? yield* execute(
          `SELECT skill_id, version, name, description, content, created_at, updated_at, published_at
         FROM user_skills WHERE user_id = ? ORDER BY updated_at DESC, name COLLATE NOCASE, version DESC`,
          [userId],
        )
      : yield* execute(
          `SELECT user_skills.skill_id, user_skills.version, user_skills.name, user_skills.description,
                user_skills.content, user_skills.created_at, user_skills.updated_at, user_skills.published_at,
                users.email AS publisher_email
         FROM user_skills LEFT JOIN users ON users.id = user_skills.user_id
         WHERE user_skills.published_at IS NOT NULL ORDER BY user_skills.published_at DESC, user_skills.name COLLATE NOCASE`,
        );
    if (userId) {
      return (yield* rows(skillRowSchema, result.rows)).map(presentSkill);
    }
    const publicSkills = yield* rows(
      Schema.Struct({ ...skillRowSchema.fields, publisher_email: Schema.NullOr(Schema.String) }),
      result.rows,
    );
    return publicSkills.map((skill) => ({
      ...presentSkill(skill),
      publisherName: publisherDisplayName(skill.publisher_email),
    }));
  }).pipe(Effect.withSpan("skills.listSkills"));
}

function saveSkill(userId: string, input: typeof saveSkillSchema.Type) {
  return Effect.gen(function* () {
    if (Buffer.byteLength(input.content, "utf8") > SKILL_CONTENT_LIMIT_BYTES) {
      return { status: 413, payload: { ok: false, error: "Skill content exceeds the 512 KB limit." } };
    }

    const skillId = input.skillId ?? randomUUID();
    const existingSkill = yield* row(
      Schema.Struct({ user_id: Schema.String }),
      (yield* execute("SELECT user_id FROM user_skills WHERE skill_id = ? LIMIT 1", [skillId])).rows[0],
    );
    if (existingSkill && existingSkill.user_id !== userId) {
      return { status: 404, payload: { ok: false, error: "Skill not found." } };
    }

    const count =
      (yield* row(
        Schema.Struct({ count: Schema.Finite }),
        (yield* execute("SELECT COUNT(DISTINCT skill_id) AS count FROM user_skills WHERE user_id = ?", [userId]))
          .rows[0],
      ))?.count ?? 0;
    if (!existingSkill && count >= HOSTED_SKILL_LIMIT) {
      return {
        status: 403,
        payload: {
          ok: false,
          error: `Hosted accounts can save up to ${HOSTED_SKILL_LIMIT} skills. Delete a skill to make room.`,
          limit: HOSTED_SKILL_LIMIT,
          count,
        },
      };
    }

    const existingVersion = yield* row(
      Schema.Struct({ created_at: Schema.Finite, published_at: Schema.NullOr(Schema.Finite) }),
      (yield* execute("SELECT created_at, published_at FROM user_skills WHERE skill_id = ? AND version = ?", [
        skillId,
        input.version,
      ])).rows[0],
    );
    if (existingVersion?.published_at !== null && existingVersion !== undefined) {
      return { status: 409, payload: { ok: false, error: "Published versions are locked. Save as a new version." } };
    }

    const now = Date.now();
    yield* execute(
      `INSERT INTO user_skills(skill_id, version, user_id, name, description, content, created_at, updated_at, published_at)
     VALUES(?,?,?,?,?,?,?,?,NULL)
     ON CONFLICT(skill_id, version) DO UPDATE SET name=excluded.name, description=excluded.description,
       content=excluded.content, updated_at=excluded.updated_at
     WHERE user_skills.user_id = excluded.user_id AND user_skills.published_at IS NULL`,
      [
        skillId,
        input.version,
        userId,
        input.name,
        input.description,
        input.content,
        existingVersion?.created_at ?? now,
        now,
      ],
    );
    const saved = yield* row(
      skillRowSchema,
      (yield* execute(
        `SELECT skill_id, version, name, description, content, created_at, updated_at, published_at
       FROM user_skills WHERE skill_id = ? AND version = ? AND user_id = ?`,
        [skillId, input.version, userId],
      )).rows[0],
    );
    return saved
      ? { status: 200, payload: { ok: true, skill: presentSkill(saved), count: existingSkill ? count : count + 1 } }
      : { status: 409, payload: { ok: false, error: "This version could not be saved. Try a new version label." } };
  }).pipe(Effect.withSpan("skills.saveSkill"));
}

function setSkillPublished(userId: string, input: typeof publishSkillSchema.Type) {
  return Effect.gen(function* () {
    const existing = yield* row(
      Schema.Struct({ published_at: Schema.NullOr(Schema.Finite) }),
      (yield* execute("SELECT published_at FROM user_skills WHERE skill_id = ? AND version = ? AND user_id = ?", [
        input.skillId,
        input.version,
        userId,
      ])).rows[0],
    );
    if (!existing) {
      return { status: 404, payload: { ok: false, error: "Skill version not found." } };
    }
    if (input.action === "publish" && existing.published_at === null) {
      const publishedAt = Date.now();
      yield* execute("UPDATE user_skills SET published_at = NULL, updated_at = ? WHERE skill_id = ? AND user_id = ?", [
        publishedAt,
        input.skillId,
        userId,
      ]);
      yield* execute(
        "UPDATE user_skills SET published_at = ?, updated_at = ? WHERE skill_id = ? AND version = ? AND user_id = ?",
        [publishedAt, publishedAt, input.skillId, input.version, userId],
      );
    } else if (input.action === "unpublish" && existing.published_at !== null) {
      yield* execute(
        "UPDATE user_skills SET published_at = NULL, updated_at = ? WHERE skill_id = ? AND version = ? AND user_id = ?",
        [Date.now(), input.skillId, input.version, userId],
      );
    }
    return { status: 200, payload: { ok: true } };
  }).pipe(Effect.withSpan("skills.setSkillPublished"));
}

export function handleSkills(req: ApiRequest, res: ApiResponse, authenticate: Authenticator) {
  return Effect.gen(function* () {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    if (req.method === "OPTIONS") {
      res.statusCode = 204;
      res.end();
      return;
    }

    const requestUrl = new URL(req.url ?? "/api/skills", "http://localhost");
    if (req.method === "GET") {
      const wantsMine = requestUrl.searchParams.get("mine") === "true";
      const auth = wantsMine ? yield* authenticate(req) : null;
      return sendJson(res, 200, { ok: true, skills: yield* listSkills(auth?.userId ?? null) }, !wantsMine);
    }

    if (isDev) {
      return sendJson(res, 403, { ok: false, error: "Publishing skills is disabled in local mode." });
    }
    const auth = yield* authenticate(req);

    if (req.method === "POST") {
      const raw = yield* readBody(req);
      if (raw.length > SKILL_CONTENT_LIMIT_BYTES + 16_000) {
        return sendJson(res, 413, { ok: false, error: "Skill payload is too large." });
      }
      const parsed = yield* Effect.try({
        try: () => Schema.decodeUnknownSync(skillMutationSchema)(JSON.parse(raw.toString("utf8"))),
        catch: badRequest,
      });
      const result =
        parsed.action === "save"
          ? yield* saveSkill(auth.userId, parsed)
          : yield* setSkillPublished(auth.userId, parsed);
      return sendJson(res, result.status, result.payload);
    }

    if (req.method === "DELETE") {
      const skillId = requestUrl.searchParams.get("skillId") ?? "";
      const version = requestUrl.searchParams.get("version") ?? "";
      if (!skillId || !version) {
        return sendJson(res, 400, { ok: false, error: "Skill ID and version are required." });
      }
      const result = yield* execute("DELETE FROM user_skills WHERE skill_id = ? AND version = ? AND user_id = ?", [
        skillId,
        version,
        auth.userId,
      ]);
      return sendJson(res, result.rowsAffected ? 200 : 404, { ok: result.rowsAffected > 0 });
    }

    return sendJson(res, 405, { ok: false, error: "Method not allowed." });
  }).pipe(Effect.withSpan("skills.handleSkills"));
}
