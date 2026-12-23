import assert from "node:assert/strict";
import { test } from "node:test";

import { stylesheetViolations } from "./check-stylesheets.mjs";

const entry = "src/styles/tailwind.css";

test("allows Tailwind tokens, browser defaults, runtime themes and animations", () => {
  assert.deepEqual(
    stylesheetViolations(
      entry,
      `
      @import "tailwindcss";
      @theme { --color-brand: #123; }
      :root { --surface: white; @variant dark { --surface: black; color-scheme: dark; } }
      @layer base { button { @apply cursor-pointer; } }
      @keyframes pulse { 50% { opacity: 0.5; } }
    `,
    ),
    [],
  );
});

test("rejects component CSS even inside a base layer or theme variant", () => {
  for (const source of [
    ".panel { color: red; }",
    "@layer base { .panel { color: red; } }",
    ":root { @variant dark { .panel { color: red; } } }",
    ":root { padding: 12px; }",
  ]) {
    assert.ok(stylesheetViolations(entry, source).length, source);
  }
});

test("rejects replacement stylesheets and the deleted legacy path", () => {
  for (const file of ["src/styles/styles.css", "src/panel.css", "src/panel.scss"]) {
    assert.ok(stylesheetViolations(file, "").length);
  }
});

test("font face exceptions cannot contain component rules", () => {
  assert.deepEqual(stylesheetViolations("src/styles/fonts.css", '@font-face { src: url("a{b}.woff2"); }'), []);
  assert.ok(stylesheetViolations("src/styles/fonts.css", ".panel { color: red; }").length);
});
