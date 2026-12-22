import { Data, Effect } from "effect";

class ClipboardError extends Data.TaggedError("ClipboardError")<{ message: string; cause?: unknown }> {}
function clipboardError(cause: unknown) {
  return new ClipboardError({
    message: cause instanceof Error ? cause.message : "Clipboard access is unavailable.",
    cause,
  });
}

function copySelection(value: string) {
  return Effect.try({
    try: () => {
      const area = document.createElement("textarea");
      area.value = value;
      area.readOnly = true;
      area.className = "fixed opacity-0";
      document.body.append(area);
      try {
        area.select();
        if (!document.execCommand("copy")) {
          throw new ClipboardError({ message: "Clipboard access is unavailable." });
        }
      } finally {
        area.remove();
      }
    },
    catch: clipboardError,
  }).pipe(Effect.withSpan("clipboard.copySelection"));
}

export function copyText(value: string) {
  return Effect.tryPromise({ try: () => navigator.clipboard.writeText(value), catch: clipboardError })
    .pipe(Effect.withSpan("clipboard.writeText"))
    .pipe(Effect.catch(() => copySelection(value)));
}

export function copyPng(data: string) {
  return Effect.gen(function* () {
    const response = yield* Effect.tryPromise({ try: (signal) => fetch(data, { signal }), catch: clipboardError }).pipe(
      Effect.withSpan("clipboard.fetchImage"),
    );
    const blob = yield* Effect.tryPromise({ try: () => response.blob(), catch: clipboardError }).pipe(
      Effect.withSpan("clipboard.readImage"),
    );
    yield* Effect.tryPromise({
      try: () => navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]),
      catch: clipboardError,
    }).pipe(Effect.withSpan("clipboard.writeImage"));
  }).pipe(Effect.withSpan("clipboard.copyPng"));
}
