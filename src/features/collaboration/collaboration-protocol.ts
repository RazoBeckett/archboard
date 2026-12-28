import { Schema } from "effect";

export const COLLAB_PROTOCOL_VERSION = 1;

export const COLLAB_COLORS = [
  "#0F766E",
  "#2563EB",
  "#7C3AED",
  "#DB2777",
  "#EA580C",
  "#CA8A04",
  "#16A34A",
  "#0891B2",
] as const;

export function collaboratorColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const index = Math.abs(hash) % COLLAB_COLORS.length;
  return COLLAB_COLORS[index] ?? COLLAB_COLORS[0];
}

export const flowPointSchema = Schema.Struct({
  x: Schema.Finite,
  y: Schema.Finite,
});
export type FlowPoint = typeof flowPointSchema.Type;

export const peerUserSchema = Schema.Struct({
  userId: Schema.String,
  name: Schema.String,
  email: Schema.String,
  color: Schema.String,
});
export type PeerUser = typeof peerUserSchema.Type;

export const peerPresenceSchema = Schema.Struct({
  sessionId: Schema.String,
  userId: Schema.String,
  name: Schema.String,
  email: Schema.String,
  color: Schema.String,
  cursor: Schema.NullOr(flowPointSchema),
  selectedNodeIds: Schema.Array(Schema.String),
});
export type PeerPresence = typeof peerPresenceSchema.Type;

export const nodePositionUpdateSchema = Schema.Struct({
  id: Schema.String,
  position: flowPointSchema,
  parentId: Schema.optional(Schema.NullOr(Schema.String)),
});
export type NodePositionUpdate = typeof nodePositionUpdateSchema.Type;

export const nodesPositionOpSchema = Schema.Struct({
  type: Schema.Literal("nodes.position"),
  updates: Schema.Array(nodePositionUpdateSchema),
});

export const diagramSyncOpSchema = Schema.Struct({
  type: Schema.Literal("diagram.sync"),
  nodes: Schema.Array(Schema.Unknown),
  edges: Schema.Array(Schema.Unknown),
  referenceImage: Schema.Unknown,
});

export const collabOperationSchema = Schema.Union([nodesPositionOpSchema, diagramSyncOpSchema]);
export type CollabOperation = typeof collabOperationSchema.Type;

export const clientJoinMessageSchema = Schema.Struct({
  type: Schema.Literal("join"),
  projectId: Schema.NonEmptyString,
  protocolVersion: Schema.Finite,
  lastKnownRevision: Schema.Finite,
  user: peerUserSchema,
  initialDiagram: Schema.optional(
    Schema.Struct({
      nodes: Schema.Array(Schema.Unknown),
      edges: Schema.Array(Schema.Unknown),
      referenceImage: Schema.Unknown,
    }),
  ),
});

export const clientOpMessageSchema = Schema.Struct({
  type: Schema.Literal("op"),
  opId: Schema.NonEmptyString,
  baseRevision: Schema.Finite,
  op: collabOperationSchema,
});

export const clientPresenceMessageSchema = Schema.Struct({
  type: Schema.Literal("presence"),
  cursor: Schema.NullOr(flowPointSchema),
  selectedNodeIds: Schema.Array(Schema.String),
});

export const clientPingMessageSchema = Schema.Struct({
  type: Schema.Literal("ping"),
});

export const clientMessageSchema = Schema.Union([
  clientJoinMessageSchema,
  clientOpMessageSchema,
  clientPresenceMessageSchema,
  clientPingMessageSchema,
]);
export type ClientMessage = typeof clientMessageSchema.Type;

export const serverSnapshotMessageSchema = Schema.Struct({
  type: Schema.Literal("snapshot"),
  sessionId: Schema.String,
  revision: Schema.Finite,
  hasDiagram: Schema.Boolean,
  nodes: Schema.Array(Schema.Unknown),
  edges: Schema.Array(Schema.Unknown),
  referenceImage: Schema.Unknown,
  peers: Schema.Array(peerPresenceSchema),
});

export const serverAckMessageSchema = Schema.Struct({
  type: Schema.Literal("ack"),
  opId: Schema.String,
  revision: Schema.Finite,
});

export const serverPatchMessageSchema = Schema.Struct({
  type: Schema.Literal("patch"),
  revision: Schema.Finite,
  opId: Schema.String,
  senderSessionId: Schema.String,
  op: collabOperationSchema,
});

export const serverPresenceMessageSchema = Schema.Struct({
  type: Schema.Literal("presence"),
  peer: peerPresenceSchema,
});

export const serverPeerJoinedMessageSchema = Schema.Struct({
  type: Schema.Literal("peer_joined"),
  peer: peerPresenceSchema,
});

export const serverPeerLeftMessageSchema = Schema.Struct({
  type: Schema.Literal("peer_left"),
  sessionId: Schema.String,
});

export const serverErrorMessageSchema = Schema.Struct({
  type: Schema.Literal("error"),
  message: Schema.String,
});

export const serverPongMessageSchema = Schema.Struct({
  type: Schema.Literal("pong"),
});

export const serverMessageSchema = Schema.Union([
  serverSnapshotMessageSchema,
  serverAckMessageSchema,
  serverPatchMessageSchema,
  serverPresenceMessageSchema,
  serverPeerJoinedMessageSchema,
  serverPeerLeftMessageSchema,
  serverErrorMessageSchema,
  serverPongMessageSchema,
]);
export type ServerMessage = typeof serverMessageSchema.Type;

export const decodeClientMessage = Schema.decodeUnknownOption(clientMessageSchema);
export const decodeServerMessage = Schema.decodeUnknownOption(serverMessageSchema);
