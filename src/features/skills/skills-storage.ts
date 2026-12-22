import { Schema } from "effect";

import { skillVersionSchema } from "./skills.model";
import type { SkillDraft, SkillVersion } from "./skills.model";

export const LOCAL_SKILLS_STORAGE_KEY = "archboard-user-skills-v1";

const localSkillSchema = Schema.Struct({ ...skillVersionSchema.fields, publishedAt: Schema.Null });
const localSkillsSchema = Schema.mutable(Schema.Array(localSkillSchema));

export function readLocalSkills(): Array<SkillVersion> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(LOCAL_SKILLS_STORAGE_KEY) ?? "null");
    return Schema.decodeUnknownSync(localSkillsSchema)(value);
  } catch {
    return [];
  }
}

export function saveLocalSkill(draft: SkillDraft, skills: Array<SkillVersion>): SkillVersion | null {
  const now = Date.now();
  const existing = draft.id
    ? skills.find((skill) => skill.id === draft.id && skill.version === draft.version)
    : undefined;
  const skill = Schema.decodeUnknownSync(skillVersionSchema)({
    ...draft,
    id: draft.id ?? crypto.randomUUID(),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    publishedAt: null,
  });
  const next = existing
    ? skills.map((item) => (item.id === skill.id && item.version === skill.version ? skill : item))
    : [skill, ...skills];
  try {
    localStorage.setItem(LOCAL_SKILLS_STORAGE_KEY, JSON.stringify(next));
    return skill;
  } catch {
    return null;
  }
}

export function deleteLocalSkill(
  skillId: string,
  version: string,
  skills: Array<SkillVersion>,
): Array<SkillVersion> | null {
  const next = skills.filter((skill) => skill.id !== skillId || skill.version !== version);
  try {
    localStorage.setItem(LOCAL_SKILLS_STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return null;
  }
}
