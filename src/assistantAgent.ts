import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { Type } from "@earendil-works/pi-ai";
import { anthropicProvider } from "@earendil-works/pi-ai/providers/anthropic";
import { openaiProvider } from "@earendil-works/pi-ai/providers/openai";
import { createModels, createProvider } from "@earendil-works/pi-ai/models";
import { stream as openAIStream, streamSimple as openAISimple } from "@earendil-works/pi-ai/api/openai-completions";
import {
  Harness,
  createRegistry,
  defineExtension,
  defineTool,
  section,
} from "@earendil-works/pi-durable";
import { JsonlStorage } from "@earendil-works/pi-durable/storage/jsonl";
import {
  beginChatGPTSignIn,
  chatGPTAccessToken,
  chatGPTConnection,
  chatGPTModelIds,
  chooseOpenAIAuthMethod,
  completeChatGPTSignIn,
  disconnectChatGPT,
  openAIAuthMethod,
} from "./chatgptAuth";
import { idbVolume, openFiles } from "./assistantFiles";

export type AssistantProvider = "openai" | "anthropic" | "groq";
export type AssistantToolName =
  | "inspect_diagram"
  | "add_node"
  | "update_node"
  | "move_nodes"
  | "create_container"
  | "move_nodes_to_container"
  | "arrange_container"
  | "set_layer_order"
  | "delete_nodes"
  | "connect_nodes"
  | "update_connection"
  | "delete_connection"
  | "export_diagram_image";
export type AssistantToolAction = (name: AssistantToolName, args: Record<string, unknown>) => Promise<Record<string, unknown>>;
export type AssistantView = { entries: ReadonlyArray<{ id: number; kind: string; data?: unknown; model?: ReadonlyArray<{ role: string; content: unknown }> }> };

const keys: Record<AssistantProvider, string> = { openai: "archboard-assistant-key-openai", anthropic: "archboard-assistant-key-anthropic", groq: "archboard-assistant-key-groq" };
const getKey = (provider: AssistantProvider) => {
  try { return localStorage.getItem(keys[provider])?.trim() ?? ""; } catch { return ""; }
};
const auth = (provider: AssistantProvider): ReturnType<typeof openaiProvider>["auth"] => ({
  apiKey: {
    name: `${provider} browser key`,
    resolve: async (_input) => {
      const key = provider === "openai" && openAIAuthMethod() === "chatgpt"
        ? await chatGPTAccessToken()
        : getKey(provider);
      return key ? { auth: { apiKey: key }, source: "this browser" } : undefined;
    },
  },
});

function buildModels() {
  const models = createModels({
    authContext: { env: async () => undefined, fileExists: async () => false },
  });
  const openai = openaiProvider();
  const anthropic = anthropicProvider();
  models.setProvider({ ...openai, auth: auth("openai") });
  models.setProvider({ ...anthropic, auth: auth("anthropic") });

  const groqModelIds = ["llama-3.3-70b-versatile", "openai/gpt-oss-120b"];
  const groqModels = groqModelIds.map((id) => ({
    id, name: id, api: "openai-completions", provider: "groq", baseUrl: "https://api.groq.com/openai/v1",
    input: ["text"], cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 131072, maxTokens: 8192, reasoning: false,
  }));
  models.setProvider(createProvider({
    id: "groq", name: "Groq", baseUrl: "https://api.groq.com/openai/v1",
    auth: auth("groq"), models: groqModels as never,
    api: { stream: openAIStream, streamSimple: openAISimple },
  }));
  return models;
}

const textResult = (value: Record<string, unknown>) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value) }],
});

function createDiagramExtension(projectName: string, dispatch: AssistantToolAction) {
  const invoke = (name: AssistantToolName) => async (args: Record<string, unknown>) => textResult(await dispatch(name, args));
  const tools = [
    defineTool({
      name: "inspect_diagram",
      description: "Read the full current diagram, including absolute bounds, container membership, stacking order, node styling, and connection routes. Use this before planning visual edits. Read-only.",
      replay: "safe",
      parameters: Type.Object({}),
      execute: async (_args, _api, _context) => textResult(await dispatch("inspect_diagram", {})),
    }),
    defineTool({
      name: "export_diagram_image",
      description: "Render the current diagram as a PNG and return the actual image for visual inspection. Use after layout changes to check spacing, overlaps, alignment, and readability. You can inspect it and then reposition nodes with move_nodes.",
      replay: "safe",
      parameters: Type.Object({}),
      execute: async (_args, _api, _context) => {
        const result = await dispatch("export_diagram_image", {});
        const image = typeof result.image === "string" ? result.image : "";
        if (!image.startsWith("data:image/png;base64,")) {
          return { content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error: "The diagram image could not be exported." }) }], isError: true };
        }
        return {
          content: [
            { type: "text" as const, text: `Rendered the current diagram as a PNG (${String(result.width)} × ${String(result.height)} pixels). Inspect the image for overlap, spacing, alignment, and readability before making any further layout changes.` },
            { type: "image" as const, data: image.slice("data:image/png;base64,".length), mimeType: "image/png" },
          ],
        };
      },
    }),
    defineTool({
      name: "add_node",
      description: "Add one labeled Archboard shape, image, line, or container at an optional canvas position. Returns its stable node ID. Use create_container to wrap and group existing shapes.",
      replay: "unsafe",
      parameters: Type.Object({
        label: Type.String({ minLength: 1, maxLength: 160 }),
        x: Type.Optional(Type.Number()),
        y: Type.Optional(Type.Number()),
        kind: Type.Optional(Type.Union([Type.Literal("rectangle"), Type.Literal("rounded"), Type.Literal("ellipse"), Type.Literal("diamond"), Type.Literal("text"), Type.Literal("image"), Type.Literal("container"), Type.Literal("line")])),
        imageUrl: Type.Optional(Type.String({ maxLength: 2048 })),
      }),
      execute: async (args, _api, _context) => invoke("add_node")(args),
    }),
    defineTool({
      name: "update_node",
      description: "Edit shape or container properties including colors, typography, size, padding, borders, opacity, clipping, layout, connection-point density, and line style/routing. Only supplied fields change. Use move_nodes for absolute coordinates and container tools for grouping.",
      replay: "unsafe",
      parameters: Type.Object({
        id: Type.String({ minLength: 1, maxLength: 200 }),
        label: Type.Optional(Type.String({ minLength: 1, maxLength: 160 })),
        kind: Type.Optional(Type.Union([Type.Literal("rectangle"), Type.Literal("rounded"), Type.Literal("ellipse"), Type.Literal("diamond"), Type.Literal("text"), Type.Literal("image"), Type.Literal("line")])),
        fill: Type.Optional(Type.String({ minLength: 1, maxLength: 64 })),
        border: Type.Optional(Type.String({ minLength: 1, maxLength: 64 })),
        textColor: Type.Optional(Type.String({ minLength: 1, maxLength: 64 })),
        borderWidth: Type.Optional(Type.Number({ minimum: 0, maximum: 24 })),
        borderStyle: Type.Optional(Type.Union([Type.Literal("solid"), Type.Literal("dashed")])),
        radius: Type.Optional(Type.Number({ minimum: 0, maximum: 120 })),
        width: Type.Optional(Type.Number({ minimum: 40, maximum: 2000 })),
        height: Type.Optional(Type.Number({ minimum: 30, maximum: 2000 })),
        fontSize: Type.Optional(Type.Number({ minimum: 6, maximum: 96 })),
        fontWeight: Type.Optional(Type.Number({ minimum: 100, maximum: 900 })),
        fontFamily: Type.Optional(Type.String({ minLength: 1, maxLength: 80 })),
        align: Type.Optional(Type.Union([Type.Literal("left"), Type.Literal("center"), Type.Literal("right")])),
        vertical: Type.Optional(Type.Union([Type.Literal("top"), Type.Literal("center"), Type.Literal("bottom")])),
        padding: Type.Optional(Type.Number({ minimum: 0, maximum: 100 })),
        fillOpacity: Type.Optional(Type.Number({ minimum: 0, maximum: 100 })),
        borderOpacity: Type.Optional(Type.Number({ minimum: 0, maximum: 100 })),
        textOpacity: Type.Optional(Type.Number({ minimum: 0, maximum: 100 })),
        clipContent: Type.Optional(Type.Boolean()),
        layout: Type.Optional(Type.Union([Type.Literal("free"), Type.Literal("grid"), Type.Literal("horizontal"), Type.Literal("vertical")])),
        connectionPoints: Type.Optional(Type.Union([Type.Literal(4), Type.Literal(8), Type.Literal(12), Type.Literal(16)])),
        imageUrl: Type.Optional(Type.String({ maxLength: 2048 })),
        lineArrow: Type.Optional(Type.Union([Type.Literal("none"), Type.Literal("single"), Type.Literal("double")])),
        lineStroke: Type.Optional(Type.String({ minLength: 1, maxLength: 64 })),
        lineWidth: Type.Optional(Type.Number({ minimum: 0.5, maximum: 24 })),
        lineDashed: Type.Optional(Type.Boolean()),
        lineDash: Type.Optional(Type.Number({ minimum: 1, maximum: 40 })),
        lineGap: Type.Optional(Type.Number({ minimum: 1, maximum: 40 })),
        lineRoute: Type.Optional(Type.Union([Type.Literal("straight"), Type.Literal("orthogonal"), Type.Literal("free")])),
      }),
      execute: async (args, _api, _context) => invoke("update_node")(args),
    }),
    defineTool({
      name: "move_nodes",
      description: "Move several existing nodes to exact absolute canvas coordinates in one undoable operation. Coordinates are canvas coordinates even for shapes grouped inside containers.",
      replay: "unsafe",
      parameters: Type.Object({
        positions: Type.Array(Type.Object({ id: Type.String({ minLength: 1, maxLength: 200 }), x: Type.Number(), y: Type.Number() }), { minItems: 1, maxItems: 200 }),
      }),
      execute: async (args, _api, _context) => invoke("move_nodes")(args),
    }),
    defineTool({
      name: "create_container",
      description: "Create a labeled frame around existing nodes and group them inside it. Omit geometry to fit the selected nodes, or supply x/y/width/height to make a full-width layer boundary. Existing connections remain attached; layout free preserves positions.",
      replay: "unsafe",
      parameters: Type.Object({
        ids: Type.Array(Type.String({ minLength: 1, maxLength: 200 }), { minItems: 1, maxItems: 200 }),
        label: Type.String({ minLength: 1, maxLength: 120 }),
        x: Type.Optional(Type.Number()),
        y: Type.Optional(Type.Number()),
        width: Type.Optional(Type.Number({ minimum: 80, maximum: 10000 })),
        height: Type.Optional(Type.Number({ minimum: 80, maximum: 10000 })),
        layout: Type.Optional(Type.Union([Type.Literal("free"), Type.Literal("grid"), Type.Literal("horizontal"), Type.Literal("vertical")])),
        padding: Type.Optional(Type.Number({ minimum: 16, maximum: 120 })),
      }),
      execute: async (args, _api, _context) => invoke("create_container")(args),
    }),
    defineTool({
      name: "move_nodes_to_container",
      description: "Group existing nodes in a container or ungroup them. A free-layout container preserves positions; grid, horizontal, and vertical containers arrange their children. Set containerId to null to ungroup while preserving canvas coordinates. Containers cannot be nested.",
      replay: "unsafe",
      parameters: Type.Object({
        ids: Type.Array(Type.String({ minLength: 1, maxLength: 200 }), { minItems: 1, maxItems: 200 }),
        containerId: Type.Union([Type.String({ minLength: 1, maxLength: 200 }), Type.Null()]),
      }),
      execute: async (args, _api, _context) => invoke("move_nodes_to_container")(args),
    }),
    defineTool({
      name: "arrange_container",
      description: "Apply a container's current free, grid, horizontal, or vertical layout to all its children and resize the boundary to fit.",
      replay: "unsafe",
      parameters: Type.Object({ containerId: Type.String({ minLength: 1, maxLength: 200 }) }),
      execute: async (args, _api, _context) => invoke("arrange_container")(args),
    }),
    defineTool({
      name: "set_layer_order",
      description: "Change selected nodes' stacking order: front, back, one step forward, or one step backward. Keep containers behind their contents.",
      replay: "unsafe",
      parameters: Type.Object({
        ids: Type.Array(Type.String({ minLength: 1, maxLength: 200 }), { minItems: 1, maxItems: 200 }),
        mode: Type.Union([Type.Literal("front"), Type.Literal("back"), Type.Literal("forward"), Type.Literal("backward")]),
      }),
      execute: async (args, _api, _context) => invoke("set_layer_order")(args),
    }),
    defineTool({
      name: "delete_nodes",
      description: "Delete a user-requested set of nodes and all their connected edges in one undoable operation. The user must have asked for these deletions. Inspect first, identify exact duplicate IDs, and preserve the connected/canonical node.",
      replay: "unsafe",
      parameters: Type.Object({ ids: Type.Array(Type.String({ minLength: 1, maxLength: 200 }), { minItems: 1, maxItems: 200 }) }),
      execute: async (args, _api, _context) => invoke("delete_nodes")(args),
    }),
    defineTool({
      name: "connect_nodes",
      description: "Connect two existing nodes by stable ID. Returns the new edge ID.",
      replay: "unsafe",
      parameters: Type.Object({ source: Type.String({ minLength: 1, maxLength: 200 }), target: Type.String({ minLength: 1, maxLength: 200 }), label: Type.Optional(Type.String({ maxLength: 120 })) }),
      execute: async (args, _api, _context) => invoke("connect_nodes")(args),
    }),
    defineTool({
      name: "update_connection",
      description: "Edit an existing connection's label, routing (straight, orthogonal, or curved), arrowheads, stroke color, width, and dash style using its stable ID. Only supplied fields change.",
      replay: "unsafe",
      parameters: Type.Object({
        id: Type.String({ minLength: 1, maxLength: 200 }),
        label: Type.Optional(Type.String({ maxLength: 120 })),
        route: Type.Optional(Type.Union([Type.Literal("straight"), Type.Literal("orthogonal"), Type.Literal("free")])),
        arrow: Type.Optional(Type.Union([Type.Literal("none"), Type.Literal("single"), Type.Literal("double")])),
        stroke: Type.Optional(Type.String({ minLength: 1, maxLength: 64 })),
        width: Type.Optional(Type.Number({ minimum: 0.5, maximum: 24 })),
        dashed: Type.Optional(Type.Boolean()),
        dash: Type.Optional(Type.Number({ minimum: 1, maximum: 40 })),
        gap: Type.Optional(Type.Number({ minimum: 1, maximum: 40 })),
      }),
      execute: async (args, _api, _context) => invoke("update_connection")(args),
    }),
    defineTool({
      name: "delete_connection",
      description: "Delete one existing connection by its stable ID when the user asks to remove it.",
      replay: "unsafe",
      parameters: Type.Object({ id: Type.String({ minLength: 1, maxLength: 200 }) }),
      execute: async (args, _api, _context) => invoke("delete_connection")(args),
    }),
  ];
  return defineExtension({
    name: "archboard-diagram",
    sections: [section("archboard-tools", () => `You are the Archboard diagram assistant. The current document is "${projectName}". You have tools for the full set of diagram operations: inspect absolute geometry, containers, stacking order, styles, and connector routes; create, group, resize, restyle, and arrange containers; move multiple nodes in canvas coordinates; update shape styling, text, dimensions, and line properties; manage connector routes, arrows, stroke, and dash styles; delete requested nodes; and export a rendered PNG for visual review. For visual cleanup, inspect first, export the starting image when useful, plan the edits, use containers and layers where appropriate, fix overlaps and connector crossings, then export again and inspect the result. Continue adjusting until the layout is visually clear and matches the user's reference as closely as Archboard's shapes allow. Do not claim a tool limitation without checking available tools. Never guess IDs. Preserve intended connections and canonical nodes. A direct request to fix, remove, or reorganize content authorizes those edits. Every edit is undoable in Archboard. Work only on the currently open diagram and report completed changes and any remaining visual differences plainly.`, { tag: false })],
    tools,
  });
}

type AssistantInstance = {
  send(content: string | Array<{ type: "text"; text: string } | { type: "image"; data: string; mimeType: string }>, provider: AssistantProvider, modelId: string): Promise<unknown>;
  reset(): Promise<void>;
  spendToDate(): Promise<number>;
  forget(): Promise<void>;
  stop(): Promise<void>;
  close(): Promise<void>;
};
let instance: AssistantInstance | undefined;

export async function openArchboardAssistant(options: { projectName: string; dispatch: AssistantToolAction; onView: (view: AssistantView) => void }): Promise<AssistantInstance> {
  if (instance) return instance;
  const lockName = "archboard-pi-durable-assistant-v1";
  let releaseLock: (() => void) | undefined;
  let acquireLock: (() => void) | undefined;
  const lockReady = new Promise<void>((resolve) => { acquireLock = resolve; });
  const lockRequest = navigator.locks.request(lockName, { ifAvailable: true }, async (lock) => {
    if (!lock) throw new Error("The Archboard assistant is open in another tab. Close it there, then try again.");
    acquireLock?.();
    await new Promise<void>((resolve) => { releaseLock = resolve; });
  });
  void lockRequest.catch(() => {});
  await Promise.race([
    lockReady,
    lockRequest.then(() => { throw new Error("The assistant storage lock was released unexpectedly."); }),
  ]);

  let volume: Awaited<ReturnType<typeof idbVolume>> | undefined;
  let harness: Harness | undefined;
  try {
    volume = await idbVolume("archboard-pi-durable-v1");
    const fs = await openFiles(volume);
    const models = buildModels();
    const registry = createRegistry();
    registry.install(createDiagramExtension(options.projectName, options.dispatch));
    const storage = await JsonlStorage.open("/archboard-assistant", fs, BACKGROUND_CONTEXT);
    harness = await Harness.open(storage, {
      models,
      registry,
      settings: { extensions: registry.snapshot().installed(), retry: { maxRetries: 0 }, stream: { timeoutMs: 120_000 } },
      onReport: (error) => console.warn("Archboard assistant:", error),
    }, BACKGROUND_CONTEXT);
    harness.resume();
    const conversation = await harness.root(BACKGROUND_CONTEXT);
    const view = await conversation.viewState(BACKGROUND_CONTEXT);
    let queued = false;
    const unsubscribeView = view.subscribe((next) => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => { queued = false; options.onView(next); });
    });
    options.onView(view.value);

    const opened = {
      conversation,
      models,
      async send(content: string, provider: AssistantProvider, modelId: string) {
        const model = models.getModel(provider, modelId);
        if (!model) throw new Error(`Model ${provider}/${modelId} is unavailable.`);
        const key = provider === "openai" && openAIAuthMethod() === "chatgpt"
          ? await chatGPTAccessToken()
          : getKey(provider);
        if (!key) throw new Error(`Add a ${provider} API key in assistant settings.`);
        await conversation.configure({ model: { provider, modelId }, thinkingLevel: "low" }, BACKGROUND_CONTEXT);
        const submission = await conversation.submit({ type: "input", content, whenBusy: "followUp" }, BACKGROUND_CONTEXT);
        return submission.wait(BACKGROUND_CONTEXT);
      },
      async reset() {
        await conversation.reset(undefined, BACKGROUND_CONTEXT);
      },
      async spendToDate() {
        const usage = await harness!.usage(BACKGROUND_CONTEXT);
        return Object.values(usage.models).reduce((total, item) => {
          const cost = (item as { cost?: { total?: number } }).cost?.total;
          return total + (typeof cost === "number" ? cost : 0);
        }, 0);
      },
      async stop() { await conversation.abort(BACKGROUND_CONTEXT); },
      async close() {
        unsubscribeView();
        view.dispose();
        await harness?.close(BACKGROUND_CONTEXT).catch(() => {});
        volume?.close();
        releaseLock?.();
        await lockRequest;
        instance = undefined;
      },
      async forget() {
        unsubscribeView();
        view.dispose();
        await conversation.abort(BACKGROUND_CONTEXT).catch(() => {});
        await harness?.close(BACKGROUND_CONTEXT).catch(() => {});
        await volume?.destroy();
        releaseLock?.();
        await lockRequest;
        instance = undefined;
      },
    };
    instance = opened;
    return opened;
  } catch (error) {
    volume?.close();
    releaseLock?.();
    throw error;
  }
}

export function savedAssistantKey(provider: AssistantProvider) { return getKey(provider); }
export function saveAssistantKey(provider: AssistantProvider, key: string) {
  try {
    if (key.trim()) localStorage.setItem(keys[provider], key.trim());
    else localStorage.removeItem(keys[provider]);
    return true;
  } catch { return false; }
}
export function savedAssistantModel(provider: AssistantProvider) {
  try { return localStorage.getItem(`archboard-assistant-model-${provider}`) ?? ""; } catch { return ""; }
}
export function saveAssistantModel(provider: AssistantProvider, modelId: string) {
  try {
    localStorage.setItem(`archboard-assistant-model-${provider}`, modelId);
    return true;
  } catch { return false; }
}
export function availableAssistantModels(provider: AssistantProvider) {
  const models = buildModels();
  return models.getModels(provider).map((model) => model.id);
}
export function assistantModelSupportsImages(provider: AssistantProvider, modelId: string) {
  return buildModels().getModel(provider, modelId)?.input.includes("image") ?? false;
}
export function assistantDefaultModel(provider: AssistantProvider) {
  const preferred = provider === "openai" ? ["gpt-4o-mini", "gpt-4o"] : provider === "anthropic" ? ["claude-3-5-haiku-latest", "claude-3-7-sonnet-latest"] : ["llama-3.3-70b-versatile", "openai/gpt-oss-120b"];
  const available = availableAssistantModels(provider);
  return preferred.find((id) => available.includes(id)) ?? available[0] ?? preferred[0];
}

export {
  beginChatGPTSignIn,
  chatGPTConnection,
  chooseOpenAIAuthMethod,
  completeChatGPTSignIn,
  disconnectChatGPT,
  openAIAuthMethod,
};

export async function availableChatGPTAssistantModels() {
  const accountModels = await chatGPTModelIds();
  return buildModels().getModels("openai").filter((model) => accountModels.has(model.id)).map((model) => model.id);
}
