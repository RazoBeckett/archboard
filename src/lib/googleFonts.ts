export type GoogleFontAxis = {
  tag: string;
  start: number;
  end: number;
};

export type GoogleFont = {
  family: string;
  category: string;
  variants: string[];
  subsets: string[];
  popularity: number | null;
  axes: GoogleFontAxis[];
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
let catalogPromise: Promise<GoogleFont[]> | null = null;
const loadedStylesheets = new Set<string>();

export function filterGoogleFonts(fonts: readonly GoogleFont[], query: string, category = "all") {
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

export function visibleGoogleFonts(fonts: readonly GoogleFont[], query: string, category = "all") {
  return filterGoogleFonts(fonts, query, category).slice(0, GOOGLE_FONTS_LIMIT);
}

export function googleFontsStylesheetUrl(families: readonly string[]) {
  const url = new URL("https://fonts.googleapis.com/css2");
  for (const family of [...new Set(families)].filter(Boolean)) url.searchParams.append("family", family);
  url.searchParams.set("display", "swap");
  return url.toString();
}

export function customGoogleFontFamilies(families: readonly string[]) {
  return [...new Set(families.map((family) => family.trim()).filter(Boolean))].filter(
    (family) => !BUILT_IN_FONTS.some((font) => font.family === family),
  );
}

export function loadGoogleFontStylesheets(families: readonly string[]) {
  if (typeof document === "undefined") return;
  const uniqueFamilies = customGoogleFontFamilies(families);
  if (!uniqueFamilies.length) return;
  const stylesheetUrl = googleFontsStylesheetUrl(uniqueFamilies);
  if (loadedStylesheets.has(stylesheetUrl)) return;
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
        if (!response.ok) throw new Error("Google Fonts catalog is unavailable.");
        const payload = (await response.json()) as { ok?: boolean; fonts?: GoogleFont[] };
        if (!payload.ok || !Array.isArray(payload.fonts)) throw new Error("Google Fonts catalog is unavailable.");
        return payload.fonts;
      })
      .catch((error) => {
        catalogPromise = null;
        throw error;
      });
  }
  return catalogPromise;
}
