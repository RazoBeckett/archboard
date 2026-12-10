import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";
import tailwindcss from "oxlint-tailwindcss/config";

export default defineConfig({
  extends: [cloudflare, tailwindcss()],
  env: cloudflare.env,
  ignorePatterns: [...cloudflare.ignorePatterns, "**/dist/**", "**/coverage/**", "**/.vite/**", "**/data/**"],
  settings: {
    tailwindcss: {
      entryPoint: "src/styles/tailwind.css",
    },
  },
  rules: {
    // This migration keeps the legacy palette byte-for-byte; moving every literal hue onto
    // a theme token is a separate design pass.
    "tailwindcss/no-hardcoded-colors": "off",
    // Classes the app queries from JavaScript or that React Flow owns, not styling hooks.
    "tailwindcss/no-unknown-classes": [
      "error",
      {
        allowlist: [
          "active",
          "auth-card",
          "auth-showcase",
          "canvas-stage",
          "code-node-highlight",
          "diagram-node",
          "edge-label",
          "exporting",
          "home-context-menu",
          "is-on",
          "layers-float-host",
          "left-footer",
          "left-panel",
          "node-copy",
          "nodrag",
          "nopan",
          "nowheel",
          "panel-resizing",
          "project-dialog-backdrop",
          "shape-item",
        ],
      },
    ],
  },
  overrides: [
    {
      // SVG markup strings, not Tailwind class names.
      files: ["api/**"],
      rules: {
        "tailwindcss/no-dynamic-classes": "off",
      },
    },
  ],
});
