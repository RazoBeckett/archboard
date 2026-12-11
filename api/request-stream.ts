export interface RequestStream {
  [Symbol.asyncIterator]?: (() => AsyncIterator<unknown>) | undefined;
}

export async function* requestChunks(request: RequestStream) {
  const iterator = request[Symbol.asyncIterator];
  if (!iterator) {
    throw new TypeError("Request body is not an async iterable.");
  }
  const stream = { [Symbol.asyncIterator]: () => iterator.call(request) };
  for await (const chunk of stream) {
    if (!Buffer.isBuffer(chunk) && typeof chunk !== "string") {
      throw new TypeError("Request body chunks must be buffers or strings.");
    }
    yield chunk;
  }
}
