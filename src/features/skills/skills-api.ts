import { Data, Effect, Schema } from "effect";

import { timedProjectRequest } from "../projects/projectRequest";
import { skillVersionSchema } from "./skills.model";
import type { SkillDraft } from "./skills.model";

export type GetSkillAccessToken = (options?: { forceRefresh?: boolean }) => Promise<string | null>;

const skillsResponseSchema = Schema.Struct({
  ok: Schema.Literal(true),
  skills: Schema.mutable(Schema.Array(skillVersionSchema)),
});
const savedSkillResponseSchema = Schema.Struct({
  ok: Schema.Literal(true),
  skill: skillVersionSchema,
  count: Schema.Finite,
});
const mutationResponseSchema = Schema.Struct({ ok: Schema.Literal(true) });
const PUBLIC_SKILLS_API_URL =
  import.meta.env.ENVIRONMENT === "dev" ? "https://archboard-iota.vercel.app/api/skills" : "/api/skills";

export class SkillError extends Data.TaggedError("SkillError")<{ message: string; cause?: unknown }> {}

function unavailable(cause: unknown) {
  return new SkillError({ message: "Published skills are temporarily unavailable.", cause });
}

export function getPublishedSkills() {
  return Effect.gen(function* () {
    const response = yield* Effect.tryPromise({
      try: (signal) => fetch(PUBLIC_SKILLS_API_URL, { headers: { Accept: "application/json" }, signal }),
      catch: unavailable,
    }).pipe(Effect.withSpan("skills.fetchPublished"));
    const payload: unknown = yield* Effect.tryPromise({ try: () => response.json(), catch: unavailable }).pipe(
      Effect.withSpan("skills.readPublished"),
    );
    if (!response.ok) {
      return yield* unavailable(response.status);
    }
    const result = yield* Schema.decodeUnknownEffect(skillsResponseSchema)(payload).pipe(Effect.mapError(unavailable));
    return result.skills;
  }).pipe(Effect.withSpan("skills.published"));
}

export function getSkillMarkdown(url: string) {
  return Effect.gen(function* () {
    const response = yield* Effect.tryPromise({
      try: (signal) => fetch(url, { signal }),
      catch: (cause) => new SkillError({ message: "Could not load skill source.", cause }),
    }).pipe(Effect.withSpan("skills.fetchSource"));
    if (!response.ok) {
      return yield* new SkillError({ message: `Skill preview request failed (${response.status}).` });
    }
    return yield* Effect.tryPromise({
      try: () => response.text(),
      catch: (cause) => new SkillError({ message: "Could not read skill source.", cause }),
    }).pipe(Effect.withSpan("skills.readSource"));
  }).pipe(Effect.withSpan("skills.source"));
}

export function getSavedSkills(getAccessToken: GetSkillAccessToken) {
  return timedProjectRequest(skillsResponseSchema, getAccessToken, "/api/skills?mine=true").pipe(
    Effect.map((result) => result.skills),
  );
}

export function saveRemoteSkill(getAccessToken: GetSkillAccessToken, draft: SkillDraft) {
  return timedProjectRequest(savedSkillResponseSchema, getAccessToken, "/api/skills", {
    method: "POST",
    body: JSON.stringify({ action: "save", ...draft }),
  }).pipe(Effect.map(({ skill, count }) => ({ skill, count })));
}

export function updateRemotePublication(
  getAccessToken: GetSkillAccessToken,
  input: { skillId: string; version: string; action: "publish" | "unpublish" },
) {
  return timedProjectRequest(mutationResponseSchema, getAccessToken, "/api/skills", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteRemoteSkill(getAccessToken: GetSkillAccessToken, skillId: string, version: string) {
  const query = new URLSearchParams({ skillId, version });
  return timedProjectRequest(mutationResponseSchema, getAccessToken, `/api/skills?${query.toString()}`, {
    method: "DELETE",
  });
}
