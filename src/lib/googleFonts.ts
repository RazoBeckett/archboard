export type GoogleFontAxis = {
  tag: string;
  start: number;
  end: number;
};

export type GoogleFont = {
  family: string;
  category: string;
  variants: Array<string>;
  subsets: Array<string>;
  popularity: number | null;
  axes: Array<GoogleFontAxis>;
};

export const BUILT_IN_FONTS = [
  { family: "Arial", category: "sans-serif" },
  { family: "Georgia", category: "serif" },
  { family: "Times New Roman", category: "serif" },
  { family: "Verdana", category: "sans-serif" },
  { family: "Courier New", category: "monospace" },
  { family: "Google Sans", category: "sans-serif" },
  { family: "DM Mono", category: "monospace" },
] as const;

const GOOGLE_FONTS_LIMIT = 80;
let catalogPromise: Promise<Array<GoogleFont>> | null = null;
const loadedStylesheets = new Set<string>();

function isGoogleFont(value: unknown): value is GoogleFont {
  return (
    typeof value === "object" &&
    value !== null &&
    "family" in value &&
    typeof value.family === "string" &&
    "category" in value &&
    typeof value.category === "string" &&
    "variants" in value &&
    Array.isArray(value.variants) &&
    "subsets" in value &&
    Array.isArray(value.subsets) &&
    "popularity" in value &&
    (value.popularity === null || typeof value.popularity === "number") &&
    "axes" in value &&
    Array.isArray(value.axes)
  );
}

function isGoogleFontsResponse(value: unknown): value is { ok: true; fonts: Array<GoogleFont> } {
  return (
    typeof value === "object" &&
    value !== null &&
    "ok" in value &&
    value.ok === true &&
    "fonts" in value &&
    Array.isArray(value.fonts) &&
    value.fonts.every(isGoogleFont)
  );
}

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
  const unique = new Set<string>();
  for (const raw of families) {
    const family = raw.trim();
    if (family && !BUILT_IN_FONTS.some((font) => font.family === family)) {
      unique.add(family);
    }
  }
  return [...unique];
}

export function loadGoogleFontStylesheets(families: ReadonlyArray<string>) {
  if (typeof document === "undefined") {
    return;
  }
  const uniqueFamilies = customGoogleFontFamilies(families);
  if (!uniqueFamilies.length) {
    return;
  }
  const stylesheetUrl = googleFontsStylesheetUrl(uniqueFamilies);
  if (loadedStylesheets.has(stylesheetUrl)) {
    return;
  }
  loadedStylesheets.add(stylesheetUrl);
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = stylesheetUrl;
  link.dataset.archboardFonts = "google";
  document.head.append(link);
}

export function loadGoogleFontCatalog() {
  if (!catalogPromise) {
    catalogPromise = fetch("/api/fonts")
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Google Fonts catalog is unavailable.");
        }
        const payload: unknown = await response.json();
        if (!isGoogleFontsResponse(payload)) {
          throw new Error("Google Fonts catalog is unavailable.");
        }
        return payload.fonts;
      })
      .catch((error: unknown) => {
        catalogPromise = null;
        throw error;
      });
  }
  return catalogPromise;
}
