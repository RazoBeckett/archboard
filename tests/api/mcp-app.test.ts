import { EventEmitter } from "node:events";
import { readFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { createArchboardMcpHandler } from "../../api/mcp.js";

async function callMcp(
  method: string,
  id: number,
  params: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  const body = JSON.stringify({
    jsonrpc: "2.0",
    id,
    method,
    params:
      method === "initialize"
        ? { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1.0.0" } }
        : params,
  });
  const request = Object.assign(Readable.from([body]), {
    method: "POST",
    url: "/api/mcp",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
  });
  const chunks: Uint8Array[] = [];
  const response = Object.assign(new EventEmitter(), {
    writeHead: () => undefined,
    write(chunk: string | Uint8Array) {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
      return true;
    },
    end(chunk?: string | Uint8Array) {
      if (chunk !== undefined) this.write(chunk);
    },
  });
  await createArchboardMcpHandler()(request, response);
  const payload = Buffer.concat(chunks).toString("utf8");
  const direct = parseJsonRecord(payload);
  if (direct) return direct;
  const dataPayload = payload
    .split(/\r?\n\r?\n/)
    .reverse()
    .flatMap((event) =>
      event
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice("data:".length).trimStart()),
    )
    .join("\n");
  const parsed = parseJsonRecord(dataPayload);
  if (!parsed) throw new Error("MCP response did not contain a JSON or SSE data payload.");
  return parsed;
}

function parseJsonRecord(value: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

describe("MCP Apps diagram resource", () => {
  it("advertises the app resource on the diagram tool", async () => {
    await callMcp("initialize", 1);
    const response = await callMcp("tools/list", 2);
    const tools = (
      response.result as {
        tools: Array<{
          name: string;
          description?: string;
          _meta?: { ui?: { resourceUri?: string }; "openai/outputTemplate"?: string };
        }>;
      }
    ).tools;
    const tool = tools.find((item) => item.name === "generate_architecture_diagram");
    expect(tool).toMatchObject({
      _meta: {
        ui: { resourceUri: "ui://archboard/diagram.html" },
        "openai/outputTemplate": "ui://archboard/diagram.html",
      },
    });
    expect(tool?.description).toContain("FIRST read the archboard://skill resource");
    expect(tool?.description).toContain("FIRST call read_archboard_skill instead");
    expect(tool?.description).toContain("Do not call this tool until one of those reads succeeds");
    expect(tool?.description).toContain("must be followed exactly");
  });

  it("requires the skill resource before diagram generation", async () => {
    const response = await callMcp("initialize", 1);
    const result = response.result as { instructions?: string };
    expect(result.instructions).toContain(
      "Before generating a diagram, read archboard://skill with resources/read when available",
    );
    expect(result.instructions).toContain("If resources/read is unavailable, call read_archboard_skill first");
    expect(result.instructions).toContain("This read-first step is required");
    expect(result.instructions).toContain("Validation remains required");
    expect(result.instructions).toContain(
      "Never call generate_architecture_diagram before one of these reads succeeds",
    );
  });

  it("exposes the skill as a tool for clients without resource reading", async () => {
    const response = await callMcp("tools/list", 2);
    const tools = (response.result as { tools: Array<{ name: string; description?: string }> }).tools;
    const skillTool = tools.find((tool) => tool.name === "read_archboard_skill");
    expect(skillTool?.description).toContain("Required first step");

    const read = await callMcp("tools/call", 3, {
      name: "read_archboard_skill",
      arguments: {},
    });
    expect(read.result).toMatchObject({
      content: [{ type: "text", text: expect.stringContaining("# Archboard Diagram JSON Skill") }],
    });
  });

  it("returns structured metadata alongside the PNG image", async () => {
    const response = await callMcp("tools/call", 5, {
      name: "generate_architecture_diagram",
      arguments: {
        diagram: JSON.stringify({
          nodes: [
            {
              id: "service",
              type: "shape",
              position: { x: 0, y: 0 },
              style: { width: 180, height: 80 },
              data: { kind: "rectangle", label: "Service" },
            },
          ],
          edges: [],
        }),
        format: "png",
        png_bytes: "base64",
      },
    });
    const result = response.result as {
      content: Array<{ type: string; data?: string; mimeType?: string }>;
      structuredContent?: { format?: unknown; width?: unknown; height?: unknown; warnings?: unknown };
    };
    const image = result.content.find((item) => item.type === "image");
    expect(result.structuredContent).toMatchObject({
      format: "png",
      width: expect.any(Number),
      height: expect.any(Number),
      warnings: expect.any(Array),
    });
    expect(image?.mimeType).toBe("image/png");
    expect(image?.data).toMatch(/^iVBOR/);
  });

  it("bundles the bridge-powered download UI without a remote script", async () => {
    const html = await readFile("api/mcp-app.html", "utf8");
    expect(html).toContain("Download PNG");
    expect(html).toContain("Download SVG");
    expect(html).toContain("Download JSON");
    expect(html).toContain("downloadFile");
    expect(html).toContain("maximum detail");
    expect(html).toContain("ontoolresult");
    expect(html).toContain("@modelcontextprotocol/ext-apps");
    expect(html).not.toMatch(/https?:\/\/[^"' ]+\.js/);
  });

  it("lists and reads the MCP Apps HTML resource", async () => {
    const listing = await callMcp("resources/list", 3);
    const resources = (listing.result as { resources: Array<{ uri: string; mimeType?: string }> }).resources;
    expect(resources.find((resource) => resource.uri === "ui://archboard/diagram.html")).toMatchObject({
      uri: "ui://archboard/diagram.html",
      mimeType: "text/html;profile=mcp-app",
    });
    const read = await callMcp("resources/read", 4, { uri: "ui://archboard/diagram.html" });
    expect(read.result).toMatchObject({
      contents: [{ uri: "ui://archboard/diagram.html", mimeType: "text/html;profile=mcp-app" }],
    });
  });
});
