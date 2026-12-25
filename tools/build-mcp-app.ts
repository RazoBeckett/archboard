import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

import { build } from "vite-plus";

const root = resolve(import.meta.dirname, "..");
const outputPath = process.env.MCP_APP_OUTPUT_PATH
  ? resolve(process.env.MCP_APP_OUTPUT_PATH)
  : resolve(root, "api/mcp-app.html");

const result = await build({
  configFile: false,
  root,
  logLevel: "silent",
  build: {
    write: false,
    emptyOutDir: false,
    minify: false,
    target: "es2020",
    lib: {
      entry: resolve(root, "src/mcp/diagram-app.ts"),
      name: "ArchboardMcpDiagramApp",
      formats: ["iife"],
      fileName: () => "mcp-diagram-app.js",
    },
  },
});

const outputs = Array.isArray(result) ? result : [result];
const chunk = outputs
  .flatMap((item) => ("output" in item ? item.output : []))
  .find((item) => item.type === "chunk" && item.isEntry);

if (!chunk || chunk.type !== "chunk") {
  throw new Error("MCP app build did not emit an entry chunk.");
}

const script = chunk.code.replaceAll("</script", String.raw`<\/script`);
const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Archboard diagram</title>
<style>
:root{color-scheme:light dark;font:14px system-ui,sans-serif}body{margin:0;padding:12px;background:transparent;color:CanvasText}
#app{display:grid;gap:10px;justify-items:start}img{display:block;max-width:100%;height:auto;background:repeating-conic-gradient(#eee 0 25%,#fff 0 50%) 50%/16px 16px;border-radius:6px}
.downloads{display:flex;flex-wrap:wrap;gap:8px}button{font:inherit;padding:7px 12px;border:1px solid ButtonBorder;border-radius:6px;background:ButtonFace;color:ButtonText;cursor:pointer}
button:hover{filter:brightness(1.08)}button:focus-visible{outline:2px solid Highlight;outline-offset:2px}.download-note,.download-status{margin:0;color:GrayText;font-size:12px}.error{color:#b42318;margin:0}
</style></head>
<body><main id="app" aria-live="polite"></main><script>${script}</script></body></html>`;
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, html);
await readFile(outputPath);
