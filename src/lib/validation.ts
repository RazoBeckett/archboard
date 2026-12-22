import { Schema } from "effect";

// Loose metadata is inspected field by field; preserve extension keys during imports.
export const metadataSchema = Schema.Record(Schema.String, Schema.mutableKey(Schema.Unknown));
export type Metadata = typeof metadataSchema.Type;

export function isRecord(value: unknown): value is Metadata {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function extensibleStruct<Fields extends Schema.Struct.Fields>(fields: Fields) {
  return Schema.StructWithRest(Schema.Struct(fields), [metadataSchema]);
}

export function isError(value: unknown): value is Error {
  return value instanceof Error;
}
