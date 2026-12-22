import { Schema } from "effect";
const fontAxis = Schema.Struct({ tag: Schema.String, start: Schema.Finite, end: Schema.Finite });
export const font = Schema.Struct({
  family: Schema.String,
  category: Schema.String,
  variants: Schema.mutable(Schema.Array(Schema.String)),
  subsets: Schema.mutable(Schema.Array(Schema.String)),
  popularity: Schema.NullOr(Schema.Finite),
  axes: Schema.mutable(Schema.Array(fontAxis)),
});
export type GoogleFont = typeof font.Type;
export type GoogleFontAxis = typeof fontAxis.Type;
