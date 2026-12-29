import {
  COLLAB_PROTOCOL_VERSION,
  collaboratorColor,
  decodeClientMessage,
} from "../../src/features/collaboration/collaboration-protocol.js";
import type {
  ClientMessage,
  CollabOperation,
  PeerPresence,
  ServerMessage,
} from "../../src/features/collaboration/collaboration-protocol.js";

export type RoomSend = (message: ServerMessage) => void;

type DiagramSnapshot = {
  nodes: Array<unknown>;
  edges: Array<unknown>;
  referenceImage: unknown;
};

type RoomSession = {
  sessionId: string;
  userId: string;
  send: RoomSend;
  peer: PeerPresence;
};

const MAX_SEEN_OP_IDS = 1000;

const EPHEMERAL_NODE_KEYS = new Set(["selected", "dragging"]);
const EPHEMERAL_EDGE_KEYS = new Set(["selected"]);

function stripKeys(value: unknown, keys: ReadonlySet<string>) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return value;
  }
  return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.has(key)));
}

function sanitizeDiagramSnapshot(snapshot: DiagramSnapshot): DiagramSnapshot {
  return {
    nodes: snapshot.nodes.map((node) => stripKeys(node, EPHEMERAL_NODE_KEYS)),
    edges: snapshot.edges.map((edge) => stripKeys(edge, EPHEMERAL_EDGE_KEYS)),
    referenceImage: snapshot.referenceImage ?? null,
  };
}

function hasStringId(value: unknown): value is { id: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "id" in value &&
    typeof value.id === "string"
  );
}

/**
 * Runtime-agnostic authoritative collaboration room modeled after tldraw's TLSocketRoom.
 * Runs identically inside the Vite dev WebSocket middleware, a Node.js server,
 * or a Cloudflare Durable Object.
 */
export class ProjectRoom {
  readonly projectId: string;
  private readonly sessions = new Map<string, RoomSession>();
  private readonly seenOpIds = new Set<string>();
  private readonly seenOpOrder: Array<string> = [];
  private revision = 0;
  private snapshot: DiagramSnapshot | null = null;

  constructor(projectId: string) {
    this.projectId = projectId;
  }

  get size() {
    return this.sessions.size;
  }

  get currentRevision() {
    return this.revision;
  }

  get currentSnapshot(): DiagramSnapshot | null {
    return this.snapshot;
  }

  handleRawMessage(
    sessionId: string,
    authenticatedUser: { userId: string; email: string; name?: string },
    raw: string,
    send: RoomSend,
  ): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      send({ type: "error", message: "Invalid JSON message." });
      return;
    }
    const decoded = decodeClientMessage(parsed);
    if (decoded._tag === "None") {
      send({ type: "error", message: "Invalid collaboration message." });
      return;
    }
    this.handleMessage(sessionId, authenticatedUser, decoded.value, send);
  }

  handleMessage(
    sessionId: string,
    authenticatedUser: { userId: string; email: string; name?: string },
    message: ClientMessage,
    send: RoomSend,
  ): void {
    if (message.type === "ping") {
      send({ type: "pong" });
      return;
    }

    if (message.type === "join") {
      if (message.protocolVersion !== COLLAB_PROTOCOL_VERSION) {
        send({ type: "error", message: "Unsupported collaboration protocol version." });
        return;
      }
      if (!this.snapshot && message.initialDiagram) {
        this.snapshot = sanitizeDiagramSnapshot({
          nodes: [...message.initialDiagram.nodes],
          edges: [...message.initialDiagram.edges],
          referenceImage: message.initialDiagram.referenceImage ?? null,
        });
      }
      const displayName =
        authenticatedUser.name?.trim() ||
        message.user.name.trim() ||
        authenticatedUser.email.split("@")[0] ||
        "Collaborator";
      const peer: PeerPresence = {
        sessionId,
        userId: authenticatedUser.userId,
        name: displayName,
        email: authenticatedUser.email,
        color: collaboratorColor(authenticatedUser.userId || authenticatedUser.email),
        cursor: null,
        selectedNodeIds: [],
      };
      this.sessions.set(sessionId, { sessionId, userId: authenticatedUser.userId, send, peer });

      const otherPeers: Array<PeerPresence> = [];
      for (const [id, session] of this.sessions) {
        if (id !== sessionId) {
          otherPeers.push(session.peer);
        }
      }

      send({
        type: "snapshot",
        sessionId,
        revision: this.revision,
        hasDiagram: this.snapshot !== null,
        nodes: this.snapshot ? this.snapshot.nodes : [],
        edges: this.snapshot ? this.snapshot.edges : [],
        referenceImage: this.snapshot ? this.snapshot.referenceImage : null,
        peers: otherPeers,
      });

      this.broadcastExcept(sessionId, { type: "peer_joined", peer });
      return;
    }

    const session = this.sessions.get(sessionId);
    if (!session) {
      send({ type: "error", message: "Join the project room before sending updates." });
      return;
    }

    if (message.type === "presence") {
      const updatedPeer: PeerPresence = {
        ...session.peer,
        cursor: message.cursor ?? session.peer.cursor,
        selectedNodeIds: [...message.selectedNodeIds],
      };
      session.peer = updatedPeer;
      this.broadcastExcept(sessionId, { type: "presence", peer: updatedPeer });
      return;
    }

    // Operation message: deduplicate by opId, advance authoritative revision, apply, ack, broadcast.
    if (this.seenOpIds.has(message.opId)) {
      send({ type: "ack", opId: message.opId, revision: this.revision });
      return;
    }
    this.recordOpId(message.opId);
    this.applyOperation(message.op);
    this.revision += 1;

    send({ type: "ack", opId: message.opId, revision: this.revision });
    this.broadcastExcept(sessionId, {
      type: "patch",
      revision: this.revision,
      opId: message.opId,
      senderSessionId: sessionId,
      op: message.op,
    });
  }

  leave(sessionId: string): void {
    const existed = this.sessions.delete(sessionId);
    if (existed) {
      this.broadcastExcept(sessionId, { type: "peer_left", sessionId });
    }
  }

  private applyOperation(op: CollabOperation): void {
    if (op.type === "diagram.sync") {
      this.snapshot = sanitizeDiagramSnapshot({
        nodes: [...op.nodes],
        edges: [...op.edges],
        referenceImage: op.referenceImage ?? null,
      });
      return;
    }
    if (op.type === "nodes.position" && this.snapshot) {
      const updatesById = new Map(op.updates.map((update) => [update.id, update]));
      this.snapshot = {
        ...this.snapshot,
        nodes: this.snapshot.nodes.map((node) => {
          if (!hasStringId(node)) {
            return node;
          }
          const update = updatesById.get(node.id);
          if (!update) {
            return node;
          }
          if (update.parentId !== undefined) {
            return {
              ...node,
              position: { x: update.position.x, y: update.position.y },
              parentId: update.parentId ?? undefined,
            };
          }
          return {
            ...node,
            position: { x: update.position.x, y: update.position.y },
          };
        }),
      };
    }
  }

  private recordOpId(opId: string): void {
    this.seenOpIds.add(opId);
    this.seenOpOrder.push(opId);
    if (this.seenOpOrder.length > MAX_SEEN_OP_IDS) {
      const oldest = this.seenOpOrder.shift();
      if (oldest) {
        this.seenOpIds.delete(oldest);
      }
    }
  }

  private broadcastExcept(senderSessionId: string, message: ServerMessage): void {
    for (const [id, session] of this.sessions) {
      if (id !== senderSessionId) {
        session.send(message);
      }
    }
  }
}

export class RoomRegistry {
  private readonly rooms = new Map<string, ProjectRoom>();

  getOrCreate(projectId: string): ProjectRoom {
    const existing = this.rooms.get(projectId);
    if (existing) {
      return existing;
    }
    const created = new ProjectRoom(projectId);
    this.rooms.set(projectId, created);
    return created;
  }

  deleteIfEmpty(projectId: string): void {
    const room = this.rooms.get(projectId);
    if (room && room.size === 0) {
      this.rooms.delete(projectId);
    }
  }
}
