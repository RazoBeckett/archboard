import { useViewport } from "@xyflow/react";

import type { PeerPresence } from "./collaboration-protocol";

/**
 * Renders live remote collaborator cursors converted from flow coordinates
 * into the viewer's current screen viewport, matching tldraw's presence overlay.
 */
export function RemoteCursors({ peers }: { peers: Array<PeerPresence> }) {
  const viewport = useViewport();
  const visiblePeers = peers.filter((peer) => peer.cursor !== null);

  return (
    <div
      data-remote-cursors=""
      data-peer-count={peers.length}
      data-visible-count={visiblePeers.length}
      className="pointer-events-none absolute inset-0 z-[45] overflow-hidden"
      aria-hidden="true"
    >
      {visiblePeers.map((peer) => {
        const cursor = peer.cursor;
        if (!cursor) {
          return null;
        }
        const x = cursor.x * viewport.zoom + viewport.x;
        const y = cursor.y * viewport.zoom + viewport.y;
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
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.28)]"
            >
              <path
                d="M2.5 2L14.5 7.5L8.9 9.4L7 15L2.5 2Z"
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
