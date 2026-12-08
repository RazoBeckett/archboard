import { constants } from "node:fs";
import { access, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const moduleDirectory = dirname(fileURLToPath(import.meta.url));
const bundledFontDirectory = join(moduleDirectory, "../api/fonts");
const bundledConfigPath = join(bundledFontDirectory, "fonts.conf");
let fontConfigPromise: Promise<void> | undefined;

async function isPathAccessible(path: string, mode: number): Promise<boolean> {
  try {
    await access(path, mode);
    return true;
  } catch {
    return false;
  }
}

function escapeConfigPath(path: string): string {
  return path.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}

async function configureBundledFonts(): Promise<void> {
  const configuredFile = process.env.FONTCONFIG_FILE;
  if (configuredFile && (await isPathAccessible(configuredFile, constants.R_OK))) return;

  const configuredPath = process.env.FONTCONFIG_PATH;
  if (configuredPath && (await isPathAccessible(configuredPath, constants.R_OK | constants.X_OK))) return;

  const configDirectory = await mkdtemp(join(tmpdir(), "archboard-mcp-fontconfig-"));
  const template = await readFile(bundledConfigPath, "utf8");
  const config = template.replaceAll("__ARCHBOARD_FONT_DIR__", escapeConfigPath(bundledFontDirectory));
  const configPath = join(configDirectory, "fonts.conf");
  await writeFile(configPath, config, "utf8");
  process.env.FONTCONFIG_FILE = configPath;
  process.env.FONTCONFIG_PATH = configDirectory;
}

/** Configure deterministic server-side fallback fonts before librsvg rasterizes SVG text. */
export function ensureBundledFonts(): Promise<void> {
  fontConfigPromise ??= configureBundledFonts();
  return fontConfigPromise;
}
