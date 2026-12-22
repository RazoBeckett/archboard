import { Data, Effect } from "effect";

export class FileReadError extends Data.TaggedError("FileReadError")<{ cause: unknown }> {}

export function readDataUrl(file: File) {
  return Effect.callback<string, FileReadError>((resume) => {
    const reader = new FileReader();
    reader.onload = () =>
      resume(
        typeof reader.result === "string"
          ? Effect.succeed(reader.result)
          : Effect.fail(new FileReadError({ cause: reader.result })),
      );
    reader.onerror = () => resume(Effect.fail(new FileReadError({ cause: reader.error })));
    reader.readAsDataURL(file);
    return Effect.sync(() => reader.abort());
  }).pipe(Effect.withSpan("file.readDataUrl"));
}
export function readText(file: File) {
  return Effect.tryPromise({ try: () => file.text(), catch: (cause) => new FileReadError({ cause }) }).pipe(
    Effect.withSpan("file.readText"),
  );
}
