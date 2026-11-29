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
import { idbVolume, openFiles } from "./assistantFiles";

export type AssistantProvider = "openai" | "anthropic" | "groq";
export type AssistantToolName = "inspect_diagram" | "add_node" | "update_node" | "delete_node" | "connect_nodes";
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
      const key = getKey(provider);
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
      description: "Read the currently open Archboard diagram. Use this when element IDs or structure are unknown. Read-only.",
      replay: "safe",
      parameters: Type.Object({}),
      execute: async (_args, _api, _context) => textResult(await dispatch("inspect_diagram", {})),
    }),
    defineTool({
      name: "add_node",
      description: "Add one labeled rectangle to the open diagram at an optional canvas position. Returns its stable node ID.",
      replay: "unsafe",
      parameters: Type.Object({ label: Type.String({ minLength: 1, maxLength: 160 }), x: Type.Optional(Type.Number()), y: Type.Optional(Type.Number()) }),
      execute: async (args, _api, _context) => invoke("add_node")(args),
    }),
    defineTool({
      name: "update_node",
      description: "Rename one existing node using its stable ID. Other node properties are unchanged.",
      replay: "unsafe",
      parameters: Type.Object({ id: Type.String({ minLength: 1, maxLength: 200 }), label: Type.String({ minLength: 1, maxLength: 160 }) }),
      execute: async (args, _api, _context) => invoke("update_node")(args),
    }),
    defineTool({
      name: "delete_node",
      description: "Delete one node and its connected edges. Archboard asks the user to confirm before deleting.",
      replay: "unsafe",
      parameters: Type.Object({ id: Type.String({ minLength: 1, maxLength: 200 }) }),
      execute: async (args, _api, _context) => invoke("delete_node")(args),
    }),
    defineTool({
      name: "connect_nodes",
      description: "Connect two existing nodes by stable ID. Returns the new edge ID.",
      replay: "unsafe",
      parameters: Type.Object({ source: Type.String({ minLength: 1, maxLength: 200 }), target: Type.String({ minLength: 1, maxLength: 200 }), label: Type.Optional(Type.String({ maxLength: 120 })) }),
      execute: async (args, _api, _context) => invoke("connect_nodes")(args),
    }),
  ];
  return defineExtension({
    name: "archboard-diagram",
    sections: [section("archboard-tools", () => `You are the Archboard diagram assistant. The current document is "${projectName}". Tools are task-level: inspect_diagram is read-only; add_node, update_node, and connect_nodes make narrow edits; delete_node removes one node and its edges after an explicit user confirmation. Inspect before editing when IDs or structure are unknown. Never guess IDs. Work only on the currently open diagram, make requested changes, and summarize the exact changes and IDs. No code execution, page access, or server-side editing is available.`, { tag: false })],
    tools,
  });
}

type AssistantInstance = {
      send(content: string, provider: AssistantProvider, modelId: string): Promise<unknown>;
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
        const key = getKey(provider);
        if (!key) throw new Error(`Add a ${provider} API key in assistant settings.`);
        await conversation.configure({ model: { provider, modelId }, thinkingLevel: "low" }, BACKGROUND_CONTEXT);
        const submission = await conversation.submit({ type: "input", content, whenBusy: "followUp" }, BACKGROUND_CONTEXT);
        return submission.wait(BACKGROUND_CONTEXT);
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
export function availableAssistantModels(provider: AssistantProvider) {
  const models = buildModels();
  return models.getModels(provider).map((model) => model.id);
}
export function assistantDefaultModel(provider: AssistantProvider) {
  const preferred = provider === "openai" ? ["gpt-4o-mini", "gpt-4o"] : provider === "anthropic" ? ["claude-3-5-haiku-latest", "claude-3-7-sonnet-latest"] : ["llama-3.3-70b-versatile", "openai/gpt-oss-120b"];
  const available = availableAssistantModels(provider);
  return preferred.find((id) => available.includes(id)) ?? available[0] ?? preferred[0];
}
