import { Schema } from "effect";

export const skillVersionSchema = Schema.Struct({
  id: Schema.NonEmptyString,
  version: Schema.NonEmptyString.check(Schema.isMaxLength(32)),
  name: Schema.NonEmptyString.check(Schema.isMaxLength(100)),
  description: Schema.String.check(Schema.isMaxLength(500)),
  content: Schema.NonEmptyString,
  createdAt: Schema.Finite,
  updatedAt: Schema.Finite,
  publishedAt: Schema.NullOr(Schema.Finite),
  publisherName: Schema.optional(Schema.String),
});

export type SkillVersion = typeof skillVersionSchema.Type;

export type SkillDraft = {
  id: string | null;
  version: string;
  name: string;
  description: string;
  content: string;
};
