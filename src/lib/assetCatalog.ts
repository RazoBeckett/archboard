import { Data, Effect, Schema, Semaphore } from "effect";

export class CatalogError extends Data.TaggedError("CatalogError")<{ cause: unknown }> {}
function unavailable(cause: unknown) {
  return new CatalogError({ cause });
}

export function fetchCatalogJson<T>(url: string | URL, schema: Schema.Decoder<T>) {
  return Effect.gen(function* () {
    const response = yield* Effect.tryPromise({ try: (signal) => fetch(url, { signal }), catch: unavailable }).pipe(
      Effect.withSpan("catalog.fetch"),
    );
    if (!response.ok) {
      return yield* unavailable(response.status);
    }
    const json: unknown = yield* Effect.tryPromise({ try: () => response.json(), catch: unavailable }).pipe(
      Effect.withSpan("catalog.readResponse"),
    );
    return yield* Schema.decodeUnknownEffect(schema)(json).pipe(Effect.mapError(unavailable));
  }).pipe(Effect.withSpan("catalog.request"));
}

// Share a successful catalog for the session. A failed load must allow another attempt.
export function cacheCatalog<T, E>(load: Effect.Effect<T, E>) {
  const lock = Semaphore.makeUnsafe(1);
  let value: T | undefined;
  return lock
    .withPermits(1)(
      Effect.gen(function* () {
        value ??= yield* load;
        return value;
      }),
    )
    .pipe(Effect.withSpan("catalog.load"));
}
