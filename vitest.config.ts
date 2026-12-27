import { resolve } from "node:path";

import { defineConfig } from "vite-plus";

export default defineConfig({
  resolve: { alias: { "@": resolve(import.meta.dirname, "src") } },
  test: {
    environment: "node",
    // Bound concurrent module loading while retaining per-file isolation.
    maxWorkers: 2,
    include: ["tests/**/*.test.ts"],
    allowOnly: !process.env.CI,
  },
});
