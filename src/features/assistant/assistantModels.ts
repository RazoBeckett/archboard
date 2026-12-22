import { Data, Effect } from "effect";

import type { loadAssistantModule } from "./assistantLoader";

type ModelCatalog = Pick<
  Awaited<ReturnType<typeof loadAssistantModule>>,
  | "savedAssistantProvider"
  | "savedAssistantModel"
  | "saveAssistantModel"
  | "availableAssistantModels"
  | "availableChatGPTAssistantModels"
  | "assistantDefaultModel"
  | "openAIAuthMethod"
  | "chatGPTConnection"
>;

class AssistantModelError extends Data.TaggedError("AssistantModelError")<{ message: string; cause?: unknown }> {}

function modelError(cause: unknown) {
  return new AssistantModelError({
    cause,
    message: cause instanceof Error ? cause.message : "Could not load assistant models.",
  });
}

export function assistantModelSelection<T extends ModelCatalog>(load: () => Promise<T>) {
  return Effect.gen(function* () {
    const module = yield* Effect.tryPromise({ try: load, catch: modelError }).pipe(
      Effect.withSpan("assistant.loadModule"),
    );
    const provider = module.savedAssistantProvider();
    const models = yield* (
      provider === "openai" && module.openAIAuthMethod() === "chatgpt" && module.chatGPTConnection().connected
        ? Effect.tryPromise({ try: () => module.availableChatGPTAssistantModels(), catch: modelError })
        : Effect.try({ try: () => module.availableAssistantModels(provider), catch: modelError })
    ).pipe(Effect.withSpan("assistant.availableModels"));
    const saved = module.savedAssistantModel(provider);
    const fallback = module.assistantDefaultModel(provider);
    const selected = models.includes(saved) ? saved : models.includes(fallback) ? fallback : models[0];
    if (!selected) {
      return yield* new AssistantModelError({
        message: "No models are available for the selected assistant provider.",
      });
    }
    return { module, provider, models, selected };
  }).pipe(Effect.withSpan("assistant.selectModel"));
}
