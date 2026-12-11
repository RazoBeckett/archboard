import type { Metadata } from "../src/lib/validation.js";
import { isRecord, metadataSchema } from "../src/lib/validation.js";
type HeaderValue = string | Array<string> | undefined;
type ApiRequest = { method?: string | undefined; headers: Record<string, HeaderValue> };
type ApiResponse = {
  statusCode: number;
  setHeader: (name: string, value: string) => void;
  end: (body?: string | Buffer) => void;
};

type FontAxis = {
  tag: string;
  start: number;
  end: number;
};

export type FontCatalogItem = {
  family: string;
  category: string;
  variants: Array<string>;
  subsets: Array<string>;
  popularity: number | null;
  axes: Array<FontAxis>;
};

type RecordValue = Metadata;

const GOOGLE_FONTS_API = "https://www.googleapis.com/webfonts/v1/webfonts";
const GOOGLE_FONTS_METADATA = "https://fonts.google.com/metadata/fonts";
const CACHE_MAX_AGE = 60 * 60;

let catalogPromise: Promise<Array<FontCatalogItem>> | null = null;

function asRecord(value: unknown): RecordValue | null {
  return isRecord(value) ? value : null;
}

function asString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function asStringArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function normalizeCategory(value: string) {
  return value.trim().toLowerCase().replaceAll(/\s+/g, "-");
}

function normalizeAxes(value: unknown): Array<FontAxis> {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((axis) => {
    const source = asRecord(axis);
    const tag = asString(source?.tag);
    const start = asNumber(source?.start);
    const end = asNumber(source?.end);
    return tag && start !== null && end !== null ? [{ tag, start, end }] : [];
  });
}

function normalizeDeveloperFont(value: unknown): FontCatalogItem | null {
  const source = asRecord(value);
  const family = asString(source?.family).trim();
  if (!family) {
    return null;
  }
  const variants = asStringArray(source?.variants);
  return {
    family,
    category: normalizeCategory(asString(source?.category) || "sans-serif"),
    variants: variants.length ? variants : ["regular"],
    subsets: asStringArray(source?.subsets),
    popularity: asNumber(source?.popularity),
    axes: normalizeAxes(source?.axes),
  };
}

function normalizeMetadataFont(value: unknown): FontCatalogItem | null {
  const source = asRecord(value);
  const family = asString(source?.family).trim();
  if (!family) {
    return null;
  }
  const fontMap = asRecord(source?.fonts);
  const variants = fontMap ? Object.keys(fontMap) : [];
  return {
    family,
    category: normalizeCategory(asString(source?.category) || "sans-serif"),
    variants: variants.length ? variants : ["regular"],
    subsets: asStringArray(source?.subsets),
    popularity: asNumber(source?.popularity),
    axes: normalizeAxes(source?.axes),
  };
}

async function readJson(response: Response) {
  if (!response.ok) {
    throw new Error(`Google Fonts returned ${response.status}.`);
  }
  return metadataSchema.parse(await response.json());
}

async function fetchDeveloperCatalog(apiKey: string) {
  const url = new URL(GOOGLE_FONTS_API);
  url.searchParams.set("key", apiKey);
  url.searchParams.set("capability", "WOFF2");
  url.searchParams.set("sort", "popularity");
  const payload = asRecord(await readJson(await fetch(url)));
  const items = Array.isArray(payload?.items)
    ? payload.items.map(normalizeDeveloperFont).filter((font): font is FontCatalogItem => font !== null)
    : [];
  if (!items.length) {
    throw new Error("Google Fonts returned an empty catalog.");
  }
  return items;
}

async function fetchPublicCatalog() {
  const payload = asRecord(await readJson(await fetch(GOOGLE_FONTS_METADATA)));
  const items = Array.isArray(payload?.familyMetadataList)
    ? payload.familyMetadataList.map(normalizeMetadataFont).filter((font): font is FontCatalogItem => font !== null)
    : [];
  if (!items.length) {
    throw new Error("Google Fonts metadata returned an empty catalog.");
  }
  return items;
}

function loadCatalog() {
  if (!catalogPromise) {
    const apiKey = process.env.GOOGLE_FONTS_API_KEY?.trim();
    catalogPromise = (
      apiKey ? fetchDeveloperCatalog(apiKey).catch(() => fetchPublicCatalog()) : fetchPublicCatalog()
    ).catch((error: unknown) => {
      catalogPromise = null;
      throw error;
    });
  }
  return catalogPromise;
}

function sendJson(res: ApiResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", `public, max-age=${CACHE_MAX_AGE}, stale-while-revalidate=86400`);
  res.end(JSON.stringify(payload));
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method && req.method !== "GET") {
    res.setHeader("Allow", "GET");
    sendJson(res, 405, { ok: false, error: "Method not allowed." });
    return;
  }
  try {
    sendJson(res, 200, { ok: true, fonts: await loadCatalog() });
  } catch {
    sendJson(res, 502, { ok: false, error: "Google Fonts catalog is temporarily unavailable." });
  }
}
