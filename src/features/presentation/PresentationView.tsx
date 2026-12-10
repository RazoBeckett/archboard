import { Background, MiniMap, ReactFlow, ReactFlowProvider, useReactFlow } from "@xyflow/react";
import type { Edge, EdgeTypes, Node, NodeTypes } from "@xyflow/react";
import {
  ChevronDown,
  ChevronUp,
  Eraser,
  Highlighter,
  PenLine,
  Presentation as PresentationIcon,
  X,
} from "lucide-react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";

import { loadGoogleFontStylesheets } from "../../lib/googleFonts";
import type { CanvasFlow, ConnectionPoint, NodeData, Project, ShapeKind } from "../diagram/types";
import { fetchLivePresentation } from "../projects/project-api";

export type UseCanvasWheelNavigation = (
  reactFlow: CanvasFlow,
  target: { current: HTMLElement | null },
  minZoom: number,
  maxZoom: number,
) => void;

export type PresentationDependencies = {
  nodeTypes: NodeTypes;
  edgeTypes: EdgeTypes;
  useCanvasWheelNavigation: UseCanvasWheelNavigation;
  connectionPointsFor: (kind: ShapeKind, value?: number) => Array<ConnectionPoint>;
};

type LivePresentationProps = PresentationDependencies & {
  shareId: string;
  projectFromViewPayload: (payload: unknown, id: string) => Project | null;
};

type PresentationTool = "laser" | "pencil" | "highlighter" | "eraser";

const authLoadingClass = "grid h-screen w-full place-items-center bg-canvas-2 text-center text-[16px] text-[#55727a]";
const presentationMissingClass = "grid h-screen w-screen place-items-center text-[14px] text-[#60777e]";
const presentationToolButtonClass =
  "inline-flex cursor-pointer items-center justify-center gap-[7px] whitespace-nowrap rounded-control border text-[12px] font-semibold tracking-[-0.1px] transition-[background,color,border-color] duration-150 hover:border-[#b9dce1] hover:bg-[#edf7f8] hover:text-[#176b7d] focus-visible:border-[#6fb9c6] focus-visible:shadow-[0_0_0_2px_rgb(111_185_198_/_30%)] focus-visible:outline-none [&_svg]:size-[15px] [&_svg]:shrink-0";
const presentationToolButtonSizeClass =
  "min-h-[38px] px-[11px] border-transparent text-[#a9c6cc] max-[700px]:w-full max-[700px]:min-h-[42px] max-[700px]:px-2";
const presentationToolActiveClass =
  "border-[#4f8fa0] bg-[#2c6b7c] text-white shadow-[inset_0_1px_0_rgb(255_255_255_/_14%),0_2px_8px_rgb(0_0_0_/_18%)]";
const presentationFieldClass =
  "inline-flex items-center gap-[7px] px-[10px] text-[10px] font-semibold uppercase tracking-[0.5px] text-[#a9c6cc] bg-[#1b3944] border border-[#2d4f5b] rounded-control has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-[#b8edf3] has-[input:focus-visible]:shadow-[0_0_0_4px_rgb(111_185_198_/_30%)]";
const presentationFieldSizeClass =
  "ml-[3px] min-h-[38px] max-[700px]:ml-0 max-[700px]:min-h-[42px] max-[700px]:w-full max-[700px]:px-2";

function isTextControl(target: EventTarget | null) {
  return target !== null && "tagName" in target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA");
}
export function PresentationView({
  project,
  showExit = true,
  showToolbar = true,
  nodeTypes,
  edgeTypes,
  useCanvasWheelNavigation,
  connectionPointsFor,
}: PresentationDependencies & {
  project: Project;
  showExit?: boolean;
  showToolbar?: boolean;
}) {
  const reactFlow = useReactFlow();
  const [tool, setTool] = useState<PresentationTool>("laser");
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [inkSize, setInkSize] = useState(4);
  const [pencilColor, setPencilColor] = useState("#1f2528");
  const [highlighterColor, setHighlighterColor] = useState("#ffd700");
  const [toolbarCollapsed, setToolbarCollapsed] = useState(false);
  const laserMarkerSize = Math.max(12, inkSize * 3);
  const drawing = useRef<HTMLCanvasElement>(null);
  const laserTrail = useRef<HTMLCanvasElement>(null);
  const laser = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  useCanvasWheelNavigation(reactFlow, surface, 0.5, 2);
  useEffect(() => {
    loadGoogleFontStylesheets([
      ...project.nodes.map((node) => node.data.fontFamily),
      ...project.edges.map((edge) => edge.data?.labelFontFamily ?? ""),
    ]);
  }, [project.edges, project.nodes]);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const pendingPoint = useRef<{ x: number; y: number } | null>(null);
  const frame = useRef<number | null>(null);
  const laserTimeout = useRef<number | null>(null);
  const laserTrailTimeout = useRef<number | null>(null);
  const laserWipeTimeout = useRef<number | null>(null);
  const laserLastPoint = useRef<{ x: number; y: number } | null>(null);
  const nodes = useMemo(() => {
    const byId = new Map(project.nodes.map((node) => [node.id, node]));
    const absolutePositions = new Map<string, { x: number; y: number }>();
    const getAbsolutePosition = (node: Node<NodeData>, visiting = new Set<string>()): { x: number; y: number } => {
      const cached = absolutePositions.get(node.id);
      if (cached) {
        return cached;
      }
      if (!node.parentId || visiting.has(node.id)) {
        absolutePositions.set(node.id, node.position);
        return node.position;
      }
      const parent = byId.get(node.parentId);
      if (!parent) {
        absolutePositions.set(node.id, node.position);
        return node.position;
      }
      const parentPosition = getAbsolutePosition(parent, new Set(visiting).add(node.id));
      const parentWidth = Number(parent.style?.width ?? parent.data.width ?? 330);
      const parentHeight = Number(parent.style?.height ?? parent.data.height ?? 220);
      const positionIsAlreadyAbsolute = node.position.x > parentWidth || node.position.y > parentHeight;
      const position = positionIsAlreadyAbsolute
        ? node.position
        : { x: parentPosition.x + node.position.x, y: parentPosition.y + node.position.y };
      absolutePositions.set(node.id, position);
      return position;
    };
    const hiddenFrameIds = new Set(
      project.nodes
        .filter((node) => node.data.kind === "container" && !node.parentId && !String(node.data.label ?? "").trim())
        .map((node) => node.id),
    );
    return project.nodes
      .filter((node) => !hiddenFrameIds.has(node.id))
      .map((node) => {
        const { parentId: _parentId, extent: _extent, measured: _measured, ...flatNode } = node;
        const width = Number(node.width ?? node.measured?.width ?? node.style?.width ?? node.data.width ?? 170);
        const height = Number(node.height ?? node.measured?.height ?? node.style?.height ?? node.data.height ?? 76);
        return {
          ...flatNode,
          position: getAbsolutePosition(node),
          width,
          height,
          style: { ...node.style, width, height },
          draggable: false,
          selectable: false,
          connectable: false,
          deletable: false,
          focusable: false,
          selected: false,
        };
      });
  }, [project.nodes]);
  const edges = useMemo(() => {
    const nodesById = new Map(nodes.map((node) => [node.id, node]));
    const isValidHandle = (nodeId: string, handle: string | null | undefined, type: "source" | "target") => {
      if (!handle) {
        return true;
      }
      const node = nodesById.get(nodeId);
      if (!node) {
        return false;
      }
      if (node.data.kind === "line") {
        return type === "source" ? handle === "end" : handle === "start";
      }
      const points = connectionPointsFor(node.data.kind, node.data.connectionPoints);
      return points.some((point) => (type === "source" ? point.id === handle : `${point.id}-target` === handle));
    };
    return project.edges
      .filter((edge) => nodesById.has(edge.source) && nodesById.has(edge.target))
      .map(({ sourceHandle, targetHandle, ...edge }) => {
        const next: Edge = {
          ...edge,
          selectable: false,
          deletable: false,
          focusable: false,
          selected: false,
        };
        if (sourceHandle !== undefined && isValidHandle(edge.source, sourceHandle, "source")) {
          next.sourceHandle = sourceHandle;
        }
        if (targetHandle !== undefined && isValidHandle(edge.target, targetHandle, "target")) {
          next.targetHandle = targetHandle;
        }
        return next;
      });
  }, [nodes, project.edges, connectionPointsFor]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Space") {
        setSpaceHeld(true);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") {
        setSpaceHeld(false);
      }
    };
    const onBlur = () => setSpaceHeld(false);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);
  useEffect(() => {
    if (!showToolbar) {
      return;
    }
    const onShortcut = (event: KeyboardEvent) => {
      if (isTextControl(event.target) || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (event.key.toLowerCase() === "l") {
        setTool("laser");
      } else if (event.key.toLowerCase() === "p") {
        setTool("pencil");
      } else if (event.key.toLowerCase() === "h") {
        setTool("highlighter");
      } else if (event.key.toLowerCase() === "e") {
        setTool("eraser");
      } else if (event.key === "[") {
        setInkSize((size) => Math.max(1, size - 1));
      } else if (event.key === "]") {
        setInkSize((size) => Math.min(16, size + 1));
      } else {
        return;
      }
      event.preventDefault();
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [showToolbar]);
  useEffect(() => {
    const canvas = drawing.current;
    const trail = laserTrail.current;
    const host = surface.current;
    if (!canvas || !trail || !host) {
      return;
    }
    const resize = () => {
      const rect = host.getBoundingClientRect(),
        ratio = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(rect.width * ratio));
      canvas.height = Math.max(1, Math.floor(rect.height * ratio));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      const canvasContext = canvas.getContext("2d");
      canvasContext?.resetTransform();
      canvasContext?.scale(ratio, ratio);
      trail.width = Math.max(1, Math.floor(rect.width * ratio));
      trail.height = Math.max(1, Math.floor(rect.height * ratio));
      trail.style.width = `${rect.width}px`;
      trail.style.height = `${rect.height}px`;
      const trailContext = trail.getContext("2d");
      trailContext?.resetTransform();
      trailContext?.scale(ratio, ratio);
    };
    resize();
    window.addEventListener("resize", resize);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    observer?.observe(host);
    return () => {
      window.removeEventListener("resize", resize);
      observer?.disconnect();
    };
  }, []);
  useEffect(() => {
    if (!showToolbar) {
      return;
    }
    const clearTrail = (animate = false) => {
      const trail = laserTrail.current;
      if (!trail) {
        return;
      }
      if (!animate && laserWipeTimeout.current !== null) {
        window.clearTimeout(laserWipeTimeout.current);
        laserWipeTimeout.current = null;
      }
      if (animate) {
        trail.style.opacity = "0";
        if (laserWipeTimeout.current !== null) {
          window.clearTimeout(laserWipeTimeout.current);
        }
        laserWipeTimeout.current = window.setTimeout(() => {
          const currentTrail = laserTrail.current;
          const context = currentTrail?.getContext("2d");
          if (context && currentTrail) {
            context.clearRect(0, 0, currentTrail.width, currentTrail.height);
            currentTrail.style.opacity = "1";
          }
          laserWipeTimeout.current = null;
        }, 300);
      } else {
        trail.style.opacity = "1";
        trail.getContext("2d")?.clearRect(0, 0, trail.width, trail.height);
      }
      laserLastPoint.current = null;
    };
    if (tool !== "laser" || spaceHeld) {
      if (laser.current) {
        laser.current.style.opacity = "0";
      }
      if (laserTimeout.current !== null) {
        window.clearTimeout(laserTimeout.current);
      }
      if (laserTrailTimeout.current !== null) {
        window.clearTimeout(laserTrailTimeout.current);
      }
      clearTrail();
      return;
    }
    const move = (event: PointerEvent) => {
      const rect = surface.current?.getBoundingClientRect();
      if (
        !rect ||
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      ) {
        if (laser.current) {
          laser.current.style.opacity = "0";
        }
        return;
      }
      const currentPoint = { x: event.clientX - rect.left, y: event.clientY - rect.top },
        isDrawing = (event.buttons & 1) === 1;
      if (isDrawing) {
        const previousPoint = laserLastPoint.current,
          context = laserTrail.current?.getContext("2d");
        if (previousPoint && context) {
          context.save();
          context.strokeStyle = "rgba(239, 54, 62, .78)";
          context.lineWidth = inkSize;
          context.lineCap = "round";
          context.lineJoin = "round";
          context.shadowColor = "rgba(239, 54, 62, .65)";
          context.shadowBlur = inkSize * 2;
          context.beginPath();
          context.moveTo(previousPoint.x, previousPoint.y);
          context.lineTo(currentPoint.x, currentPoint.y);
          context.stroke();
          context.restore();
          if (laserTrail.current) {
            laserTrail.current.style.opacity = "1";
          }
        }
        laserLastPoint.current = currentPoint;
      } else {
        laserLastPoint.current = null;
      }
      if (laser.current) {
        laser.current.style.left = `${event.clientX - laserMarkerSize / 2}px`;
        laser.current.style.top = `${event.clientY - laserMarkerSize / 2}px`;
        laser.current.style.opacity = "1";
      }
      if (laserTimeout.current !== null) {
        window.clearTimeout(laserTimeout.current);
      }
      laserTimeout.current = window.setTimeout(() => {
        if (laser.current) {
          laser.current.style.opacity = "0";
        }
        laserTimeout.current = null;
      }, 1000);
      if (isDrawing) {
        if (laserTrailTimeout.current !== null) {
          window.clearTimeout(laserTrailTimeout.current);
        }
        laserTrailTimeout.current = window.setTimeout(() => {
          clearTrail(true);
          laserTrailTimeout.current = null;
        }, 1000);
      }
    };
    window.addEventListener("pointermove", move);
    return () => {
      window.removeEventListener("pointermove", move);
      if (laserTimeout.current !== null) {
        window.clearTimeout(laserTimeout.current);
      }
      if (laserTrailTimeout.current !== null) {
        window.clearTimeout(laserTrailTimeout.current);
      }
      if (laserWipeTimeout.current !== null) {
        window.clearTimeout(laserWipeTimeout.current);
      }
      clearTrail();
    };
  }, [inkSize, laserMarkerSize, showToolbar, spaceHeld, tool]);
  const drawPending = () => {
    frame.current = null;
    const point = pendingPoint.current,
      previous = lastPoint.current,
      context = drawing.current?.getContext("2d");
    if (!point || !previous || !context) {
      return;
    }
    context.save();
    context.strokeStyle =
      tool === "highlighter" ? `${highlighterColor}5c` : tool === "eraser" ? "rgba(0,0,0,1)" : pencilColor;
    context.lineWidth = tool === "highlighter" ? inkSize * 4 : tool === "eraser" ? inkSize * 3 : inkSize;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.globalCompositeOperation = tool === "eraser" ? "destination-out" : "source-over";
    context.beginPath();
    context.moveTo(previous.x, previous.y);
    context.lineTo(point.x, point.y);
    context.stroke();
    context.restore();
    lastPoint.current = point;
    pendingPoint.current = null;
  };
  const pointFromEvent = (event: ReactPointerEvent) => {
    const rect = surface.current?.getBoundingClientRect();
    return rect ? { x: event.clientX - rect.left, y: event.clientY - rect.top } : null;
  };
  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (tool === "laser") {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    lastPoint.current = pointFromEvent(event);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const point = pointFromEvent(event);
    if (!point) {
      return;
    }
    if (tool === "laser") {
      if (laser.current) {
        laser.current.style.left = `${event.clientX - laserMarkerSize / 2}px`;
        laser.current.style.top = `${event.clientY - laserMarkerSize / 2}px`;
        laser.current.style.opacity = "1";
      }
      return;
    }
    if (!lastPoint.current) {
      return;
    }
    pendingPoint.current = point;
    if (frame.current === null) {
      frame.current = requestAnimationFrame(drawPending);
    }
  };
  const endStroke = () => {
    lastPoint.current = null;
    pendingPoint.current = null;
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
  };
  const clearAnnotations = () => {
    const context = drawing.current?.getContext("2d");
    if (context && drawing.current) {
      context.clearRect(0, 0, drawing.current.width, drawing.current.height);
    }
    const trailContext = laserTrail.current?.getContext("2d");
    if (trailContext && laserTrail.current) {
      trailContext.clearRect(0, 0, laserTrail.current.width, laserTrail.current.height);
    }
  };
  const presentationNodes = nodes;
  return (
    <main className="flex h-screen min-h-dvh w-screen min-w-0 flex-col overflow-hidden bg-surface-3">
      {showToolbar && (
        <header
          className={`relative z-30 flex min-h-[60px] flex-wrap items-center justify-between gap-4 border-b border-[#2b4b57] bg-[linear-gradient(180deg,#1a3743,#152d38)] pt-[max(10px,env(safe-area-inset-top))] pr-[max(18px,env(safe-area-inset-right))] pb-[max(10px,env(safe-area-inset-bottom))] pl-[max(18px,env(safe-area-inset-left))] text-[#dcecef] shadow-[0_4px_18px_rgb(10_30_38_/_30%)] max-[700px]:block max-[700px]:pt-[max(8px,env(safe-area-inset-top))] max-[700px]:pr-[max(8px,env(safe-area-inset-right))] max-[700px]:pb-[max(8px,env(safe-area-inset-bottom))] max-[700px]:pl-[max(8px,env(safe-area-inset-left))] ${
            toolbarCollapsed ? "h-0 min-h-0 border-0 p-0 shadow-none max-[700px]:h-0 max-[700px]:p-0" : ""
          }`}
        >
          <div
            className={`flex min-w-0 flex-[1_1_180px] items-center gap-2.5 text-[#8fc4cc] max-[700px]:min-h-[34px] max-[700px]:px-1 max-[700px]:pt-0 max-[700px]:pb-[7px] ${
              toolbarCollapsed ? "hidden" : ""
            }`}
          >
            <PresentationIcon size={17} />
            <strong className="max-w-[34vw] truncate text-[14px] font-bold tracking-[-0.2px] text-[#eaf5f6] max-[700px]:max-w-[72vw] max-[700px]:text-[13px]">
              {project.name}
            </strong>
          </div>
          <div
            className={`flex min-w-0 flex-[1_1_560px] flex-wrap items-center justify-end gap-1.5 [&_svg]:size-[15px] [&_svg]:shrink-0 ${
              toolbarCollapsed
                ? "absolute top-0 right-3 max-[700px]:block max-[700px]:w-auto"
                : "max-[700px]:grid max-[700px]:w-full max-[700px]:grid-cols-2 max-[700px]:gap-1.5"
            }`}
          >
            <button
              type="button"
              className={`${presentationToolButtonClass} ${presentationToolButtonSizeClass} ${
                tool === "laser" ? presentationToolActiveClass : ""
              } ${toolbarCollapsed ? "hidden" : ""}`}
              onClick={() => setTool("laser")}
              title="Red laser pointer (L)"
            >
              <span className="size-[9px] rounded-full bg-[#f04d52] shadow-[0_0_0_3px_rgb(240_77_82_/_20%)]" /> Laser
            </button>
            <button
              type="button"
              className={`${presentationToolButtonClass} ${presentationToolButtonSizeClass} ${
                tool === "pencil" ? presentationToolActiveClass : ""
              } ${toolbarCollapsed ? "hidden" : ""}`}
              onClick={() => setTool("pencil")}
              title="Pencil (P)"
            >
              <PenLine size={15} /> Pencil
            </button>
            <button
              type="button"
              className={`${presentationToolButtonClass} ${presentationToolButtonSizeClass} ${
                tool === "highlighter" ? presentationToolActiveClass : ""
              } ${toolbarCollapsed ? "hidden" : ""}`}
              onClick={() => setTool("highlighter")}
              title="Highlighter (H)"
            >
              <Highlighter size={15} /> Highlighter
            </button>
            <button
              type="button"
              className={`${presentationToolButtonClass} ${presentationToolButtonSizeClass} ${
                tool === "eraser" ? presentationToolActiveClass : ""
              } ${toolbarCollapsed ? "hidden" : ""}`}
              onClick={() => setTool("eraser")}
              title="Eraser (E)"
            >
              <Eraser size={15} /> Eraser
            </button>
            <span
              className={`mx-[3px] h-[22px] w-px bg-[#31525f] max-[700px]:hidden ${toolbarCollapsed ? "hidden" : ""}`}
            />
            <label
              className={`${presentationFieldClass} ${presentationFieldSizeClass} ${toolbarCollapsed ? "hidden" : ""}`}
            >
              Color{" "}
              <input
                type="color"
                className="h-5 w-6 cursor-pointer rounded-[4px] border border-[#4a7c8a] bg-[#244b57] p-0 focus-visible:shadow-[0_0_0_4px_rgb(111_185_198_/_30%)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b8edf3] disabled:cursor-not-allowed disabled:opacity-40"
                value={tool === "highlighter" ? highlighterColor : pencilColor}
                disabled={tool === "laser" || tool === "eraser"}
                onChange={(event) =>
                  tool === "highlighter" ? setHighlighterColor(event.target.value) : setPencilColor(event.target.value)
                }
              />
            </label>
            <label
              className={`${presentationFieldClass} ${presentationFieldSizeClass} max-[700px]:col-span-full ${
                toolbarCollapsed ? "hidden" : ""
              }`}
            >
              Size{" "}
              <input
                type="range"
                className="w-[76px] cursor-pointer accent-[#6fb9c6] focus-visible:shadow-[0_0_0_4px_rgb(111_185_198_/_30%)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b8edf3]"
                min="1"
                max="16"
                value={inkSize}
                onChange={(event) => setInkSize(+event.target.value)}
              />
              <b className="min-w-[30px] font-mono text-[10px] tracking-normal text-[#eaf5f6] normal-case">
                {inkSize}px
              </b>
              <small className="font-mono text-[9px] text-[#7fa4ad]">[ ]</small>
            </label>
            <button
              type="button"
              className={`${presentationToolButtonClass} ${presentationToolButtonSizeClass} ${toolbarCollapsed ? "hidden" : ""}`}
              onClick={clearAnnotations}
              title="Clear annotations"
            >
              <Eraser size={15} /> Clear
            </button>
            {showExit && (
              <>
                <span
                  className={`mx-[3px] h-[22px] w-px bg-[#31525f] max-[700px]:hidden ${toolbarCollapsed ? "hidden" : ""}`}
                />
                <button
                  type="button"
                  className={`${presentationToolButtonClass} ml-0.5 min-h-[38px] px-[11px] text-[#ffc2c2] max-[700px]:col-span-full max-[700px]:min-h-[42px] max-[700px]:w-full max-[700px]:px-2 ${
                    toolbarCollapsed ? "hidden" : ""
                  }`}
                  onClick={() => window.close()}
                  title="Close presentation"
                >
                  <X size={16} /> Exit
                </button>
              </>
            )}
            <button
              type="button"
              className={`${presentationToolButtonClass} ml-[3px] w-[30px] min-w-[30px] px-0 max-[700px]:absolute max-[700px]:right-2 max-[700px]:w-[40px] ${
                toolbarCollapsed
                  ? "min-h-[28px] rounded-t-none rounded-b-control border-t-0 border-[#2b4b57] bg-[#1a3743] text-[#dcecef] max-[700px]:top-0"
                  : "min-h-[38px] text-[#a9c6cc] max-[700px]:top-2 max-[700px]:min-h-[36px]"
              }`}
              onClick={() => setToolbarCollapsed((collapsed) => !collapsed)}
              title={toolbarCollapsed ? "Expand toolbar" : "Collapse toolbar"}
            >
              {toolbarCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
            </button>
          </div>
        </header>
      )}
      <section
        className="relative min-h-0 min-w-0 flex-1 touch-none overflow-hidden"
        ref={surface}
        onPointerMove={showToolbar && tool === "laser" ? onPointerMove : undefined}
        onPointerLeave={() => {
          if (laser.current) {
            laser.current.style.opacity = "0";
          }
        }}
      >
        <ReactFlow
          className="presentation-flow"
          nodes={presentationNodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          onlyRenderVisibleElements={false}
          nodesConnectable={false}
          nodesDraggable={false}
          nodesFocusable={false}
          elementsSelectable={false}
          panOnDrag
          panActivationKeyCode="Space"
          zoomOnScroll={false}
          zoomOnPinch
          zoomOnDoubleClick={false}
          defaultEdgeOptions={{ type: "smart" }}
        >
          <Background gap={20} size={2} color="#d7e2e4" />
          <MiniMap
            className="right-[18px]! bottom-[18px]!"
            pannable
            zoomable
            nodeColor={(node) => (typeof node.data.fill === "string" ? node.data.fill : "#e2e2e2")}
            maskColor="rgba(248,250,252,.78)"
          />
        </ReactFlow>
        {showToolbar && (
          <>
            <p id="presentation-canvas-status" className="sr-only" role="status" aria-live="polite">
              Active presentation tool: {tool}.{" "}
              {spaceHeld
                ? "Canvas navigation is enabled while Space is held."
                : tool === "laser"
                  ? "Laser pointer mode is active."
                  : "Drawing mode is active."}
            </p>
            <canvas
              ref={drawing}
              className={`pointer-events-none absolute inset-0 z-20 size-full ${
                spaceHeld
                  ? "cursor-grab"
                  : tool === "laser"
                    ? "pointer-events-auto cursor-default"
                    : "pointer-events-auto cursor-crosshair"
              }`}
              role="img"
              aria-label={`Presentation drawing canvas. Active tool: ${tool}.`}
              aria-describedby="presentation-canvas-status"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endStroke}
              onPointerCancel={endStroke}
              onPointerLeave={() => {
                if (laser.current) {
                  laser.current.style.opacity = "0";
                }
                if (tool !== "laser") {
                  endStroke();
                }
              }}
            />
            <canvas
              ref={laserTrail}
              className="pointer-events-none absolute inset-0 z-19 size-full opacity-100 transition-opacity duration-300 ease-out"
              role="img"
              aria-label="Laser pointer trail canvas."
              aria-describedby="presentation-canvas-status"
            />
            <div
              ref={laser}
              className="pointer-events-none fixed z-1000 rounded-full border-2 border-white bg-[#ee3d45] opacity-0 shadow-[0_0_0_3px_rgb(238_61_69/0.28),0_0_20px_6px_rgb(238_61_69/0.7)] transition-[opacity,width,height] duration-100"
              style={{ width: laserMarkerSize, height: laserMarkerSize }}
            />
          </>
        )}
      </section>
    </main>
  );
}
export function LivePresentationView({ shareId, projectFromViewPayload, ...dependencies }: LivePresentationProps) {
  const [project, setProject] = useState<Project | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "missing">("loading");
  const [previousShareId, setPreviousShareId] = useState(shareId);
  if (shareId !== previousShareId) {
    setPreviousShareId(shareId);
    setStatus("loading");
    setProject(null);
  }
  useEffect(() => {
    let active = true;
    void fetchLivePresentation(shareId)
      .then((payload) => {
        if (!active) {
          return;
        }
        const next = projectFromViewPayload(payload, `live-${shareId}`);
        if (!next) {
          setStatus("missing");
          return;
        }
        setProject(next);
        setStatus("ready");
      })
      .catch(() => {
        if (active) {
          setStatus("missing");
        }
      });
    return () => {
      active = false;
    };
  }, [shareId, projectFromViewPayload]);
  if (status === "loading") {
    return (
      <div className={authLoadingClass}>
        <span>Loading presentation…</span>
      </div>
    );
  }
  if (status === "missing" || !project) {
    return <div className={presentationMissingClass}>This presentation link is not available.</div>;
  }
  return (
    <ReactFlowProvider>
      <PresentationView
        project={project}
        showExit={false}
        showToolbar={project.presentation === true}
        {...dependencies}
      />
    </ReactFlowProvider>
  );
}
