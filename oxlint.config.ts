import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: [...cloudflare.ignorePatterns, "**/dist/**", "**/coverage/**", "**/.vite/**", "**/data/**"],
  rules: {
    // These rules are documented migration exceptions for existing React and browser-boundary code.
    // The Cloudflare preset remains active for every other rule.
    "quality/no-conditional-empty-object-spread": "off",
    "quality/no-chained-type-assertions": "off",
    "quality/no-known-value-widening": "off",
    "quality/no-unsafe-dictionary-type": "off",
    "typescript/no-unsafe-type-assertion": "off",
    "typescript/no-unsafe-assignment": "off",
    "typescript/no-unsafe-argument": "off",
    "typescript/no-unsafe-return": "off",
    "typescript/no-unsafe-member-access": "off",
    "typescript/no-unsafe-call": "off",
    "typescript/await-thenable": "off",
    "typescript/no-unnecessary-type-assertion": "off",
    "typescript/consistent-type-imports": "off",
    "react/set-state-in-effect": "off",
    "react/refs": "off",
    "react/preserve-manual-memoization": "off",
    "react/no-unescaped-entities": "off",
    "@nkzw/require-use-effect-arguments": "off",
    "@nkzw/no-instanceof": "off",
    "eslint/no-useless-assignment": "off",
    "eslint/no-promise-executor-return": "off",
    "unicorn/consistent-function-scoping": "off",
    "import/no-namespace": "off",
    "eslint/eqeqeq": "off",
    "react/button-has-type": "off",
    "typescript/use-unknown-in-catch-callback-variable": "off",
    "eslint/no-console": "off",
  },
  overrides: [
    {
      // Local tooling reports progress and startup failures to the terminal.
      files: ["scripts/**", "vite.config.ts"],
      rules: { "no-console": "off" },
    },
  ],
});
