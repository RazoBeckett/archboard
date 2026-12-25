import { createServer } from "node:http";
import type { Server, ServerResponse } from "node:http";

/**
 * ChatGPT plan sign-in only accepts `http://127.0.0.1:<port>/auth/callback`
 * as a redirect (the host and path are fixed, only the port may vary). A web
 * page cannot listen on a port, so this tiny loopback server catches the
 * redirect and hands the URL back to the Archboard tab that started the
 * sign-in.
 *
 * Two mechanisms are used because browsers differ: the callback page posts the
 * URL to its opener (instant), and the URL is also stored so the app can pick
 * it up by polling the status endpoint (works even when the sign-in window was
 * opened as a normal tab or the opener was severed by the identity provider).
 */
export const CHATGPT_CALLBACK_PATH = "/auth/callback";
export const CHATGPT_CALLBACK_HOST = "127.0.0.1";
export const CHATGPT_CALLBACK_PORTS = [1456, 1457, 1458, 1459, 1460];
export const CHATGPT_STATUS_PATH = "/__archboard/chatgpt-callback";

export type ChatGPTCallbackStatus = {
  available: boolean;
  redirectUri: string | null;
  callback: { url: string; at: number } | null;
};

type ChatGPTCallbackServer = {
  port: number;
  redirectUri: string;
  readStatus: () => ChatGPTCallbackStatus;
  close: () => Promise<void>;
};

function callbackPage(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Archboard · ChatGPT sign-in</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f3f8f8; color: #17313d; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 30rem; padding: 2rem; text-align: center; }
  h1 { margin: 0 0 .6rem; font-size: 1.05rem; letter-spacing: -.01em; }
  p { margin: 0; color: #5d737b; font-size: .85rem; line-height: 1.6; }
</style>
</head>
<body>
<main>
  <h1>Finishing sign-in…</h1>
  <p id="detail">Return to Archboard — this window closes by itself.</p>
</main>
<script>
  (function () {
    var url = window.location.href;
    var opener = null;
    try { opener = window.opener; } catch (error) { opener = null; }
    if (opener) {
      try { opener.postMessage({ type: "archboard-chatgpt-callback", url: url }, "*"); } catch (error) {}
      setTimeout(function () { window.close(); }, 700);
    } else {
      var detail = document.getElementById("detail");
      if (url.indexOf("error=") !== -1) {
        detail.textContent = "OpenAI did not complete the sign-in. Return to Archboard and start again.";
      } else {
        detail.textContent = "Return to the Archboard tab — it finishes connecting on its own. You can close this tab.";
      }
    }
  })();
</script>
</body>
</html>`;
}

function listen(server: Server, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (error: Error) => {
      server.removeListener("listening", onListening);
      reject(error);
    };
    const onListening = () => {
      server.removeListener("error", onError);
      resolve();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, CHATGPT_CALLBACK_HOST);
  });
}

function json(response: ServerResponse, status: number, body: ChatGPTCallbackStatus | { ok: true }): void {
  response.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
  });
  response.end(JSON.stringify(body));
}

/**
 * Starts the loopback callback listener on the first free port. Returns the
 * redirect URI to send to OpenAI plus a status reader, or null when every
 * candidate port is taken.
 */
export async function startChatGPTCallbackServer({
  ports = CHATGPT_CALLBACK_PORTS,
}: { ports?: Array<number> } = {}): Promise<ChatGPTCallbackServer | null> {
  for (const port of ports) {
    let callback: { url: string; at: number } | null = null;
    const redirectUri = `http://${CHATGPT_CALLBACK_HOST}:${port}${CHATGPT_CALLBACK_PATH}`;
    const server = createServer((request, response) => {
      const requestUrl = request.url ?? "/";
      const url = new URL(requestUrl, `http://${CHATGPT_CALLBACK_HOST}:${port}`);

      if (url.pathname === CHATGPT_STATUS_PATH) {
        if (request.method === "OPTIONS") {
          response.writeHead(204, {
            "access-control-allow-origin": "*",
            "access-control-allow-methods": "GET, POST, OPTIONS",
            "access-control-allow-headers": "content-type",
            "cache-control": "no-store",
          });
          response.end();
          return;
        }
        json(response, 200, { available: true, redirectUri, callback });
        return;
      }
      if (url.pathname === "/health") {
        json(response, 200, { ok: true });
        return;
      }
      if (url.pathname !== CHATGPT_CALLBACK_PATH) {
        response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
        response.end("Not found");
        return;
      }
      callback = { url: `http://${CHATGPT_CALLBACK_HOST}:${port}${requestUrl}`, at: Date.now() };
      response.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "referrer-policy": "no-referrer",
      });
      response.end(callbackPage());
    });
    try {
      await listen(server, port);
    } catch {
      server.close();
      continue;
    }
    return {
      port,
      redirectUri: `http://${CHATGPT_CALLBACK_HOST}:${port}${CHATGPT_CALLBACK_PATH}`,
      readStatus: () => ({ available: true, redirectUri, callback }),
      close: () =>
        new Promise((resolve) => {
          server.close(() => resolve());
        }),
    };
  }
  return null;
}
