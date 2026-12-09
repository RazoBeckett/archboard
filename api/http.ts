export type JsonValue = string | number | boolean | null | Array<JsonValue> | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

export function errorStatus(error: unknown, fallback = 500): number {
  if (typeof error === "object" && error !== null && "status" in error && typeof error.status === "number") {
    return error.status;
  }
  return fallback;
}

export function optionalStringField(value: unknown, key: string): string | undefined {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  const field: unknown = Object.getOwnPropertyDescriptor(value, key)?.value;
  return typeof field === "string" ? field : undefined;
}

export function optionalNumberField(value: unknown, key: string): number | undefined {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  const field: unknown = Object.getOwnPropertyDescriptor(value, key)?.value;
  return typeof field === "number" ? field : undefined;
}

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isAsyncIterable(value: unknown): value is AsyncIterable<Buffer | string> {
  return typeof value === "object" && value !== null && Symbol.asyncIterator in value;
}

type WorkosMetadata = { issuer?: string; jwks_uri?: string };

export function workosMetadata(value: unknown): WorkosMetadata {
  if (typeof value !== "object" || value === null) {
    return {};
  }
  const metadata: WorkosMetadata = {};
  if ("issuer" in value && typeof value.issuer === "string") {
    metadata.issuer = value.issuer;
  }
  if ("jwks_uri" in value && typeof value.jwks_uri === "string") {
    metadata.jwks_uri = value.jwks_uri;
  }
  return metadata;
}
