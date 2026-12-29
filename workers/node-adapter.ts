import type { ApiRequest, ApiResponse } from "../api/_request-stream.js";

export type ApiHandler = (req: ApiRequest, res: ApiResponse) => void | Promise<void>;

/**
 * Adapts a Web Standard Fetch `Request` to Archboard's existing `ApiRequest`/`ApiResponse`
 * handler contract so API handlers run unchanged on Cloudflare Workers.
 */
export async function runApiHandler(handler: ApiHandler, request: Request, rewrittenPath?: string): Promise<Response> {
  const url = new URL(request.url);
  const pathWithSearch = rewrittenPath ?? `${url.pathname}${url.search}`;
  const headers: Record<string, string | Array<string> | undefined> = {};
  request.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  const query: Record<string, string | Array<string> | undefined> = {};
  const targetUrl = new URL(pathWithSearch, url.origin);
  targetUrl.searchParams.forEach((value, key) => {
    const existing = query[key];
    if (existing === undefined) {
      query[key] = value;
    } else if (Array.isArray(existing)) {
      existing.push(value);
    } else {
      query[key] = [existing, value];
    }
  });

  const method = request.method.toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
  const bodyBuffer = hasBody ? Buffer.from(await request.arrayBuffer()) : undefined;

  const req: ApiRequest = {
    method,
    url: pathWithSearch,
    headers,
    query,
  };
  if (bodyBuffer !== undefined) {
    req.body = bodyBuffer;
  }

  let statusCode = 200;
  const responseHeaders = new Headers();
  const chunks: Array<Uint8Array> = [];
  let finished = false;
  let resolveDone: (() => void) | undefined;
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });

  const res: ApiResponse = {
    get statusCode() {
      return statusCode;
    },
    set statusCode(value: number) {
      statusCode = value;
    },
    setHeader(name: string, value: string) {
      responseHeaders.set(name, value);
    },
    end(body?: string | Buffer) {
      if (body !== undefined) {
        chunks.push(typeof body === "string" ? new TextEncoder().encode(body) : new Uint8Array(body));
      }
      if (!finished) {
        finished = true;
        resolveDone?.();
      }
    },
  };

  await handler(req, res);
  if (!finished) {
    await done;
  }

  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new Response(statusCode === 204 || statusCode === 304 || method === "HEAD" ? null : merged, {
    status: statusCode,
    headers: responseHeaders,
  });
}
