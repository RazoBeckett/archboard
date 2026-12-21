import { isRecord } from "../../lib/validation";

// Historical messages may contain arrays or other objects. Only read known fields.
type ContentPart = {
  type?: unknown;
  text?: unknown;
  thinking?: unknown;
  id?: unknown;
  name?: unknown;
  arguments?: unknown;
  data?: unknown;
  mimeType?: unknown;
  size?: unknown;
};

export function assistantContentParts(content: unknown): Array<ContentPart> {
  if (!Array.isArray(content)) {
    return isRecord(content) ? [content] : [];
  }
  return content.filter((part): part is object => part !== null && typeof part === "object");
}
