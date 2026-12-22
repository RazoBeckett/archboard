import { Schema, Option } from "effect";

import { generatedDiagramSkill } from "../../lib/diagramContract";
import { SKILL_DOWNLOADS } from "../skills/skills.constants";

const selectionSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  source: Schema.Literals(["system", "mine"]),
  content: Schema.optional(Schema.String),
});
export type ActiveAssistantSkill = typeof selectionSchema.Type;

export const systemAssistantSkill = {
  id: `system:${SKILL_DOWNLOADS[0].version}`,
  name: "Diagram generation (Latest)",
  source: "system" as const,
  content: generatedDiagramSkill(),
};

export function resolveAssistantSkill(value: unknown) {
  const parsed = Schema.decodeUnknownOption(selectionSchema)(value);
  if (Option.isNone(parsed) || parsed.value.source === "system" || !parsed.value.content?.trim()) {
    return systemAssistantSkill;
  }
  return parsed.value;
}

export function readActiveSkill(projectId: string) {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(`archboard-assistant-skill:${projectId}`) ?? "null");
    return resolveAssistantSkill(value);
  } catch {
    return systemAssistantSkill;
  }
}

export function customSkillContext(skill: ActiveAssistantSkill) {
  return skill.source === "mine"
    ? `\n\nAdditional user-selected guidance (${skill.name}):\n${skill.content ?? ""}`
    : "";
}
