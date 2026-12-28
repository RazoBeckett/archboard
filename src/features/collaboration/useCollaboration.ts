import { useCallback, useEffect, useRef, useState } from "react";

import { logger } from "@/lib/logger";

import { COLLAB_PROTOCOL_VERSION, collaboratorColor, decodeServerMessage } from "./collaboration-protocol";
import type { CollabOperation, FlowPoint, NodePositionUpdate, PeerPresence } from "./collaboration-protocol";

export type CollabConnectionStatus = "connecting" | "connected" | "disconnected";

type RemoteDiagramPatch = {
  nodes: Array<unknown>;
  edges: Array<unknown>;
  referenceImage: unknown;
};

type UseCollaborationOptions = {
  enabled: boolean;
  projectId: string;
  userId: string;
  userName: string;
  userEmail: string;
  getAccessToken: () => Promise<string | null>;
  getCurrentDiagram: () => RemoteDiagramPatch;
  onRemoteDiagram: (diagram: RemoteDiagramPatch) => void;
  onRemotePositions: (updates: Array<NodePositionUpdate>) => void;
};

const CURSOR_THROTTLE_MS = 32;
const POSITION_THROTTLE_MS = 32;
const DIAGRAM_DEBOUNCE_MS = 180;
const HEARTBEAT_MS = 25_000;

function stripEphemeralKeys(value: unknown, keys: ReadonlySet<string>) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return value;
  }
  return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.has(key)));
}

const EPHEMERAL_NODE_KEYS = new Set(["selected", "dragging"]);
const EPHEMERAL_EDGE_KEYS = new Set(["selected"]);

function stripEphemeralNode(node: unknown) {
  return stripEphemeralKeys(node, EPHEMERAL_NODE_KEYS);
}

function stripEphemeralEdge(edge: unknown) {
  return stripEphemeralKeys(edge, EPHEMERAL_EDGE_KEYS);
}

function serializeDiagramContent(diagram: RemoteDiagramPatch): string {
  return JSON.stringify({
    nodes: diagram.nodes.map(stripEphemeralNode),
    edges: diagram.edges.map(stripEphemeralEdge),
    referenceImage: diagram.referenceImage ?? null,
  });
}

function buildWebSocketUrl(projectId: string, token: string): string {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const params = new URLSearchParams({ projectId });
  if (token) {
    params.set("token", token);
  }
  return `${protocol}//${window.location.host}/api/collab/ws?${params.toString()}`;
}

export function useCollaboration(options: UseCollaborationOptions) {
  const { enabled, projectId, userId, userName, userEmail } = options;
  const [status, setStatus] = useState<CollabConnectionStatus>(enabled ? "connecting" : "disconnected");
  const [peers, setPeers] = useState<Array<PeerPresence>>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const revisionRef = useRef(0);
  const isApplyingRemoteRef = useRef(false);
  const skipNextDiagramBroadcastRef = useRef(false);
  const lastCursorSentRef = useRef(0);
  const lastCursorRef = useRef<FlowPoint | null>(null);
  const lastSelectedNodeIdsRef = useRef<Array<string>>([]);
  const lastBroadcastContentRef = useRef<string | null>(null);
  const cursorTimerRef = useRef<number | null>(null);
  const pendingCursorRef = useRef<{ cursor: FlowPoint | null; selectedNodeIds: Array<string> } | null>(null);
  const lastPosSentRef = useRef(0);
  const diagramTimerRef = useRef<number | null>(null);
  const pendingDiagramRef = useRef<RemoteDiagramPatch | null>(null);
  const callbacksRef = useRef(options);
  useEffect(() => {
    callbacksRef.current = options;
  }, [options]);

  const sendJson = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const sendOp = useCallback(
    (op: CollabOperation) => {
      const opId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      sendJson({
        type: "op",
        opId,
        baseRevision: revisionRef.current,
        op,
      });
    },
    [sendJson],
  );

  const broadcastCursor = useCallback(
    (cursor: FlowPoint | null) => {
      if (!enabled) {
        return;
      }
      if (cursor === null) {
        return;
      }
      lastCursorRef.current = cursor;
      const selectedNodeIds = lastSelectedNodeIdsRef.current;
      const now = Date.now();
      const elapsed = now - lastCursorSentRef.current;
      if (elapsed < CURSOR_THROTTLE_MS) {
        pendingCursorRef.current = { cursor, selectedNodeIds };
        if (cursorTimerRef.current === null) {
          cursorTimerRef.current = window.setTimeout(() => {
            cursorTimerRef.current = null;
            const pending = pendingCursorRef.current;
            pendingCursorRef.current = null;
            if (pending) {
              lastCursorSentRef.current = Date.now();
              sendJson({
                type: "presence",
                cursor: pending.cursor,
                selectedNodeIds: pending.selectedNodeIds,
              });
            }
          }, CURSOR_THROTTLE_MS - elapsed);
        }
        return;
      }
      if (cursorTimerRef.current !== null) {
        window.clearTimeout(cursorTimerRef.current);
        cursorTimerRef.current = null;
      }
      pendingCursorRef.current = null;
      lastCursorSentRef.current = now;
      sendJson({
        type: "presence",
        cursor,
        selectedNodeIds,
      });
    },
    [enabled, sendJson],
  );

  const broadcastSelection = useCallback(
    (selectedNodeIds: Array<string>) => {
      if (!enabled) {
        return;
      }
      const prev = lastSelectedNodeIdsRef.current;
      if (prev.length === selectedNodeIds.length && prev.every((id, index) => id === selectedNodeIds[index])) {
        return;
      }
      lastSelectedNodeIdsRef.current = selectedNodeIds;
      sendJson({
        type: "presence",
        cursor: lastCursorRef.current,
        selectedNodeIds,
      });
    },
    [enabled, sendJson],
  );

  const broadcastPositions = useCallback(
    (updates: Array<NodePositionUpdate>) => {
      if (!enabled || isApplyingRemoteRef.current || updates.length === 0) {
        return;
      }
      const now = Date.now();
      if (now - lastPosSentRef.current < POSITION_THROTTLE_MS) {
        return;
      }
      lastPosSentRef.current = now;
      sendOp({ type: "nodes.position", updates });
    },
    [enabled, sendOp],
  );

  const broadcastDiagram = useCallback(
    (diagram: RemoteDiagramPatch) => {
      if (!enabled) {
        return;
      }
      if (skipNextDiagramBroadcastRef.current) {
        skipNextDiagramBroadcastRef.current = false;
        return;
      }
      if (isApplyingRemoteRef.current) {
        return;
      }
      const serialized = serializeDiagramContent(diagram);
      if (serialized === lastBroadcastContentRef.current) {
        return;
      }
      lastBroadcastContentRef.current = serialized;
      pendingDiagramRef.current = {
        nodes: diagram.nodes.map(stripEphemeralNode),
        edges: diagram.edges.map(stripEphemeralEdge),
        referenceImage: diagram.referenceImage,
      };
      if (diagramTimerRef.current !== null) {
        window.clearTimeout(diagramTimerRef.current);
      }
      diagramTimerRef.current = window.setTimeout(() => {
        diagramTimerRef.current = null;
        const latest = pendingDiagramRef.current;
        pendingDiagramRef.current = null;
        if (latest && !isApplyingRemoteRef.current && !skipNextDiagramBroadcastRef.current) {
          sendOp({
            type: "diagram.sync",
            nodes: latest.nodes,
            edges: latest.edges,
            referenceImage: latest.referenceImage,
          });
        }
      }, DIAGRAM_DEBOUNCE_MS);
    },
    [enabled, sendOp],
  );

  useEffect(() => {
    if (!enabled || !projectId) {
      return;
    }

    let disposed = false;
    let reconnectTimer: number | null = null;
    let heartbeatTimer: number | null = null;
    let reconnectAttempt = 0;

    const connect = () => {
      if (disposed) {
        return;
      }
      setStatus("connecting");
      void callbacksRef.current
        .getAccessToken()
        .catch(() => null)
        .then((token) => {
          if (disposed) {
            return;
          }
          const ws = new WebSocket(buildWebSocketUrl(projectId, token ?? ""));
          wsRef.current = ws;

          ws.addEventListener("open", () => {
            if (disposed) {
              ws.close();
              return;
            }
            reconnectAttempt = 0;
            setStatus("connected");
            const current = callbacksRef.current.getCurrentDiagram();
            const sanitizedInitial = {
              nodes: current.nodes.map(stripEphemeralNode),
              edges: current.edges.map(stripEphemeralEdge),
              referenceImage: current.referenceImage,
            };
            lastBroadcastContentRef.current = serializeDiagramContent(sanitizedInitial);
            ws.send(
              JSON.stringify({
                type: "join",
                projectId,
                protocolVersion: COLLAB_PROTOCOL_VERSION,
                lastKnownRevision: revisionRef.current,
                user: {
                  userId,
                  name: userName || userEmail.split("@")[0] || "Collaborator",
                  email: userEmail,
                  color: collaboratorColor(userId || userEmail),
                },
                initialDiagram: sanitizedInitial,
              }),
            );
            heartbeatTimer = window.setInterval(() => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: "ping" }));
              }
            }, HEARTBEAT_MS);
          });

          ws.addEventListener("message", (event) => {
            if (typeof event.data !== "string") {
              return;
            }
            let parsed: unknown;
            try {
              parsed = JSON.parse(event.data);
            } catch {
              return;
            }
            const decoded = decodeServerMessage(parsed);
            if (decoded._tag === "None") {
              logger.warn("[collab] Ignored unrecognized server message:", parsed);
              return;
            }
            const message = decoded.value;

            if (message.type === "snapshot") {
              revisionRef.current = message.revision;
              setPeers([...message.peers]);
              if (message.hasDiagram && message.revision > 0) {
                if (diagramTimerRef.current !== null) {
                  window.clearTimeout(diagramTimerRef.current);
                  diagramTimerRef.current = null;
                  pendingDiagramRef.current = null;
                }
                skipNextDiagramBroadcastRef.current = true;
                isApplyingRemoteRef.current = true;
                const incoming = {
                  nodes: message.nodes.map(stripEphemeralNode),
                  edges: message.edges.map(stripEphemeralEdge),
                  referenceImage: message.referenceImage,
                };
                lastBroadcastContentRef.current = serializeDiagramContent(incoming);
                callbacksRef.current.onRemoteDiagram(incoming);
                window.setTimeout(() => {
                  isApplyingRemoteRef.current = false;
                }, 0);
              }
              return;
            }

            if (message.type === "ack") {
              revisionRef.current = Math.max(revisionRef.current, message.revision);
              return;
            }

            if (message.type === "patch") {
              revisionRef.current = Math.max(revisionRef.current, message.revision);
              if (diagramTimerRef.current !== null) {
                window.clearTimeout(diagramTimerRef.current);
                diagramTimerRef.current = null;
                pendingDiagramRef.current = null;
              }
              skipNextDiagramBroadcastRef.current = true;
              isApplyingRemoteRef.current = true;
              if (message.op.type === "diagram.sync") {
                const incoming = {
                  nodes: message.op.nodes.map(stripEphemeralNode),
                  edges: message.op.edges.map(stripEphemeralEdge),
                  referenceImage: message.op.referenceImage,
                };
                lastBroadcastContentRef.current = serializeDiagramContent(incoming);
                callbacksRef.current.onRemoteDiagram(incoming);
              } else if (message.op.type === "nodes.position") {
                callbacksRef.current.onRemotePositions([...message.op.updates]);
              }
              window.setTimeout(() => {
                isApplyingRemoteRef.current = false;
              }, 0);
              return;
            }

            if (message.type === "peer_joined") {
              setPeers((current) => [
                ...current.filter((peer) => peer.sessionId !== message.peer.sessionId),
                message.peer,
              ]);
              if (lastCursorRef.current || lastSelectedNodeIdsRef.current.length > 0) {
                sendJson({
                  type: "presence",
                  cursor: lastCursorRef.current,
                  selectedNodeIds: lastSelectedNodeIdsRef.current,
                });
              }
              return;
            }

            if (message.type === "peer_left") {
              setPeers((current) => current.filter((peer) => peer.sessionId !== message.sessionId));
              return;
            }

            if (message.type === "presence") {
              setPeers((current) => {
                const index = current.findIndex((peer) => peer.sessionId === message.peer.sessionId);
                if (index < 0) {
                  return [...current, message.peer];
                }
                const existing = current[index];
                const next = [...current];
                next[index] =
                  message.peer.cursor === null && existing?.cursor
                    ? { ...message.peer, cursor: existing.cursor }
                    : message.peer;
                return next;
              });
            }
          });

          const scheduleReconnect = () => {
            if (heartbeatTimer !== null) {
              window.clearInterval(heartbeatTimer);
              heartbeatTimer = null;
            }
            if (wsRef.current === ws) {
              wsRef.current = null;
            }
            if (disposed) {
              return;
            }
            setStatus("disconnected");
            const delay = Math.min(1000 * 2 ** reconnectAttempt, 10_000);
            reconnectAttempt += 1;
            reconnectTimer = window.setTimeout(connect, delay);
          };

          ws.addEventListener("close", scheduleReconnect);
          ws.addEventListener("error", () => {
            ws.close();
          });
        });
    };

    connect();

    return () => {
      disposed = true;
      if (cursorTimerRef.current !== null) {
        window.clearTimeout(cursorTimerRef.current);
        cursorTimerRef.current = null;
      }
      if (diagramTimerRef.current !== null) {
        window.clearTimeout(diagramTimerRef.current);
        diagramTimerRef.current = null;
      }
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      if (heartbeatTimer !== null) {
        window.clearInterval(heartbeatTimer);
      }
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
        ws.close();
      }
      setPeers([]);
      setStatus("disconnected");
    };
  }, [enabled, projectId, userId, userName, userEmail, sendJson]);

  return {
    peers,
    status,
    isApplyingRemoteRef,
    broadcastCursor,
    broadcastSelection,
    broadcastPositions,
    broadcastDiagram,
  };
}
