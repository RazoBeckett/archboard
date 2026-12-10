import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve as resolvePath } from "node:path";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import type { Plugin, ViteDevServer } from "vite";

import env from "./api/env.js";
import fontsApi from "./api/fonts";
import livePresentationApi from "./api/live-presentation";
import profileApi from "./api/profile";
import projectShareApi from "./api/project-share";
import projectsApi from "./api/projects";
import viewArchboardDig from "./api/view-archboard-dig";
import { startChatGPTCallbackServer } from "./scripts/chatgpt-callback-server.mjs";

type DevApiHandler = (req: IncomingMessage, res: ServerResponse, next: () => void) => Promise<void>;
type DevApiRequest = IncomingMessage & { method: string; url: string };

function toDevApiRequest(req: IncomingMessage): DevApiRequest {
  const { method, url } = req;
  if (typeof method !== "string" || typeof url !== "string") {
    throw new Error("Vite provided an incomplete incoming request.");
  }
  return Object.assign(req, { method, url });
}

function registerDevApi(server: ViteDevServer, handler: DevApiHandler): void {
  server.middlewares.use((req, res, next) => {
    void handler(req, res, next);
  });
}

function viewArchboardDigDevApi(): Plugin {
  return {
    name: "view-archboard-dig-dev-api",
    configureServer(server) {
      registerDevApi(server, async (req, res, next) => {
        const [pathname = ""] = (req.url ?? "").split("?");
        if (pathname !== "/view-archboard-dig" && pathname !== "/view-archboard-dig/") {
          next();
          return;
        }
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Access-Control-Allow-Methods", "GET, PUT, OPTIONS");
        res.setHeader(
          "Access-Control-Allow-Headers",
          "Content-Type, Authorization, X-Auth-Token, Accept, Origin, X-Requested-With",
        );
        res.setHeader("Access-Control-Max-Age", "86400");
        if (req.method === "OPTIONS" || req.method === "PUT") {
          await viewArchboardDig(toDevApiRequest(req), res);
          return;
        }
        next();
      });
    },
  };
}

function profileDevApi(): Plugin {
  return {
    name: "profile-dev-api",
    configureServer(server) {
      registerDevApi(server, async (req, res, next) => {
        const [pathname = ""] = (req.url ?? "").split("?");
        if (!/^\/([a-f0-9]{32})\/profile\/?$/.test(pathname)) {
          next();
          return;
        }
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Archboard-Email");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
        await profileApi(toDevApiRequest(req), res);
      });
    },
  };
}

function projectsDevApi(): Plugin {
  return {
    name: "projects-dev-api",
    configureServer(server) {
      registerDevApi(server, async (req, res, next) => {
        const [pathname = ""] = (req.url ?? "").split("?");
        if (pathname !== "/api/projects") {
          next();
          return;
        }
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
        await projectsApi(toDevApiRequest(req), res);
      });
    },
  };
}
function fontsDevApi(): Plugin {
  return {
    name: "fonts-dev-api",
    configureServer(server) {
      registerDevApi(server, async (req, res, next) => {
        const [pathname = ""] = (req.url ?? "").split("?");
        if (pathname !== "/api/fonts") {
          next();
          return;
        }
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type");
        if (req.method === "OPTIONS") {
          res.statusCode = 204;
          res.end();
          return;
        }
        await fontsApi(toDevApiRequest(req), res);
      });
    },
  };
}
function projectShareDevApi(): Plugin {
  return {
    name: "project-share-dev-api",
    configureServer(server) {
      registerDevApi(server, async (req, res, next) => {
        const [pathname = ""] = (req.url ?? "").split("?");
        if (
          pathname !== "/api/project-share" &&
          !/^\/[a-f0-9]{32}\/live\/img\/(svg|png)\/[^/]+\.(svg|png)\/?$/.test(pathname)
        ) {
          next();
          return;
        }
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
        await projectShareApi(toDevApiRequest(req), res);
      });
    },
  };
}

function livePresentationDevApi(): Plugin {
  return {
    name: "live-presentation-dev-api",
    configureServer(server) {
      registerDevApi(server, async (req, res, next) => {
        const [pathname = ""] = (req.url ?? "").split("?");
        const isSettings = pathname === "/api/live-presentation";
        const isPage = /^\/live\/presentation\/[^/]+\/?$/.test(pathname);
        if (!isSettings && !isPage) {
          next();
          return;
        }
        const wantsJson =
          String(req.headers.accept ?? "").includes("application/json") || (req.url ?? "").includes("response=json");
        if (isPage && req.method === "GET" && !wantsJson) {
          next();
          return;
        }
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Accept");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        await livePresentationApi(toDevApiRequest(req), res);
      });
    },
  };
}

function chatgptCallbackDevServer(): Plugin {
  let callback: Awaited<ReturnType<typeof startChatGPTCallbackServer>> = null;
  const handle = (
    req: { url?: string | undefined },
    res: { setHeader: (name: string, value: string) => void; end: (body: string) => void },
    next: () => void,
  ) => {
    if (!(req.url ?? "").startsWith("/__archboard/chatgpt-callback")) {
      next();
      return;
    }
    res.setHeader("content-type", "application/json");
    res.setHeader("cache-control", "no-store");
    res.end(JSON.stringify(callback ? callback.readStatus() : { available: false, redirectUri: null, callback: null }));
  };
  const start = async () => {
    callback = await startChatGPTCallbackServer();
    if (callback) {
      process.stdout.write(`[ChatGPT sign-in] callback listening at ${callback.redirectUri}\n`);
    } else {
      process.stderr.write(
        "[ChatGPT sign-in] no free callback port (1456-1460); sign-in will ask for the redirect URL\n",
      );
    }
  };
  return {
    name: "archboard-chatgpt-callback",
    async configureServer(server) {
      await start();
      server.middlewares.use((req, res, next) => handle(req, res, next));
      server.httpServer?.once("close", () => {
        void callback?.close();
      });
    },
    async configurePreviewServer(server) {
      await start();
      server.middlewares.use((req, res, next) => handle(req, res, next));
      server.httpServer?.once("close", () => {
        void callback?.close();
      });
    },
  };
}

type AppDefine = {
  "import.meta.env.NODE_ENV": string;
  "import.meta.env.ARCHBOARD_WORKOS_CLIENT_ID"?: string;
};

export default defineConfig(() => {
  const define: AppDefine = {
    "import.meta.env.NODE_ENV": JSON.stringify(env.NODE_ENV),
  };
  if (env.workosClientId) {
    define["import.meta.env.ARCHBOARD_WORKOS_CLIENT_ID"] = JSON.stringify(env.workosClientId);
  }
  return {
    define,
    resolve: {
      alias: {
        "@": resolvePath(process.cwd(), "src"),
      },
    },
    plugins: [
      tailwindcss(),
      react(),
      viewArchboardDigDevApi(),
      projectsDevApi(),
      fontsDevApi(),
      profileDevApi(),
      projectShareDevApi(),
      livePresentationDevApi(),
      chatgptCallbackDevServer(),
    ],
    build: { sourcemap: true },
  };
});
