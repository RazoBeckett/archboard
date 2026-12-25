import { globSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vite-plus/test";

const allowedStylesheets = new Set(["src/styles/tailwind.css", "src/styles/fonts.css"]);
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
function stylesheetViolations(file: string, source: string): Array<string> {
  if (!allowedStylesheets.has(file)) {
    return ["Component styles belong in Tailwind utilities, not additional stylesheets."];
  }
  const violations: Array<string> = [];
  const scopes: Array<string> = [];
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
          (parent?.startsWith("@keyframes ") === true && /^(?:from|to|\d+(?:\.\d+)?%)$/.test(header));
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

describe("stylesheet ownership policy", () => {
  it("allows Tailwind tokens, browser defaults, runtime themes and animations", () => {
    expect(
      stylesheetViolations(
        "src/styles/tailwind.css",
        `
      @import "tailwindcss";
      @theme { --color-brand: #123; }
      :root { --surface: white; @variant dark { --surface: black; color-scheme: dark; } }
      @layer base { button { @apply cursor-pointer; } }
      @keyframes pulse { 50% { opacity: 0.5; } }
    `,
      ),
    ).toEqual([]);
  });

  it("rejects component CSS even inside a base layer or theme variant", () => {
    for (const source of [
      ".panel { color: red; }",
      "@layer base { .panel { color: red; } }",
      ":root { @variant dark { .panel { color: red; } } }",
      ":root { padding: 12px; }",
    ]) {
      expect(stylesheetViolations("src/styles/tailwind.css", source).length, source).toBeGreaterThan(0);
    }
  });

  it("rejects replacement stylesheets and the deleted legacy path", () => {
    for (const file of ["src/styles/styles.css", "src/panel.css", "src/panel.scss"]) {
      expect(stylesheetViolations(file, "").length).toBeGreaterThan(0);
    }
  });

  it("prevents font face exceptions from containing component rules", () => {
    expect(stylesheetViolations("src/styles/fonts.css", '@font-face { src: url("a{b}.woff2"); }')).toEqual([]);
    expect(stylesheetViolations("src/styles/fonts.css", ".panel { color: red; }").length).toBeGreaterThan(0);
  });

  it("passes on every stylesheet currently in src/", () => {
    const violations = globSync("src/**/*.{css,scss,sass,less}").flatMap((file) =>
      stylesheetViolations(file, readFileSync(file, "utf8")).map((message) => `${file}: ${message}`),
    );
    expect(violations).toEqual([]);
  });
});
