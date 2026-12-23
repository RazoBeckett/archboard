import { globSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const stylesheets = new Set(["src/styles/tailwind.css", "src/styles/fonts.css"]);
const browserDefaults = new Set([
  "*",
  "*::-webkit-scrollbar",
  "button, input, select, textarea",
  "button",
  "button:focus-visible",
  "button:disabled",
  'select[aria-hidden="true"]',
]);

// Read rule boundaries without treating braces in comments or quoted URLs as rules.
export function stylesheetViolations(file, source) {
  if (!stylesheets.has(file)) {
    return ["Component styles belong in Tailwind utilities, not additional stylesheets."];
  }
  const violations = [];
  const scopes = [];
  let statement = "";
  let quote = "";
  let comment = false;
  function declaration() {
    const value = statement.trim();
    if (!value) {
      return;
    }
    if (scopes.includes(":root")) {
      if (!value.startsWith("--") && value !== "color-scheme: dark") {
        violations.push(`Theme scopes only define runtime variables: ${value}`);
      }
    }
  }
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    const next = source[index + 1];
    if (comment) {
      if (char === "*" && next === "/") {
        comment = false;
        index++;
      }
      continue;
    }
    if (quote) {
      statement += char;
      if (char === "\\") {
        statement += next ?? "";
        index++;
      } else if (char === quote) {
        quote = "";
      }
      continue;
    }
    if (char === "/" && next === "*") {
      comment = true;
      index++;
    } else if (char === '"' || char === "'") {
      quote = char;
      statement += char;
    } else if (char === "{") {
      const header = statement.trim().replaceAll(/\s+/g, " ");
      const parent = scopes.at(-1);
      const allowed = file.endsWith("fonts.css")
        ? header === "@font-face" && !parent
        : (!parent && /^(?:@theme|@layer base|:root|@keyframes [\w-]+)$/.test(header)) ||
          (parent === "@layer base" && browserDefaults.has(header)) ||
          (parent === ":root" && /^@variant (dark|light)$/.test(header)) ||
          (parent?.startsWith("@keyframes ") && /^(?:from|to|\d+(?:\.\d+)?%)$/.test(header));
      if (!allowed) {
        violations.push(`Style the owning component with Tailwind utilities: ${header}`);
      }
      scopes.push(header);
      statement = "";
    } else if (char === ";" || char === "}") {
      declaration();
      statement = "";
      if (char === "}") {
        scopes.pop();
      }
    } else {
      statement += char;
    }
  }
  return violations;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const file of globSync("src/**/*.{css,scss,sass,less}")) {
    for (const violation of stylesheetViolations(file, readFileSync(file, "utf8"))) {
      process.stderr.write(`${file}: ${violation}\n`);
      process.exitCode = 1;
    }
  }
}
