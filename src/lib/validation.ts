import { z } from "zod";

// Loose metadata is inspected field by field; preserve extension keys during imports.
export const metadataSchema = z.record(z.string(), z.unknown());
export type Metadata = z.infer<typeof metadataSchema>;

export function isRecord(value: unknown): value is Metadata {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function errorStatus(value: unknown, fallback: number): number {
  return isRecord(value) && typeof value.status === "number" ? value.status : fallback;
}

export const discoverySchema = z.object({ issuer: z.string().optional(), jwks_uri: z.string().optional() });

const errorSchema = z.instanceof(Error);
export function isError(value: unknown): value is Error {
  return errorSchema.safeParse(value).success;
}
