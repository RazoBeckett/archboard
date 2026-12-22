import { Cause, Data, Effect, Schema } from "effect";

export interface RequestStream {
  [Symbol.asyncIterator]?: (() => AsyncIterator<unknown>) | undefined;
}
export type ApiRequest = RequestStream & {
  method?: string | undefined;
  url?: string | undefined;
  headers: Record<string, string | Array<string> | undefined>;
  body?: unknown;
  query?: Record<string, string | Array<string> | undefined>;
};
export type ApiResponse = {
  statusCode: number;
  setHeader: (name: string, value: string) => void;
  end: (body?: string | Buffer) => void;
};

export class RequestError extends Data.TaggedError("RequestError")<{
  message: string;
  status: number;
  cause?: unknown;
}> {}
export function badRequest(cause: unknown) {
  return new RequestError({ status: 400, message: cause instanceof Error ? cause.message : "Invalid request.", cause });
}
export const decodeMetadata = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown));

export function header(req: ApiRequest, name: string) {
  const value = req.headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}
export function sendJson(res: ApiResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

export function runHandler<E>(res: ApiResponse, program: Effect.Effect<void, E>, fallback = 500) {
  return Effect.runPromise(
    program.pipe(
      Effect.catchCause((cause) =>
        Effect.sync(() => {
          const error = Cause.squash(cause);
          const status = error instanceof RequestError ? error.status : error instanceof SyntaxError ? 400 : fallback;
          sendJson(res, status, {
            ok: false,
            error: error instanceof Error ? error.message : "Unexpected server error.",
          });
        }),
      ),
    ),
  );
}

export function readBody(req: ApiRequest) {
  return Effect.gen(function* () {
    if (Buffer.isBuffer(req.body)) {
      return req.body;
    }
    if (typeof req.body === "string") {
      return Buffer.from(req.body);
    }
    if (req.body && typeof req.body === "object") {
      return yield* Effect.try({ try: () => Buffer.from(JSON.stringify(req.body)), catch: badRequest });
    }
    const iterator = req[Symbol.asyncIterator]?.();
    if (!iterator) {
      return yield* new RequestError({ status: 400, message: "Request body is not an async iterable." });
    }
    const chunks: Array<Buffer> = [];
    while (true) {
      const next = yield* Effect.tryPromise({ try: () => iterator.next(), catch: badRequest }).pipe(
        Effect.withSpan("request.readChunk"),
      );
      if (next.done) {
        return Buffer.concat(chunks);
      }
      const chunk: unknown = next.value;
      if (!Buffer.isBuffer(chunk) && typeof chunk !== "string") {
        return yield* new RequestError({ status: 400, message: "Request body chunks must be buffers or strings." });
      }
      chunks.push(Buffer.from(chunk));
    }
  }).pipe(Effect.withSpan("request.readBody"));
}
