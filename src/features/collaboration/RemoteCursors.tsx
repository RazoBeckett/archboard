import { useNodes, useViewport } from "@xyflow/react";
import type { Node } from "@xyflow/react";

import type { PeerPresence } from "./collaboration-protocol";

const SELECTION_PADDING_PX = 4;

function getAbsoluteNodePosition(node: Node, nodesById: Map<string, Node>) {
  let x = node.position.x;
  let y = node.position.y;
  let parentId = node.parentId;
  const visited = new Set<string>([node.id]);
  while (parentId && !visited.has(parentId)) {
    visited.add(parentId);
    const parent = nodesById.get(parentId);
    if (!parent) {
      break;
    }
    x += parent.position.x;
    y += parent.position.y;
    parentId = parent.parentId;
  }
  return { x, y };
}

function getNodeDimensions(node: Node): { width: number; height: number } | null {
  const width = node.measured?.width ?? (typeof node.width === "number" ? node.width : undefined);
  const height = node.measured?.height ?? (typeof node.height === "number" ? node.height : undefined);
  if (typeof width !== "number" || typeof height !== "number" || width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
}

function getLineSelectionInfo(node: Node) {
  if (typeof node.data !== "object" || node.data === null) {
    return null;
  }
  const kind = "kind" in node.data ? node.data.kind : undefined;
  if (kind !== "line") {
    return null;
  }
  const rawAngle = "lineAngle" in node.data ? node.data.lineAngle : undefined;
  const lineAngle = typeof rawAngle === "number" && Number.isFinite(rawAngle) ? rawAngle : 0;
  return { lineAngle };
}

/**
 * Renders live remote collaborator cursors and selected-shape outer-line highlights
 * converted from flow coordinates into the viewer's current screen viewport.
 */
export function RemoteCursors({ peers }: { peers: Array<PeerPresence> }) {
  const viewport = useViewport();
  const nodes = useNodes();
  const visibleCursorPeers = peers.filter((peer) => peer.cursor !== null);
  const selectionPeers = peers.filter((peer) => peer.selectedNodeIds.length > 0);
  if (visibleCursorPeers.length === 0 && selectionPeers.length === 0) {
    return null;
  }

  const nodesById = new Map(nodes.map((node) => [node.id, node]));

  return (
    <div
      data-remote-cursors=""
      className="pointer-events-none absolute inset-0 z-[45] overflow-hidden"
      aria-hidden="true"
    >
      {selectionPeers.flatMap((peer) =>
        peer.selectedNodeIds.map((nodeId) => {
          const node = nodesById.get(nodeId);
          if (!node) {
            return null;
          }
          const dimensions = getNodeDimensions(node);
          if (!dimensions) {
            return null;
          }
          const absolute = getAbsoluteNodePosition(node, nodesById);
          const lineInfo = getLineSelectionInfo(node);

          if (lineInfo) {
            const centerX = (absolute.x + dimensions.width / 2) * viewport.zoom + viewport.x;
            const centerY = (absolute.y + dimensions.height / 2) * viewport.zoom + viewport.y;
            const length = dimensions.width * viewport.zoom + SELECTION_PADDING_PX * 2;
            const angleRad = (lineInfo.lineAngle * Math.PI) / 180;
            const halfLen = (dimensions.width * viewport.zoom) / 2;
            const startX = centerX - Math.cos(angleRad) * halfLen;
            const startY = centerY - Math.sin(angleRad) * halfLen;
            const endX = centerX + Math.cos(angleRad) * halfLen;
            const endY = centerY + Math.sin(angleRad) * halfLen;
            const pillX = Math.min(startX, endX);
            const pillY = Math.min(startY, endY) - 24;

            return (
              <div key={`${peer.sessionId}:sel:${nodeId}`} data-peer-selection={nodeId} data-peer-color={peer.color}>
                <div
                  className="absolute rounded-full"
                  style={{
                    left: centerX - length / 2,
                    top: centerY - 6,
                    width: length,
                    height: 12,
                    transform: `rotate(${lineInfo.lineAngle}deg)`,
                    border: `2px solid ${peer.color}`,
                    boxShadow: `0 0 0 2px ${peer.color}26`,
                  }}
                />
                <span
                  className="absolute inline-block rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold whitespace-nowrap text-white shadow-sm"
                  style={{
                    left: pillX,
                    top: pillY,
                    backgroundColor: peer.color,
                  }}
                >
                  {peer.name}
                </span>
              </div>
            );
          }

          const left = absolute.x * viewport.zoom + viewport.x - SELECTION_PADDING_PX;
          const top = absolute.y * viewport.zoom + viewport.y - SELECTION_PADDING_PX;
          const width = dimensions.width * viewport.zoom + SELECTION_PADDING_PX * 2;
          const height = dimensions.height * viewport.zoom + SELECTION_PADDING_PX * 2;

          return (
            <div
              key={`${peer.sessionId}:sel:${nodeId}`}
              data-peer-selection={nodeId}
              data-peer-color={peer.color}
              className="absolute rounded-[7px]"
              style={{
                left,
                top,
                width,
                height,
                border: `2px solid ${peer.color}`,
                boxShadow: `0 0 0 2px ${peer.color}26`,
              }}
            >
              <span
                className="absolute -top-5 -left-0.5 inline-block rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold whitespace-nowrap text-white shadow-sm"
                style={{ backgroundColor: peer.color }}
              >
                {peer.name}
              </span>
            </div>
          );
        }),
      )}
      {visibleCursorPeers.map((peer) => {
        const cursor = peer.cursor;
        if (!cursor) {
          return null;
        }
        const x = cursor.x * viewport.zoom + viewport.x - 5;
        const y = cursor.y * viewport.zoom + viewport.y - 2;
        return (
          <div
            key={peer.sessionId}
            data-peer-id={peer.sessionId}
            data-peer-color={peer.color}
            data-peer-pos={`${Math.round(x)},${Math.round(y)}`}
            className="absolute top-0 left-0 will-change-transform [transition:transform_45ms_linear]"
            style={{ transform: `translate3d(${x}px, ${y}px, 0)` }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
              className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.28)]"
            >
              <path
                d="M6.63564 2.28753C5.98325 1.75037 5 2.21445 5 3.05952V17.0583C5 17.9844 6.15025 18.413 6.75622 17.7127L10.2799 13.6402C10.5648 13.3109 10.9788 13.1217 11.4142 13.1217L17.0061 13.1217C17.9444 13.1217 18.3661 11.9461 17.6418 11.3497L6.63564 2.28753Z"
                fill={peer.color}
                stroke="#FFFFFF"
                strokeWidth="1.25"
                strokeLinejoin="round"
              />
            </svg>
            <span
              className="mt-0.5 ml-3 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white shadow-sm"
              style={{ backgroundColor: peer.color }}
            >
              {peer.name}
            </span>
          </div>
        );
      })}
    </div>
  );
}
