import { Effect, Schema } from "effect";

import { cacheCatalog, fetchCatalogJson } from "./assetCatalog";
import { font } from "./fontContract";
import type { GoogleFont } from "./fontContract";
export type { GoogleFont } from "./fontContract";
export const BUILT_IN_FONTS = [
  { family: "Arial", category: "sans-serif" },
  { family: "Georgia", category: "serif" },
  { family: "Times New Roman", category: "serif" },
  { family: "Verdana", category: "sans-serif" },
  { family: "Courier New", category: "monospace" },
  { family: "Google Sans", category: "sans-serif" },
  { family: "Manrope", category: "sans-serif" },
  { family: "DM Mono", category: "monospace" },
] as const;

const GOOGLE_FONTS_LIMIT = 80;

const requestedFamilies = new Set<string>();

export function filterGoogleFonts(fonts: ReadonlyArray<GoogleFont>, query: string, category = "all") {
  const normalizedQuery = query.trim().toLowerCase();
  return fonts.filter((font) => {
    const categoryMatches = category === "all" || font.category === category;
    const queryMatches =
      !normalizedQuery ||
      font.family.toLowerCase().includes(normalizedQuery) ||
      font.category.toLowerCase().includes(normalizedQuery);
    return categoryMatches && queryMatches;
  });
}

export function visibleGoogleFonts(fonts: ReadonlyArray<GoogleFont>, query: string, category = "all") {
  return filterGoogleFonts(fonts, query, category).slice(0, GOOGLE_FONTS_LIMIT);
}

export function googleFontsStylesheetUrl(families: ReadonlyArray<string>) {
  const url = new URL("https://fonts.googleapis.com/css2");
  for (const family of [...new Set(families)].filter(Boolean)) {
    url.searchParams.append("family", family);
  }
  url.searchParams.set("display", "swap");
  return url.toString();
}

export function customGoogleFontFamilies(families: ReadonlyArray<string>) {
  return [...new Set(families.flatMap((family) => (family.trim() ? [family.trim()] : [])))].filter(
    (family) => !BUILT_IN_FONTS.some((font) => font.family === family),
  );
}

export function loadGoogleFontStylesheets(families: ReadonlyArray<string>) {
  if (typeof document === "undefined") {
    return;
  }
  const uniqueFamilies = customGoogleFontFamilies(families).filter((family) => !requestedFamilies.has(family));
  if (!uniqueFamilies.length) {
    return;
  }
  for (const family of uniqueFamilies) {
    requestedFamilies.add(family);
  }
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = googleFontsStylesheetUrl(uniqueFamilies);
  link.onerror = () => {
    link.remove();
    for (const family of uniqueFamilies) {
      requestedFamilies.delete(family);
    }
  };
  link.dataset.archboardFonts = "google";
  document.head.append(link);
}

export const loadGoogleFontCatalog = cacheCatalog(
  fetchCatalogJson(
    "/api/fonts",
    Schema.Struct({
      ok: Schema.Literal(true),
      fonts: Schema.mutable(Schema.Array(font)),
    }),
  ).pipe(Effect.map(({ fonts }) => fonts)),
);
