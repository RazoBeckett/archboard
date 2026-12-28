// Ready-to-deploy Cloudflare Durable Object entrypoint for Archboard live collaboration.
// Reuses the exact same runtime-agnostic `ProjectRoom` engine as local dev.
import { ProjectRoom } from "../../api/collaboration/project-room.js";

type CfWebSocket = {
  accept(): void;
  send(data: string): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
  addEventListener(type: "close" | "error", listener: () => void): void;
};

type CfWebSocketPair = { 0: CfWebSocket; 1: CfWebSocket };

declare const WebSocketPair: { new (): CfWebSocketPair };

type CfResponseInit = { status: number; webSocket?: CfWebSocket };

export class ProjectRoomDurableObject {
  private readonly room: ProjectRoom;

  constructor(state: { id: { toString(): string } }) {
    this.room = new ProjectRoom(state.id.toString());
  }

  fetch(request: Request): Response {
    const upgrade = request.headers.get("Upgrade");
    if (upgrade !== "websocket") {
      return new Response("Expected WebSocket upgrade.", { status: 426 });
    }
    const url = new URL(request.url);
    const userId = request.headers.get("x-archboard-user-id") ?? url.searchParams.get("userId") ?? "";
    const email = request.headers.get("x-archboard-user-email") ?? url.searchParams.get("email") ?? "";
    if (!userId) {
      return new Response("Unauthorized.", { status: 401 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();

    const sessionId = crypto.randomUUID();
    const send = (message: unknown) => {
      server.send(JSON.stringify(message));
    };

    server.addEventListener("message", (event) => {
      if (typeof event.data === "string") {
        this.room.handleRawMessage(sessionId, { userId, email }, event.data, send);
      }
    });
    server.addEventListener("close", () => this.room.leave(sessionId));
    server.addEventListener("error", () => this.room.leave(sessionId));

    const init: CfResponseInit = { status: 101, webSocket: client };
    return new Response(null, init);
  }
}
