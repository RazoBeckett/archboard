import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: [...cloudflare.ignorePatterns, "**/dist/**", "**/coverage/**", "**/.vite/**", "**/data/**"],
  rules: {
    // The app is not compiled with the React Compiler, so compiler-only memoization
    // diagnostics do not describe a real runtime problem.
    "react/preserve-manual-memoization": "off",

    // Existing screens intentionally sync external systems (browser storage, popups,
    // the Monaco view) into React state inside effects. Deriving that state during
    // render would change when the UI paints, so the pattern stays until those
    // components get a dedicated refactor.
    "react/set-state-in-effect": "off",

    // The assistant settings dialog keeps latest-value refs for callbacks that
    // outlive a render (popup messages, polling timers). Those callbacks only read
    // the refs outside render, which the rule cannot distinguish.
    "react/refs": "off",
  },
  overrides: [
    {
      // Local tooling reports progress and startup failures to the terminal.
      files: ["scripts/**", "vite.config.ts"],
      rules: { "no-console": "off" },
    },
    {
      // Spying on a module export with vi.spyOn needs the namespace object.
      files: ["tests/api/projects.test.ts"],
      rules: { "import/no-namespace": "off" },
    },
  ],
});
