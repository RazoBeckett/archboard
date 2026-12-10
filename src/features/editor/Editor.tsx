import type { OnMount } from "@monaco-editor/react";
import {
  addEdge,
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  reconnectEdge,
  SelectionMode,
  useEdgesState,
  useNodesState,
  useReactFlow,
  ViewportPortal,
} from "@xyflow/react";
import type { Connection, Edge, Node, Viewport } from "@xyflow/react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  FileJson,
  Hand,
  Home,
  Link2,
  Maximize2,
  MessageCircle,
  Minus,
  MousePointer2,
  PanelRight,
  Pencil,
  Plus,
  Presentation as PresentationIcon,
  Redo2,
  RefreshCw,
  Settings2,
  Square,
  Trash2,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import md5 from "md5";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";

import { AssistantPanel } from "../assistant/AssistantPanel";
import { useAssistantChat } from "../assistant/useAssistantChat";
import type { AssistantDispatch } from "../assistant/useAssistantChat";
import { applyDiagramPatch, readDiagram } from "../diagram/diagram";
import type { Diagram, DiagramEdge, DiagramNode, DiagramReference, DiagramValue } from "../diagram/diagram";
import { edgeTypes, nodeTypes, shapeOptions } from "../diagram/diagramNodes";
import {
  absoluteNodePosition,
  baseData,
  collectDescendantNodeIds,
  connectionPointCount,
  findContainingFrame,
  isOption,
  normalizeDiagramEdges,
  normalizeDiagramNodes,
  normalizeDiamondNode,
  normalizeNodeDimensions,
  positionNodeInFrame,
  remapConnectionHandles,
  shapeKinds,
  useCanvasWheelNavigation,
  useInitialFocus,
} from "../diagram/editorModel";
import type { EdgeData, NodeData, Project, ShapeKind } from "../diagram/types";
import {
  deleteProjectShare,
  getLiveShareSettings,
  getProjectShares,
  publishProjectShare,
  setLiveShareSettings,
} from "../projects/project-api";
import type { ShareFormat } from "../projects/project-api";
import {
  clampExportMargin,
  closeActiveProject,
  escapeHtmlAttribute,
  exportSettingsKey,
  navigate,
  readActiveProject,
  readExportSettings,
  readInspectorScrollPositions,
  readInspectorTab,
  renameProjectRecord,
  saveActiveDiagram,
  useDiagram,
  writeInspectorScrollPositions,
  writeInspectorTab,
} from "../projects/projectStorage";
import type {
  AssistantRenderOptions,
  ExportFormat,
  ExportSettings,
  InspectorScrollPositions,
  InspectorTab,
} from "../projects/projectStorage";
import { AppearancePanel, ConnectorPanel, Field, LayerView, TextPanel, ThemePanel } from "./InspectorPanels";
import type { NodeUpdate } from "./InspectorPanels";

const MonacoEditor = lazy(() => import("@monaco-editor/react"));

const codeActionButtonClass =
  "inline-flex min-h-[34px] min-w-0 flex-[1_1_calc(50%-3px)] cursor-pointer items-center justify-center gap-1.5 overflow-hidden rounded-control border border-[#cbdfe2] bg-surface px-2.5 text-xs font-semibold tracking-[-0.2px] whitespace-nowrap text-[#426b75] shadow-[0_1px_2px_rgb(24_78_88/0.05)] transition-[background,border-color,color,box-shadow] duration-150 text-ellipsis enabled:hover:border-[#83bdc5] enabled:hover:bg-[#f0f9fa] enabled:hover:text-[#125f72] enabled:hover:shadow-[0_2px_5px_rgb(24_78_88/0.1)] enabled:active:translate-y-px enabled:active:border-[#6caeb8] enabled:active:bg-[#e1f1f3] enabled:active:text-[#0f5364] enabled:active:shadow-[inset_0_1px_2px_rgb(24_78_88/0.12)] focus-visible:border-brand-ring focus-visible:shadow-[0_0_0_3px_rgb(74_157_179/0.16)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[rgb(74_157_179/0.55)] disabled:border-[#e0e9ea] disabled:bg-[#f5f8f8] disabled:text-[#92a2a6] disabled:opacity-75 disabled:shadow-none [&_svg]:size-[13px] [&_svg]:shrink-0";

const codeActionButtonHeadClass = `${codeActionButtonClass} w-auto flex-[0_1_auto] min-w-[72px] px-3 max-[480px]:flex-[1_1_calc(50%-3px)]`;

const codeActionButtonFooterClass = `${codeActionButtonClass} min-w-[88px] px-3.5`;

const codeFormatTabClass =
  "relative inline-flex min-h-8 min-w-0 flex-[0_0_auto] cursor-pointer items-center justify-center gap-1.5 rounded-none border-0 border-b-2 bg-transparent px-0.5 pt-0 pb-[7px] text-[11.5px] font-semibold whitespace-nowrap transition-[color,border-color] duration-150 hover:border-transparent hover:border-b-[#b9dce1] hover:bg-transparent hover:text-brand focus-visible:shadow-[0_0_0_2px_rgb(74_157_179/0.3)] focus-visible:outline-none [&_svg]:size-[13px] [&_svg]:shrink-0";

const codeFormatTabActiveClass = "border-b-[#1d869b] font-bold text-brand hover:border-b-[#1d869b]";

const codeFormatTabIdleClass = "border-transparent text-[#5c7c85]";

const primaryButtonClass =
  "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-control border border-brand-deep bg-brand-deep px-[11px] py-2 text-[11px] font-semibold text-white shadow-[0_3px_8px_rgb(0_84_109/0.18)] transition-[background,border-color,color,box-shadow] duration-150 hover:border-[#006c88] hover:bg-[#006c88] hover:text-white active:border-[#00455d] active:bg-[#00455d] disabled:cursor-not-allowed disabled:border-[#9cc3cc] disabled:bg-[#9cc3cc] disabled:text-[#e4f2f3] disabled:opacity-45 [&_svg]:size-3.5 [&_svg]:shrink-0";

const quietIconButtonClass = "cursor-pointer p-0.5 text-[#9aa8ac] hover:text-brand";

const helperTextClass = "m-0 text-[10px] leading-[1.55] text-[#91a0a4]";

const secondaryButtonClass =
  "cursor-pointer rounded-control border border-[#d5e1e3] px-[11px] py-2 text-[11px] text-muted-2 hover:border-brand-muted hover:bg-brand-soft hover:text-brand";

const codeErrorClass =
  "m-0 rounded-[3px] border border-[#f0c4c8] bg-[#fff0f1] px-[9px] py-2 font-sans text-[10px] leading-[1.4] text-[#9b3f48]";

function toDiagramValue(value: unknown): DiagramValue {
  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(toDiagramValue);
  }
  if (value && typeof value === "object") {
    const record: Record<string, DiagramValue> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (entry !== undefined) {
        record[key] = toDiagramValue(entry);
      }
    }
    return record;
  }
  return String(value);
}

function toDiagramRecord(value: unknown): Record<string, DiagramValue> {
  const converted = toDiagramValue(value);
  return typeof converted === "object" && converted !== null && !Array.isArray(converted) ? converted : {};
}

function toAssistantDiagram(nodes: Array<Node<NodeData>>, edges: Array<Edge<EdgeData>>): Diagram {
  const diagramNodes: Array<DiagramNode> = nodes.map((node) => ({
    id: node.id,
    type: node.type ?? "shape",
    position: node.position,
    data: toDiagramRecord(node.data),
  }));
  const diagramEdges: Array<DiagramEdge> = edges.map((edge) => {
    const result: DiagramEdge = { id: edge.id, source: edge.source, target: edge.target };
    if (edge.sourceHandle !== undefined) {
      result.sourceHandle = edge.sourceHandle;
    }
    if (edge.targetHandle !== undefined) {
      result.targetHandle = edge.targetHandle;
    }
    if (edge.data !== undefined) {
      result.data = toDiagramRecord(edge.data);
    }
    return result;
  });
  return { nodes: diagramNodes, edges: diagramEdges };
}

function safeMermaidId(id: string, index: number): string {
  const clean = id.replaceAll(/[^A-Za-z0-9_]/g, "_");
  return /^[_A-Za-z]/.test(clean) ? clean : `node_${index}_${clean || index}`;
}

function cleanMermaidText(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("{", "&#123;")
    .replaceAll("}", "&#125;")
    .replaceAll("[", "&#91;")
    .replaceAll("]", "&#93;")
    .replaceAll("\n", "<br/>")
    .trim();
}

function isUnknownArray(value: unknown): value is Array<unknown> {
  return Array.isArray(value);
}

function parseDiagramJson(source: string) {
  const value: unknown = JSON.parse(source);
  if (
    !value ||
    typeof value !== "object" ||
    !("nodes" in value) ||
    !("edges" in value) ||
    !isUnknownArray(value.nodes) ||
    !isUnknownArray(value.edges)
  ) {
    throw new Error("JSON must contain nodes and edges arrays.");
  }
  return {
    nodes: normalizeDiagramNodes(value.nodes),
    edges: normalizeDiagramEdges(value.edges),
  };
}

function nodeFill(data: unknown): string {
  if (data && typeof data === "object" && "fill" in data && typeof data.fill === "string") {
    return data.fill;
  }
  return "#ffffff";
}

type ClosestCapable = { closest(selectors: string): Element | null };

function isClosestCapable(target: EventTarget | null): target is EventTarget & ClosestCapable {
  return target !== null && typeof target === "object" && "closest" in target && typeof target.closest === "function";
}

type EditableTarget = { isContentEditable: boolean; tagName: string };

function isEditableTarget(target: EventTarget | null): target is EventTarget & EditableTarget {
  return (
    target !== null &&
    typeof target === "object" &&
    "tagName" in target &&
    typeof target.tagName === "string" &&
    "isContentEditable" in target &&
    typeof target.isContentEditable === "boolean"
  );
}

type ExportBoxStyle = { width: string; height: string; flex: string; overflow: string };

function applyExportBoxStyle(element: HTMLElement, style: ExportBoxStyle): void {
  element.style.width = style.width;
  element.style.height = style.height;
  element.style.flex = style.flex;
  element.style.overflow = style.overflow;
}

function ReferenceImageLayer({
  reference,
  visible,
  onDimensions,
}: {
  reference: DiagramReference | null;
  visible: boolean;
  onDimensions: (width: number, height: number) => void;
}) {
  if (!reference || !visible) {
    return null;
  }
  const style: React.CSSProperties = {
    position: "absolute",
    left: reference.position.x,
    top: reference.position.y,
    opacity: reference.opacity,
    objectFit: "fill",
    pointerEvents: "none",
    userSelect: "none",
    zIndex: -1,
  };
  if (reference.width && reference.height) {
    style.width = reference.width;
    style.height = reference.height;
  }
  return (
    <ViewportPortal>
      <img
        className="pointer-events-none block max-h-none max-w-none border-0 select-none"
        src={reference.src}
        alt=""
        draggable={false}
        style={style}
        onLoad={(event) => {
          const image = event.currentTarget;
          if (image.naturalWidth !== reference.width || image.naturalHeight !== reference.height) {
            onDimensions(image.naturalWidth, image.naturalHeight);
          }
        }}
      />
    </ViewportPortal>
  );
}

function getTextOverflowNodeIds(root: HTMLElement | null) {
  if (!root) {
    return [];
  }
  return [...root.querySelectorAll<HTMLElement>(".react-flow__node[data-id]")].flatMap((node) => {
    const copy = node.querySelector<HTMLElement>(".node-copy");
    if (!copy) {
      return [];
    }
    const nodeRect =
      node.querySelector<HTMLElement>(".diagram-node")?.getBoundingClientRect() ?? node.getBoundingClientRect();
    const copyRect = copy.getBoundingClientRect();
    const overflow =
      copy.scrollWidth > copy.clientWidth + 1 ||
      copy.scrollHeight > copy.clientHeight + 1 ||
      copyRect.left < nodeRect.left - 1 ||
      copyRect.right > nodeRect.right + 1 ||
      copyRect.top < nodeRect.top - 1 ||
      copyRect.bottom > nodeRect.bottom + 1;
    const id = node.dataset.id;
    return overflow && id ? [id] : [];
  });
}

function required<T>(value: T | null | undefined, message: string): NonNullable<T> {
  if (value === null || value === undefined) {
    throw new Error(message);
  }
  return value;
}

function isElementTarget(value: EventTarget | null): value is Element {
  return value !== null && typeof value === "object" && "closest" in value && typeof value.closest === "function";
}

export function Editor({
  project,
  profileHash,
  getAccessToken,
  syncProjectToRemote,
}: {
  project: Project;
  profileHash: string;
  getAccessToken: () => Promise<string | null>;
  syncProjectToRemote: (project: Project) => Promise<void>;
}) {
  const documentTitleInputRef = useInitialFocus<HTMLInputElement>();
  const setEditingNodeId = useDiagram((s) => s.setEditingNodeId);
  const [rightTab, setRightTab] = useState<"inspector" | "assistant">("inspector");
  const state = useDiagram(),
    { snapshot, undo, redo, setDiagram } = state;
  const [nodes, setNodes, onNodesChange] = useNodesState(project.nodes.map(normalizeDiamondNode)),
    [edges, setEdges, onEdgesChange] = useEdgesState(project.edges);
  const diagramStoreInitialized = useRef(false);
  const referenceImage = useDiagram((s) => s.referenceImage);
  const setReferenceImage = useDiagram((s) => s.setReferenceImage);
  useEffect(() => {
    setReferenceImage(project.referenceImage ?? null);
  }, [project.referenceImage, setReferenceImage]);
  const [referenceVisible, setReferenceVisible] = useState(true);
  const assistantDiagramRef = useRef({ nodes, edges, referenceImage, projectName: project.name });
  useEffect(() => {
    assistantDiagramRef.current = { nodes, edges, referenceImage, projectName: project.name };
  }, [nodes, edges, referenceImage, project.name]);
  const dispatchAssistantTool: AssistantDispatch = async (name, args) => {
    const current = assistantDiagramRef.current;
    const diagram = toAssistantDiagram(current.nodes, current.edges);
    if (current.referenceImage) {
      diagram.referenceImage = current.referenceImage;
    }
    if (name === "read_diagram") {
      return { ok: true, ...readDiagram(diagram) };
    }
    if (name === "edit_diagram") {
      const result = applyDiagramPatch(diagram, args.patch);
      if (!result.ok) {
        return result;
      }
      const normalizedNodes = normalizeDiagramNodes(result.diagram.nodes);
      snapshot();
      setNodes(normalizedNodes);
      setEdges(normalizeDiagramEdges(result.diagram.edges));
      setReferenceImage(result.diagram.referenceImage ?? null);
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      const overflowNodeIds = getTextOverflowNodeIds(canvas.current);
      return {
        ok: true,
        warnings: overflowNodeIds.length
          ? [
              {
                code: "text_overflow",
                ids: overflowNodeIds,
                message: `Rendered text overflows nodes: ${overflowNodeIds.join(", ")}.`,
              },
            ]
          : [],
        rendererLint: { textOverflowNodeIds: overflowNodeIds },
      };
    }
    if (name === "look_diagram") {
      if (!assistantImageExportRef.current) {
        return { ok: false, error: "The diagram image exporter is not ready." };
      }
      const rawRegion = args.region;
      const region =
        rawRegion && typeof rawRegion === "object"
          ? {
              x: "x" in rawRegion && typeof rawRegion.x === "number" ? rawRegion.x : undefined,
              y: "y" in rawRegion && typeof rawRegion.y === "number" ? rawRegion.y : undefined,
              width: "width" in rawRegion && typeof rawRegion.width === "number" ? rawRegion.width : undefined,
              height: "height" in rawRegion && typeof rawRegion.height === "number" ? rawRegion.height : undefined,
            }
          : undefined;
      const width = Math.max(1, Math.round(Number(region?.width ?? args.width ?? 1200)));
      const height = Math.max(1, Math.round(Number(region?.height ?? args.height ?? 800)));
      const scale = Math.max(0.05, Math.min(8, Number(args.scale ?? 1)));
      const originX = Number(region?.x ?? args.originX ?? 0),
        originY = Number(region?.y ?? args.originY ?? 0);
      const previousReferenceVisibility = referenceVisible;
      const badges: Array<HTMLElement> = [];
      try {
        setReferenceVisible(args.showReference !== false);
        if (args.showIds === true) {
          for (const node of current.nodes) {
            const host = canvas.current?.querySelector<HTMLElement>(
              `.react-flow__node[data-id="${CSS.escape(node.id)}"]`,
            );
            if (!host) {
              continue;
            }
            const badge = document.createElement("span");
            badge.textContent = node.id;
            Object.assign(badge.style, {
              position: "absolute",
              top: "-18px",
              right: "0",
              zIndex: "10000",
              padding: "2px 5px",
              borderRadius: "4px",
              background: "#17313d",
              color: "white",
              font: "11px monospace",
              pointerEvents: "none",
            });
            host.append(badge);
            badges.push(badge);
          }
        }
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        });
        const image = await assistantImageExportRef.current({ width, height, scale, originX, originY });
        const overflowNodeIds = getTextOverflowNodeIds(canvas.current);
        const transform = assistantTransformRef.current;
        return image
          ? { ok: true, image, width, height, transform, rendererLint: { textOverflowNodeIds: overflowNodeIds } }
          : {
              ok: false,
              error: "Could not render an image of the diagram.",
              expected: "{width?:number,height?:number,scale?:number,originX?:number,originY?:number}",
            };
      } finally {
        badges.forEach((badge) => {
          badge.remove();
        });
        setReferenceVisible(previousReferenceVisibility);
      }
    }
    return { ok: false, error: "Unknown Archboard diagram tool." };
  };
  const assistant = useAssistantChat({
    projectId: project.id,
    projectName: project.name,
    dispatch: dispatchAssistantTool,
  });
  const [selectedId, setSelectedId] = useState(project.nodes[0]?.id ?? ""),
    [editingName, setEditingName] = useState(false),
    [nameDraft, setNameDraft] = useState(project.name),
    [tab, setTab] = useState<InspectorTab>(readInspectorTab),
    [grid] = useState(true),
    [snap] = useState(true),
    [leftTab, setLeftTab] = useState<"shapes" | "layers" | "code">("shapes"),
    [leftWidth, setLeftWidth] = useState(250),
    [rightWidth, setRightWidth] = useState(250),
    [rightPanelOpen, setRightPanelOpen] = useState(true),
    [exportOpen, setExportOpen] = useState(false),
    [exportTab, setExportTab] = useState<"export" | "link" | "share">("export"),
    [exportBusy, setExportBusy] = useState(false),
    [exportFormat, setExportFormat] = useState<ExportFormat>(() => readExportSettings().format),
    [exportTransparent, setExportTransparent] = useState(() => readExportSettings().transparent),
    [exportQuality, setExportQuality] = useState(() => readExportSettings().quality),
    [exportDpi, setExportDpi] = useState(() => readExportSettings().dpi),
    [exportMargin, setExportMargin] = useState(() => readExportSettings().margin),
    [exportPreview, setExportPreview] = useState(""),
    [exportPreviewLoading, setExportPreviewLoading] = useState(false),
    [exportPreviewFailed, setExportPreviewFailed] = useState(false),
    [exportPreviewOpen, setExportPreviewOpen] = useState(false),
    [exportPreviewZoom, setExportPreviewZoom] = useState(100),
    [liveShareEnabled, setLiveShareEnabled] = useState(false),
    [liveShareTools, setLiveShareTools] = useState(false),
    [liveSharePath, setLiveSharePath] = useState(""),
    [liveShareLoading, setLiveShareLoading] = useState(true),
    [liveShareBusy, setLiveShareBusy] = useState(false),
    [liveShareError, setLiveShareError] = useState(""),
    [liveShareCopied, setLiveShareCopied] = useState<"" | "link" | "iframe">(""),
    [copyPngBusy, setCopyPngBusy] = useState(false),
    [copyPngDone, setCopyPngDone] = useState(false),
    [shareFormat, setShareFormat] = useState<ShareFormat>("png"),
    [shareUrl, setShareUrl] = useState(""),
    [shareError, setShareError] = useState(""),
    [sharePublishedRevision, setSharePublishedRevision] = useState(""),
    [shareLoading, setShareLoading] = useState(true),
    [shareBusy, setShareBusy] = useState(false),
    [shareDeleteBusy, setShareDeleteBusy] = useState(false),
    [importOpen, setImportOpen] = useState(false),
    [importDragActive, setImportDragActive] = useState(false),
    [importFileName, setImportFileName] = useState(""),
    [importDraft, setImportDraft] = useState(() =>
      JSON.stringify({ nodes: project.nodes, edges: project.edges }, null, 2),
    ),
    [importError, setImportError] = useState(""),
    [codeDraft, setCodeDraft] = useState(() => JSON.stringify({ nodes: project.nodes, edges: project.edges }, null, 2)),
    [codeError, setCodeError] = useState(""),
    [codeFormat, setCodeFormat] = useState<"json" | "mermaid">("json"),
    [codeCopied, setCodeCopied] = useState(false),
    [codeFullscreen, setCodeFullscreen] = useState(false),
    [contextMenu, setContextMenu] = useState<{ x: number; y: number; nodeId: string; nodeIds: Array<string> } | null>(
      null,
    ),
    [codeHighlightId, setCodeHighlightId] = useState(""),
    [_codeEditorReady, setCodeEditorReady] = useState(0);
  const reactFlow = useReactFlow(),
    canvas = useRef<HTMLDivElement>(null),
    dropRef = useRef(false),
    exportBusyRef = useRef(false),
    previewOriginalRef = useRef<{
      width: string;
      height: string;
      flex: string;
      overflow: string;
      viewport: Viewport;
    } | null>(null),
    assistantTransformRef = useRef({ scale: 1, translateX: 0, translateY: 0 }),
    assistantImageExportRef = useRef<((options: AssistantRenderOptions) => Promise<string | null>) | null>(null);
  const latestDiagram = useRef({ nodes, edges });
  useEffect(() => {
    latestDiagram.current = { nodes, edges };
  }, [nodes, edges]);
  const diagramRevision = useCallback(
    (items = nodes, connections = edges) => md5(JSON.stringify({ nodes: items, edges: connections })),
    [nodes, edges],
  );
  const sharedImageStale = Boolean(sharePublishedRevision) && sharePublishedRevision !== diagramRevision();
  useEffect(() => {
    let active = true;
    void getProjectShares(getAccessToken, project.id)
      .then((result) => {
        if (active) {
          const current = result.shares.find((share) => share.format === shareFormat);
          setSharePublishedRevision(current?.revision ?? "");
          setShareUrl(current?.url ?? "");
        }
      })
      .catch(() => {
        /* Sharing is optional until the first publish. */
      })
      .finally(() => {
        if (active) {
          setShareLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [getAccessToken, project.id, shareFormat]);
  useCanvasWheelNavigation(reactFlow, canvas, 0.5, 2);
  const layerRoot = useRef<Root | null>(null);
  const layerHost = useRef<HTMLDivElement | null>(null);
  const codeEditorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const codeDecorationRef = useRef<Array<string>>([]);
  const selectionStart = useRef<{ x: number; y: number } | null>(null);
  const layerAnchor = useRef("");
  const inspectorScrollRef = useRef<HTMLDivElement | null>(null);
  const [initialInspectorScroll] = useState(readInspectorScrollPositions);
  const inspectorScrollPositions = useRef<InspectorScrollPositions>(initialInspectorScroll);
  const inspectorScrollSaveTimer = useRef<number | null>(null);
  const saveInspectorScroll = (tabToSave: InspectorTab, top: number) => {
    inspectorScrollPositions.current[tabToSave] = Math.max(0, top);
    if (inspectorScrollSaveTimer.current !== null) {
      window.clearTimeout(inspectorScrollSaveTimer.current);
    }
    inspectorScrollSaveTimer.current = window.setTimeout(() => {
      writeInspectorScrollPositions(inspectorScrollPositions.current);
      inspectorScrollSaveTimer.current = null;
    }, 120);
  };
  useEffect(() => {
    writeInspectorTab(tab);
  }, [tab]);
  useEffect(() => {
    const flush = () => {
      if (inspectorScrollSaveTimer.current !== null) {
        window.clearTimeout(inspectorScrollSaveTimer.current);
        inspectorScrollSaveTimer.current = null;
      }
      writeInspectorScrollPositions(inspectorScrollPositions.current);
    };
    window.addEventListener("beforeunload", flush);
    return () => {
      window.removeEventListener("beforeunload", flush);
      flush();
    };
  }, []);
  useEffect(() => {
    localStorage.setItem(
      exportSettingsKey,
      JSON.stringify({
        format: exportFormat,
        transparent: exportTransparent,
        quality: exportQuality,
        dpi: exportDpi,
        margin: exportMargin,
      } satisfies ExportSettings),
    );
  }, [exportFormat, exportTransparent, exportQuality, exportDpi, exportMargin]);
  useEffect(() => {
    let active = true;
    void getLiveShareSettings(getAccessToken, project.id)
      .then((settings) => {
        if (!active) {
          return;
        }
        setLiveShareEnabled(settings.enabled);
        setLiveShareTools(settings.tools);
        setLiveSharePath(settings.sharePath);
      })
      .catch(() => {
        if (active) {
          setLiveShareError("Could not load sharing settings.");
        }
      })
      .finally(() => {
        if (active) {
          setLiveShareLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [getAccessToken, project.id]);
  const liveShareUrl = liveShareEnabled && liveSharePath ? `${window.location.origin}${liveSharePath}` : "";
  const liveShareIframe = liveShareUrl
    ? `<iframe src="${liveShareUrl}" title="${escapeHtmlAttribute(`${project.name} — Archboard presentation`)}" width="960" height="600" loading="lazy" allowfullscreen style="border:0;width:100%;height:600px"></iframe>`
    : "";
  const undoDiagram = useCallback(() => {
    const previous = undo();
    if (previous) {
      setNodes(previous.nodes);
      setEdges(previous.edges);
    }
  }, [undo, setNodes, setEdges]);
  const redoDiagram = useCallback(() => {
    const next = redo();
    if (next) {
      setNodes(next.nodes);
      setEdges(next.edges);
    }
  }, [redo, setNodes, setEdges]);
  const saveProjectName = () => {
    const name = nameDraft.trim();
    if (name) {
      renameProjectRecord(project.id, name);
      setNameDraft(name);
    } else {
      setNameDraft(project.name);
    }
    setEditingName(false);
  };
  const goHome = () => {
    closeActiveProject();
    navigate(profileHash ? `/${profileHash}` : "/");
  };
  const applyLayerSelection = useCallback(
    (ids: Array<string>, primary: string) => {
      const selected = new Set(ids);
      setSelectedId(primary);
      setNodes((items) =>
        items.map((item) =>
          item.selected === selected.has(item.id) ? item : { ...item, selected: selected.has(item.id) },
        ),
      );
      setEdges((items) =>
        items.map((item) =>
          item.selected === selected.has(item.id) ? item : { ...item, selected: selected.has(item.id) },
        ),
      );
    },
    [setNodes, setEdges],
  );
  const selectLayer = useCallback(
    (id: string, options: { toggle: boolean; range: boolean; order: Array<string> }) => {
      const selectedNow = new Set([
        ...nodes.filter((item) => item.selected).map((item) => item.id),
        ...edges.filter((item) => item.selected).map((item) => item.id),
      ]);
      if (options.range && layerAnchor.current) {
        const from = options.order.indexOf(layerAnchor.current),
          to = options.order.indexOf(id);
        if (from >= 0 && to >= 0) {
          const [start, end] = from <= to ? [from, to] : [to, from];
          applyLayerSelection(options.order.slice(start, end + 1), id);
          return;
        }
      }
      if (options.toggle) {
        const next = new Set(selectedNow);
        if (next.has(id)) {
          next.delete(id);
        } else {
          next.add(id);
        }
        layerAnchor.current = id;
        applyLayerSelection([...next], next.has(id) ? id : next.has(selectedId) ? selectedId : ([...next][0] ?? ""));
        return;
      }
      layerAnchor.current = id;
      applyLayerSelection([id], id);
    },
    [nodes, edges, applyLayerSelection, selectedId],
  );
  useEffect(() => {
    const host = document.createElement("div");
    host.className = "layers-float-host";
    layerHost.current = host;
    const panel = document.querySelector(".left-panel");
    const footer = panel?.querySelector(".left-footer");
    if (panel && footer) {
      panel.insertBefore(host, footer);
    } else {
      panel?.append(host);
    }
    layerRoot.current = createRoot(host);
    return () => {
      const root = layerRoot.current;
      layerRoot.current = null;
      window.queueMicrotask(() => {
        root?.unmount();
        host.remove();
      });
    };
  }, []);
  const diagramJson = useCallback(
    () => JSON.stringify({ nodes: nodes.map(normalizeNodeDimensions), edges }, null, 2),
    [nodes, edges],
  );
  const mermaidDiagram = () => {
    const ids = new Map(nodes.map((node, index) => [node.id, safeMermaidId(node.id, index)]));
    const lines = ["flowchart TB"];
    nodes.forEach((node) => {
      const id = required(ids.get(node.id), "Missing node id mapping");
      const label = cleanMermaidText(node.data.label || node.id);
      const kind = node.data.kind;
      if (kind === "container") {
        lines.push(`  subgraph ${id}["${label}"]`);
        nodes
          .filter((child) => child.parentId === node.id)
          .forEach((child) => {
            const childId = required(ids.get(child.id), "Missing node id mapping");
            const childLabel = cleanMermaidText(child.data.label || child.id);
            if (child.data.kind === "ellipse") {
              lines.push(`    ${childId}(["${childLabel}"])`);
            } else if (child.data.kind === "diamond") {
              lines.push(`    ${childId}{"${childLabel}"}`);
            } else {
              lines.push(`    ${childId}["${childLabel}"]`);
            }
          });
        lines.push("  end");
      } else if (!node.parentId) {
        if (kind === "ellipse") {
          lines.push(`  ${id}(["${label}"])`);
        } else if (kind === "diamond") {
          lines.push(`  ${id}{"${label}"}`);
        } else {
          lines.push(`  ${id}["${label}"]`);
        }
      }
    });

    edges.forEach((edge) => {
      const source = ids.get(edge.source);
      const target = ids.get(edge.target);
      if (!source || !target) {
        return;
      }
      const label = edge.data?.label ? `|${cleanMermaidText(edge.data.label)}|` : "";
      if (edge.data?.arrow === "double") {
        lines.push(`  ${source} <--${label}--> ${target}`);
      } else if (edge.data?.arrow === "none") {
        lines.push(`  ${source} ---${label} ${target}`);
      } else {
        lines.push(`  ${source} -->${label} ${target}`);
      }
    });
    return lines.join("\n");
  };
  const applyDiagramJson = (source: string, closeImport = false) => {
    try {
      const value = parseDiagramJson(source);
      setNodes(value.nodes);
      setEdges(value.edges);
      setCodeDraft(JSON.stringify(value, null, 2));
      setCodeError("");
      setImportError("");
      if (closeImport) {
        setImportOpen(false);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid diagram JSON.";
      if (closeImport) {
        setImportError(message);
      } else {
        setCodeError(message);
      }
    }
  };
  const refreshCodeSource = () => {
    setCodeError("");
    setCodeCopied(false);
    setCodeDraft(codeFormat === "mermaid" ? mermaidDiagram() : diagramJson());
  };
  const copyCodeSource = async () => {
    const source = codeFormat === "mermaid" ? mermaidDiagram() : codeDraft;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(source);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = source;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.append(textarea);
        textarea.select();
        let copied = false;
        try {
          copied = document.execCommand("copy");
        } finally {
          textarea.remove();
        }
        if (!copied) {
          throw new Error("Clipboard access is unavailable.");
        }
      }
      setCodeError("");
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 1400);
    } catch {
      setCodeCopied(false);
      setCodeError("Could not copy the code. Select it and copy it manually.");
    }
  };
  const downloadMermaidMarkdown = () => {
    const source = mermaidDiagram();
    const blob = new Blob([`## ${project.name}\n\n\`\`\`mermaid\n${source}\n\`\`\`\n`], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${
      project.name
        .replaceAll(/[^a-z0-9]+/gi, "-")
        .replaceAll(/^-|-$/g, "")
        .toLowerCase() || "diagram"
    }.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const openImportDialog = () => {
    setImportDraft(diagramJson());
    setImportError("");
    setImportFileName("");
    setImportOpen(true);
  };
  const readImportFile = (file: File) => {
    setImportFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setImportDraft(String(reader.result));
      setImportError("");
    };
    reader.onerror = () => setImportError("Could not read that file.");
    reader.readAsText(file);
  };
  useEffect(() => {
    if (layerHost.current) {
      layerHost.current.style.display = leftTab === "layers" ? "block" : "none";
    }
  }, [leftTab]);
  useEffect(() => {
    if (leftTab !== "code" || !codeHighlightId || !codeEditorRef.current) {
      return;
    }
    const marker = `"id": "${codeHighlightId}"`;
    const model = codeEditorRef.current.getModel();
    if (!model) {
      return;
    }
    const start = model.getValue().indexOf(marker);
    if (start < 0) {
      return;
    }
    const editor = codeEditorRef.current;
    const objectStartIndex = model.getValue().lastIndexOf("{", start - 1);
    if (objectStartIndex < 0) {
      return;
    }
    let depth = 0,
      inString = false,
      escaped = false,
      end = -1;
    for (let index = objectStartIndex; index < model.getValue().length; index++) {
      const character = model.getValue()[index];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (character === "\\" && inString) {
        escaped = true;
        continue;
      }
      if (character === '"') {
        inString = !inString;
        continue;
      }
      if (inString) {
        continue;
      }
      if (character === "{") {
        depth += 1;
      }
      if (character === "}" && --depth === 0) {
        end = index + 1;
        break;
      }
    }
    if (end < 0) {
      return;
    }
    const objectStart = model.getPositionAt(objectStartIndex);
    const objectEnd = model.getPositionAt(end);
    const range = {
      startLineNumber: objectStart.lineNumber,
      startColumn: objectStart.column,
      endLineNumber: objectEnd.lineNumber,
      endColumn: objectEnd.column,
    };
    requestAnimationFrame(() => {
      editor.focus();
      editor.revealRangeInCenter(range);
      editor.setSelection(range);
      codeDecorationRef.current = editor.deltaDecorations(codeDecorationRef.current, [
        {
          range,
          options: {
            className: "code-node-highlight",
            isWholeLine: false,
            overviewRuler: { color: "#1c8da5", position: 4 },
          },
        },
      ]);
    });
  }, [leftTab, codeHighlightId]);
  const startPanelResize = (side: "left" | "right", event: React.PointerEvent) => {
    event.preventDefault();
    const start = event.clientX,
      width = side === "left" ? leftWidth : rightWidth;
    document.body.classList.add("panel-resizing");
    const move = (current: PointerEvent) => {
      const next = Math.max(
        190,
        Math.min(420, width + (side === "left" ? current.clientX - start : start - current.clientX)),
      );
      if (side === "left") {
        setLeftWidth(next);
      } else {
        setRightWidth(next);
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.body.classList.remove("panel-resizing");
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  useEffect(() => {
    const onDragStart = (event: DragEvent) => {
      const item = isClosestCapable(event.target) ? event.target.closest(".shape-item") : null;
      if (!item) {
        return;
      }
      const kind = shapeOptions.find(([, label]) => item.textContent?.includes(label))?.[0];
      if (kind) {
        event.dataTransfer?.setData("application/archboard-shape", kind);
      }
    };
    document.addEventListener("dragstart", onDragStart);
    return () => document.removeEventListener("dragstart", onDragStart);
  }, []);
  useEffect(() => {
    const surface = canvas.current;
    if (!surface) {
      return;
    }
    const onDrop = (event: DragEvent) => {
      event.preventDefault();
      const kind = event.dataTransfer?.getData("application/archboard-shape");
      if (!kind || !isOption(kind, ...shapeKinds)) {
        return;
      }
      dropRef.current = true;
      const position = reactFlow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      const width =
          kind === "text"
            ? 180
            : kind === "image"
              ? 300
              : kind === "container"
                ? 330
                : kind === "diamond"
                  ? 120
                  : kind === "line"
                    ? 170
                    : 170,
        height =
          kind === "text"
            ? 48
            : kind === "image"
              ? 180
              : kind === "container"
                ? 220
                : kind === "diamond"
                  ? 120
                  : kind === "line"
                    ? 32
                    : 76;
      const frame = kind === "container" ? undefined : findContainingFrame(nodes, position, width, height);
      snapshot();
      const id = `${kind}-${Date.now()}`;
      const droppedNode: Node<NodeData> = {
        id,
        type: "shape",
        position: frame ? { x: position.x - frame.position.x, y: position.y - frame.position.y } : position,
        zIndex: kind === "container" ? 0 : 2,
        selected: true,
        style: { width, height },
        data: { ...baseData(kind), width, height },
      };
      if (frame) {
        droppedNode.parentId = frame.id;
        droppedNode.extent = "parent";
      }
      setNodes((ns) => [...ns.map((item) => ({ ...item, selected: false })), droppedNode]);
      setSelectedId(id);
    };
    surface.addEventListener("dragover", (event) => event.preventDefault());
    surface.addEventListener("drop", onDrop);
    return () => surface.removeEventListener("drop", onDrop);
  }, [reactFlow, setNodes, snapshot, nodes]);
  useEffect(() => {
    setDiagram(nodes, edges);
    saveActiveDiagram(project.id, nodes, edges);
    const active = readActiveProject();
    if (!active) {
      return;
    }
    const timer = window.setTimeout(() => {
      void syncProjectToRemote(active.project).catch(() => {
        /* Sync failures are retried on the next diagram change. */
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [nodes, edges, project.id, setDiagram, syncProjectToRemote]);
  useEffect(() => {
    if (!diagramStoreInitialized.current) {
      diagramStoreInitialized.current = true;
      return;
    }
    saveActiveDiagram(project.id, state.nodes, state.edges);
  }, [project.id, state.edges, state.nodes]);
  const deleteDiagramObjects = useCallback(
    (nodeIds: Array<string>, edgeIds: Array<string>) => {
      if (!nodeIds.length && !edgeIds.length) {
        return;
      }
      snapshot();
      const removed = new Set(nodeIds);
      setNodes((items) => {
        const absolute: (node: Node<NodeData>, seen?: Set<string>) => { x: number; y: number } = (
          node,
          seen = new Set<string>(),
        ) => {
          const parent = node.parentId ? items.find((item) => item.id === node.parentId) : undefined;
          if (!parent || seen.has(node.id)) {
            return node.position;
          }
          seen.add(node.id);
          const point = absolute(parent, seen);
          return { x: point.x + node.position.x, y: point.y + node.position.y };
        };
        const hasRemovedAncestor = (node: Node<NodeData>) => {
          const seen = new Set<string>();
          let parentId = node.parentId;
          while (parentId && !seen.has(parentId)) {
            if (removed.has(parentId)) {
              return true;
            }
            seen.add(parentId);
            parentId = items.find((item) => item.id === parentId)?.parentId;
          }
          return false;
        };
        return items
          .map((item) => (hasRemovedAncestor(item) ? positionNodeInFrame(item, absolute(item)) : item))
          .filter((item) => !removed.has(item.id));
      });
      setEdges((items) =>
        items.filter((edge) => !edgeIds.includes(edge.id) && !removed.has(edge.source) && !removed.has(edge.target)),
      );
      setSelectedId("");
    },
    [snapshot, setNodes, setEdges],
  );
  const deleteSelected = useCallback(() => {
    const selectedNodes = nodes.filter((n) => n.selected || n.id === selectedId).map((n) => n.id),
      selectedEdges = edges.filter((e) => e.selected || e.id === selectedId).map((e) => e.id);
    deleteDiagramObjects(selectedNodes, selectedEdges);
  }, [nodes, edges, selectedId, deleteDiagramObjects]);
  const deleteShapes = useCallback((ids: Array<string>) => deleteDiagramObjects(ids, []), [deleteDiagramObjects]);
  const clipboard = useRef<{
    nodes: Array<Node<NodeData>>;
    edges: Array<Edge<EdgeData>>;
  } | null>(null);
  const pasteStep = useRef(0);
  const copySelectedShapes = useCallback((): Array<string> | null => {
    const ids = new Set(nodes.filter((node) => node.selected || node.id === selectedId).map((node) => node.id));
    if (!ids.size) {
      return null;
    }
    let expanded = true;
    while (expanded) {
      expanded = false;
      nodes.forEach((node) => {
        if (node.parentId && ids.has(node.parentId) && !ids.has(node.id)) {
          ids.add(node.id);
          expanded = true;
        }
      });
    }
    clipboard.current = {
      nodes: nodes
        .filter((node) => ids.has(node.id))
        .map((node) => ({
          ...node,
          data: { ...node.data },
          style: { ...node.style },
          selected: false,
        })),
      edges: edges
        .filter((edge) => ids.has(edge.source) && ids.has(edge.target))
        .map(({ data, ...edge }) => {
          const copy: Edge<EdgeData> = { ...edge, selected: false };
          if (data !== undefined) {
            copy.data = { ...data };
          }
          return copy;
        }),
    };
    pasteStep.current = 0;
    return [...ids];
  }, [nodes, edges, selectedId]);
  const pasteShapes = useCallback(() => {
    const payload = clipboard.current;
    if (!payload?.nodes.length) {
      return;
    }
    snapshot();
    pasteStep.current += 1;
    const offset = 24 * pasteStep.current;
    const stamp = Date.now();
    const ids = new Map<string, string>();
    payload.nodes.forEach((node, index) => {
      ids.set(node.id, `${node.data.kind}-${stamp}-${index}`);
    });
    const pastedNodes = payload.nodes.map((original) => {
      const { parentId: oldParentId, extent, ...node } = original;
      const parentId = oldParentId ? ids.get(oldParentId) : undefined;
      const position = oldParentId && !parentId ? absoluteNodePosition(original, nodes) : node.position;
      const pasted: Node<NodeData> = {
        ...node,
        id: required(ids.get(node.id), "Missing node id mapping"),
        position: { x: position.x + offset, y: position.y + offset },
        selected: true,
        dragging: false,
      };
      if (parentId) {
        pasted.parentId = parentId;
        if (extent !== undefined) {
          pasted.extent = extent;
        }
      }
      return pasted;
    });
    const pastedEdges: Array<Edge<EdgeData>> = payload.edges.map((edge, index) => ({
      ...edge,
      id: `edge-${stamp}-${index}`,
      source: required(ids.get(edge.source), "Missing node id mapping"),
      target: required(ids.get(edge.target), "Missing node id mapping"),
      selected: false,
    }));
    setNodes((items) => [...items.map((item) => ({ ...item, selected: false })), ...pastedNodes]);
    setEdges((items) => [...items.map((item) => ({ ...item, selected: false })), ...pastedEdges]);
    setSelectedId(pastedNodes[0]?.id ?? "");
    setContextMenu(null);
  }, [snapshot, setNodes, setEdges, nodes]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          redoDiagram();
        } else {
          undoDiagram();
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "y") {
        redoDiagram();
      }
      const target = isEditableTarget(e.target) ? e.target : null;
      const typing = target
        ? target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
        : false;
      const selection = window.getSelection();
      const editingText = target
        ? ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
          (target.isContentEditable && !!selection && !selection.isCollapsed)
        : false;
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !editingText) {
        const key = e.key.toLowerCase();
        if (key === "c") {
          if (copySelectedShapes()) {
            e.preventDefault();
          }
        } else if (key === "x") {
          const copied = copySelectedShapes();
          if (copied) {
            e.preventDefault();
            deleteShapes(copied);
          }
        } else if (key === "v") {
          if (clipboard.current?.nodes.length) {
            e.preventDefault();
            pasteShapes();
          }
        }
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (typing) {
          return;
        }
        e.preventDefault();
        deleteSelected();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [redoDiagram, undoDiagram, copySelectedShapes, deleteSelected, deleteShapes, pasteShapes]);
  const selected = nodes.find((n) => n.id === selectedId),
    selectedEdge = edges.find((e) => e.id === selectedId);
  const availableTabs: [InspectorTab, ...Array<InspectorTab>] = selectedEdge
    ? ["connector"]
    : selected?.data.kind === "line"
      ? ["connector", "appearance", "themes"]
      : ["text", "appearance", "themes"];
  const activeTab = availableTabs.includes(tab) ? tab : availableTabs[0];
  useEffect(() => {
    const node = inspectorScrollRef.current;
    if (node) {
      node.scrollTop = inspectorScrollPositions.current[activeTab] ?? 0;
    }
  }, [activeTab]);
  const absolutePosition = useCallback(
    function absolutePosition(node: Node<NodeData>, allNodes = nodes): { x: number; y: number } {
      const parent = node.parentId ? allNodes.find((item) => item.id === node.parentId) : undefined;
      if (!parent) {
        return node.position;
      }
      const parentPosition = absolutePosition(parent, allNodes),
        parentWidth = Number(parent.style?.width ?? parent.data.width ?? 330),
        parentHeight = Number(parent.style?.height ?? parent.data.height ?? 220),
        savedAsAbsolute = node.position.x > parentWidth || node.position.y > parentHeight;
      return savedAsAbsolute
        ? node.position
        : { x: node.position.x + parentPosition.x, y: node.position.y + parentPosition.y };
    },
    [nodes],
  );
  const getExportBounds = useCallback(
    (includedNodeIds?: ReadonlySet<string>) => {
      const items = nodes
        .filter((node) => !includedNodeIds || includedNodeIds.has(node.id))
        .map((node) => ({
          position: absolutePosition(node),
          width: Number(node.style?.width ?? node.data.width ?? 170),
          height: Number(node.style?.height ?? node.data.height ?? 76),
        }));
      if (!items.length) {
        return null;
      }
      let minX = Math.min(...items.map((item) => item.position.x));
      let minY = Math.min(...items.map((item) => item.position.y));
      let maxX = Math.max(...items.map((item) => item.position.x + item.width));
      let maxY = Math.max(...items.map((item) => item.position.y + item.height));

      const canvasElement = canvas.current;
      if (canvasElement) {
        const canvasRect = canvasElement.getBoundingClientRect();
        const viewport = reactFlow.getViewport();
        const zoom = viewport.zoom || 1;
        const includedEdgeIds = includedNodeIds
          ? new Set(
              edges
                .filter((edge) => includedNodeIds.has(edge.source) && includedNodeIds.has(edge.target))
                .map((edge) => edge.id),
            )
          : null;
        canvasElement.querySelectorAll<HTMLElement>(".edge-label").forEach((label) => {
          if (includedEdgeIds) {
            const edgeId = label.dataset.edgeId ?? label.closest<HTMLElement>(".react-flow__edge")?.dataset.id;
            if (!edgeId || !includedEdgeIds.has(edgeId)) {
              return;
            }
          }
          const rect = label.getBoundingClientRect();
          const labelMinX = (rect.left - canvasRect.left - viewport.x) / zoom;
          const labelMinY = (rect.top - canvasRect.top - viewport.y) / zoom;
          const labelMaxX = (rect.right - canvasRect.left - viewport.x) / zoom;
          const labelMaxY = (rect.bottom - canvasRect.top - viewport.y) / zoom;
          minX = Math.min(minX, labelMinX);
          minY = Math.min(minY, labelMinY);
          maxX = Math.max(maxX, labelMaxX);
          maxY = Math.max(maxY, labelMaxY);
        });
      }

      return { minX, minY, maxX, maxY };
    },
    [nodes, edges, absolutePosition, reactFlow],
  );
  const frameAt = useCallback(
    (position: { x: number; y: number }, width: number, height: number, ignoredId?: string) =>
      nodes.find((frame) => {
        if (frame.data.kind !== "container" || frame.id === ignoredId) {
          return false;
        }
        const framePosition = absolutePosition(frame);
        const frameWidth = Number(frame.style?.width ?? frame.data.width ?? 330),
          frameHeight = Number(frame.style?.height ?? frame.data.height ?? 220);
        const overlaps =
          position.x < framePosition.x + frameWidth &&
          position.x + width > framePosition.x &&
          position.y < framePosition.y + frameHeight &&
          position.y + height > framePosition.y;
        return overlaps;
      }),
    [nodes, absolutePosition],
  );
  const arrangeFrame = useCallback((frameId: string, items: Array<Node<NodeData>>) => {
    const frame = items.find((item) => item.id === frameId),
      children = items.filter((item) => item.parentId === frameId && item.data.kind !== "container");
    if (!frame || !children.length) {
      return items;
    }
    const columns =
        frame.data.layout === "horizontal"
          ? children.length
          : frame.data.layout === "vertical"
            ? 1
            : Math.max(1, Math.ceil(Math.sqrt(children.length))),
      gap = 18,
      padding = 24,
      titleSpace = 48;
    const cellWidth = Math.max(150, ...children.map((child) => Number(child.style?.width ?? child.data.width ?? 170))),
      cellHeight = Math.max(56, ...children.map((child) => Number(child.style?.height ?? child.data.height ?? 76)));
    const rows = Math.ceil(children.length / columns),
      width = padding * 2 + columns * cellWidth + (columns - 1) * gap,
      height = titleSpace + padding + rows * cellHeight + (rows - 1) * gap + padding;
    return items.map((item) => {
      if (item.id === frameId) {
        return { ...item, style: { ...item.style, width, height }, data: { ...item.data, width, height } };
      }
      const index = children.findIndex((child) => child.id === item.id);
      return index === -1
        ? item
        : {
            ...item,
            zIndex: 2,
            position: {
              x: padding + (index % columns) * (cellWidth + gap),
              y: titleSpace + Math.floor(index / columns) * (cellHeight + gap),
            },
          };
    });
  }, []);
  useEffect(() => {
    let next = nodes,
      changed = false;
    const framesToArrange = new Set<string>();
    nodes
      .filter((item) => !item.parentId && item.data.kind !== "container")
      .forEach((item) => {
        const position = absolutePosition(item),
          width = Number(item.style?.width ?? item.data.width ?? 170),
          height = Number(item.style?.height ?? item.data.height ?? 76),
          frame = nodes.find((candidate) => {
            if (candidate.data.kind !== "container") {
              return false;
            }
            const framePosition = absolutePosition(candidate),
              frameWidth = Number(candidate.style?.width ?? candidate.data.width ?? 330),
              frameHeight = Number(candidate.style?.height ?? candidate.data.height ?? 220);
            return (
              position.x >= framePosition.x &&
              position.y >= framePosition.y &&
              position.x + width <= framePosition.x + frameWidth &&
              position.y + height <= framePosition.y + frameHeight
            );
          });
        if (frame) {
          const framePosition = absolutePosition(frame);
          next = next.map((candidate) =>
            candidate.id === item.id
              ? {
                  ...candidate,
                  parentId: frame.id,
                  extent: "parent" as const,
                  position: { x: position.x - framePosition.x, y: position.y - framePosition.y },
                }
              : candidate,
          );
          framesToArrange.add(frame.id);
          changed = true;
        }
      });
    framesToArrange.forEach((frameId) => {
      next = arrangeFrame(frameId, next);
    });
    if (changed) {
      setNodes(next);
    }
  }, [nodes, setNodes, arrangeFrame, absolutePosition]);
  const moveNodeToFrame = useCallback(
    (nodeId: string, frameId?: string) => {
      const node = nodes.find((item) => item.id === nodeId),
        frame = frameId ? nodes.find((item) => item.id === frameId && item.data.kind === "container") : undefined;
      if (!node || node.data.kind === "container" || node.parentId === frameId) {
        return;
      }
      const absolute = absolutePosition(node),
        framePosition = frame ? absolutePosition(frame) : undefined;
      snapshot();
      setNodes((items) => {
        let next = items.map((item) =>
          item.id === nodeId
            ? positionNodeInFrame(
                item,
                framePosition ? { x: absolute.x - framePosition.x, y: absolute.y - framePosition.y } : absolute,
                frame?.id,
              )
            : item,
        );
        if (frame) {
          next = arrangeFrame(frame.id, next);
        }
        if (node.parentId) {
          next = arrangeFrame(node.parentId, next);
        }
        return next;
      });
    },
    [nodes, absolutePosition, snapshot, setNodes, arrangeFrame],
  );
  useEffect(() => {
    layerRoot.current?.render(
      <LayerView
        nodes={nodes}
        edges={edges}
        selectedIds={
          new Set([
            ...nodes.filter((item) => item.selected).map((item) => item.id),
            ...edges.filter((item) => item.selected).map((item) => item.id),
          ])
        }
        select={selectLayer}
        moveToFrame={moveNodeToFrame}
      />,
    );
  }, [nodes, edges, moveNodeToFrame, selectLayer]);
  const arrangeSelectedFrame = () => {
    if (selected?.data.kind !== "container") {
      return;
    }
    snapshot();
    setNodes((items) => arrangeFrame(selected.id, items));
  };
  const addShape = useCallback(
    (kind: ShapeKind, pos = { x: 240, y: 160 }) => {
      if (dropRef.current) {
        dropRef.current = false;
        return;
      }
      snapshot();
      const id = `${kind}-${Date.now()}`;
      const width =
          kind === "text"
            ? 180
            : kind === "image"
              ? 300
              : kind === "container"
                ? 330
                : kind === "diamond"
                  ? 120
                  : kind === "line"
                    ? 170
                    : 170,
        height =
          kind === "text"
            ? 48
            : kind === "image"
              ? 180
              : kind === "container"
                ? 220
                : kind === "diamond"
                  ? 120
                  : kind === "line"
                    ? 32
                    : 76;
      const selectedFrame = selected?.data.kind === "container" ? selected : undefined;
      const selectedFramePosition = selectedFrame ? absolutePosition(selectedFrame) : undefined;
      const absolute = selectedFramePosition
        ? { x: selectedFramePosition.x + 24, y: selectedFramePosition.y + 56 }
        : pos;
      const node: Node<NodeData> = {
        id,
        type: "shape",
        position: selectedFrame && kind !== "container" ? { x: 24, y: 56 } : absolute,
        zIndex: kind === "container" ? 0 : 2,
        style: { width, height },
        data: { ...baseData(kind), width, height },
      };
      if (selectedFrame && kind !== "container") {
        node.parentId = selectedFrame.id;
        node.extent = "parent";
      }
      setNodes((ns) => {
        const next = [...ns.map((item) => ({ ...item, selected: false })), { ...node, selected: true }];
        return selectedFrame ? arrangeFrame(selectedFrame.id, next) : next;
      });
      setSelectedId(id);
    },
    [selected, setNodes, snapshot, arrangeFrame, absolutePosition],
  );
  const onConnect = useCallback(
    (connection: Connection) => {
      snapshot();
      const data: EdgeData = {
        route: "straight",
        arrow: "single",
        stroke: "#27576B",
        width: 1.5,
        dashed: false,
        dash: 6,
        gap: 5,
      };
      setEdges((es) =>
        addEdge(
          {
            ...connection,
            id: `edge-${Date.now()}`,
            type: "smart",
            data,
            markerStart: undefined,
            markerEnd: undefined,
          },
          es,
        ),
      );
    },
    [setEdges, snapshot],
  );
  const onReconnect = useCallback(
    (oldEdge: Edge<EdgeData>, connection: Connection) => {
      snapshot();
      setEdges((items) => reconnectEdge(oldEdge, connection, items, { shouldReplaceId: false }));
    },
    [setEdges, snapshot],
  );
  const updateSelected: NodeUpdate = (patch, clear = []) => {
    if (!selected) {
      return;
    }
    snapshot();
    setNodes((ns) =>
      ns.map((n) => {
        if (n.id !== selected.id) {
          return n;
        }
        const data = { ...n.data, ...patch };
        for (const key of clear) {
          delete data[key];
        }
        return { ...n, data, style: { ...n.style, ...patch.style } };
      }),
    );
    const previousCount = connectionPointCount(selected.data.connectionPoints);
    const nextCount = connectionPointCount(patch.connectionPoints ?? selected.data.connectionPoints);
    if (patch.connectionPoints !== undefined && previousCount !== nextCount) {
      const width = Number(selected.style?.width ?? selected.data.width ?? 170);
      const height = Number(selected.style?.height ?? selected.data.height ?? 76);
      setEdges((items) =>
        remapConnectionHandles(items, selected.id, selected.data.kind, previousCount, nextCount, width, height),
      );
    }
  };
  const updateEdge = (patch: Partial<EdgeData>) => {
    if (!selectedEdge) {
      return;
    }
    snapshot();
    setEdges((es) =>
      es.map((edge) => {
        if (edge.id !== selectedEdge.id) {
          return edge;
        }
        const { markerStart: _markerStart, markerEnd: _markerEnd, ...unmarked } = edge;
        return { ...unmarked, data: { ...required(edge.data, "Missing edge data"), ...patch } };
      }),
    );
  };
  const selectedLayoutNodes = () => nodes.filter((node) => node.selected);
  const applyLayoutPositions = (positions: Map<string, { x: number; y: number }>) => {
    if (positions.size < 2) {
      return;
    }
    snapshot();
    setNodes((items) =>
      items.map((node) => {
        const absolute = positions.get(node.id);
        if (!absolute) {
          return node;
        }
        const parent = node.parentId ? items.find((item) => item.id === node.parentId) : undefined;
        const parentPosition = parent ? absolutePosition(parent, items) : undefined;
        return {
          ...node,
          position: parentPosition ? { x: absolute.x - parentPosition.x, y: absolute.y - parentPosition.y } : absolute,
        };
      }),
    );
  };
  const alignSelected = (axis: "left" | "centerX" | "right" | "top" | "centerY" | "bottom") => {
    const items = selectedLayoutNodes();
    if (items.length < 2) {
      return;
    }
    const boxes = items.map((node) => ({
      node,
      position: absolutePosition(node),
      width: Number(node.style?.width ?? node.data.width ?? 170),
      height: Number(node.style?.height ?? node.data.height ?? 76),
    }));
    const left = Math.min(...boxes.map((box) => box.position.x)),
      right = Math.max(...boxes.map((box) => box.position.x + box.width)),
      top = Math.min(...boxes.map((box) => box.position.y)),
      bottom = Math.max(...boxes.map((box) => box.position.y + box.height));
    applyLayoutPositions(
      new Map(
        boxes.map((box) => [
          box.node.id,
          {
            x:
              axis === "left"
                ? left
                : axis === "right"
                  ? right - box.width
                  : axis === "centerX"
                    ? (left + right - box.width) / 2
                    : box.position.x,
            y:
              axis === "top"
                ? top
                : axis === "bottom"
                  ? bottom - box.height
                  : axis === "centerY"
                    ? (top + bottom - box.height) / 2
                    : box.position.y,
          },
        ]),
      ),
    );
  };
  const distributeSelected = (axis: "horizontal" | "vertical") => {
    const items = selectedLayoutNodes();
    if (items.length < 3) {
      return;
    }
    const boxes = items
      .map((node) => ({
        node,
        position: absolutePosition(node),
        width: Number(node.style?.width ?? node.data.width ?? 170),
        height: Number(node.style?.height ?? node.data.height ?? 76),
      }))
      .sort((a, b) => (axis === "horizontal" ? a.position.x - b.position.x : a.position.y - b.position.y));
    const [first] = boxes;
    const last = boxes.at(-1);
    if (!first || !last) {
      return;
    }
    const totalSize = boxes.reduce((sum, box) => sum + (axis === "horizontal" ? box.width : box.height), 0),
      start = axis === "horizontal" ? first.position.x : first.position.y,
      end = axis === "horizontal" ? last.position.x + last.width : last.position.y + last.height,
      gap = (end - start - totalSize) / (boxes.length - 1);
    let cursor = start;
    applyLayoutPositions(
      new Map(
        boxes.map((box) => {
          const position = {
            x: axis === "horizontal" ? cursor : box.position.x,
            y: axis === "vertical" ? cursor : box.position.y,
          };
          cursor += (axis === "horizontal" ? box.width : box.height) + gap;
          return [box.node.id, position] as const;
        }),
      ),
    );
  };
  const tidySelected = () => {
    const items = selectedLayoutNodes();
    if (items.length < 2) {
      return;
    }
    const boxes = items
        .map((node) => ({
          node,
          position: absolutePosition(node),
          width: Number(node.style?.width ?? node.data.width ?? 170),
          height: Number(node.style?.height ?? node.data.height ?? 76),
        }))
        .sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x),
      columns = Math.max(1, Math.ceil(Math.sqrt(boxes.length))),
      cellWidth = Math.max(...boxes.map((box) => box.width)),
      cellHeight = Math.max(...boxes.map((box) => box.height)),
      gap = 32,
      left = Math.min(...boxes.map((box) => box.position.x)),
      top = Math.min(...boxes.map((box) => box.position.y));
    applyLayoutPositions(
      new Map(
        boxes.map((box, index) => [
          box.node.id,
          {
            x: left + (index % columns) * (cellWidth + gap),
            y: top + Math.floor(index / columns) * (cellHeight + gap),
          },
        ]),
      ),
    );
  };
  const autoLayoutSelected = () => {
    const items = selectedLayoutNodes();
    if (items.length < 2) {
      return;
    }
    const ids = new Set(items.map((node) => node.id)),
      ranks = new Map(items.map((node) => [node.id, 0]));
    for (let pass = 0; pass < items.length; pass++) {
      for (const edge of edges) {
        if (ids.has(edge.source) && ids.has(edge.target)) {
          ranks.set(edge.target, Math.max(ranks.get(edge.target) ?? 0, (ranks.get(edge.source) ?? 0) + 1));
        }
      }
    }
    const groups = new Map<number, Array<Node<NodeData>>>();
    for (const node of items) {
      const rank = ranks.get(node.id) ?? 0;
      groups.set(rank, [...(groups.get(rank) ?? []), node]);
    }
    const left = Math.min(...items.map((node) => absolutePosition(node).x)),
      top = Math.min(...items.map((node) => absolutePosition(node).y)),
      positions = new Map<string, { x: number; y: number }>();
    [...groups.entries()]
      .sort(([a], [b]) => a - b)
      .forEach(([rank, group]) => {
        group.forEach((node, index) => {
          positions.set(node.id, { x: left + rank * 260, y: top + index * 150 });
        });
      });
    applyLayoutPositions(positions);
  };
  const handleNodeDragStop = (_event: MouseEvent | TouchEvent, node: Node<NodeData>) => {
    if (node.data.kind === "container") {
      return;
    }
    const currentParent = node.parentId ? nodes.find((item) => item.id === node.parentId) : undefined;
    const parentPosition = currentParent ? absolutePosition(currentParent) : { x: 0, y: 0 };
    const position = (node as Node<NodeData> & { positionAbsolute?: { x: number; y: number } }).positionAbsolute ?? {
      x: node.position.x + parentPosition.x,
      y: node.position.y + parentPosition.y,
    };
    const width = Number(node.style?.width ?? node.data.width ?? 170),
      height = Number(node.style?.height ?? node.data.height ?? 76);
    const intersecting = reactFlow
      .getIntersectingNodes(node, true)
      .find((item) => item.data.kind === "container" && item.id !== node.id);
    const frame = intersecting
      ? nodes.find((item) => item.id === intersecting.id)
      : frameAt(position, width, height, node.id);
    if (frame?.id === node.parentId) {
      return;
    }
    const framePosition = frame ? absolutePosition(frame) : undefined;
    setNodes((items) =>
      items.map((item) =>
        item.id === node.id
          ? positionNodeInFrame(
              item,
              framePosition ? { x: position.x - framePosition.x, y: position.y - framePosition.y } : position,
              frame?.id,
            )
          : item,
      ),
    );
  };
  useEffect(() => {
    if (!exportOpen || exportFormat === "json" || !canvas.current) {
      return;
    }
    let active = true;
    setExportPreviewLoading(true);
    setExportPreviewFailed(false);
    const timer = window.setTimeout(() => {
      if (!canvas.current) {
        return;
      }
      const bounds = getExportBounds();
      if (!bounds) {
        if (active) {
          setExportPreviewLoading(false);
          setExportPreviewFailed(true);
        }
        return;
      }
      const margin = clampExportMargin(exportMargin),
        width = bounds.maxX - bounds.minX + margin * 2,
        height = bounds.maxY - bounds.minY + margin * 2,
        element = canvas.current;
      if (!previewOriginalRef.current) {
        previewOriginalRef.current = {
          width: element.style.width,
          height: element.style.height,
          flex: element.style.flex,
          overflow: element.style.overflow,
          viewport: reactFlow.getViewport(),
        };
      }
      element.classList.add("exporting");
      element.style.width = `${width}px`;
      element.style.height = `${height}px`;
      element.style.flex = "0 0 auto";
      element.style.overflow = "visible";
      void reactFlow.setViewport({ x: margin - bounds.minX, y: margin - bounds.minY, zoom: 1 });
      const previewBackground =
        exportTransparent && (exportFormat === "png" || exportFormat === "svg") ? {} : { backgroundColor: "#f8fafc" };
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          void import("html-to-image")
            .then(({ toPng }) =>
              toPng(element, {
                ...previewBackground,
                skipFonts: true,
                pixelRatio: 1,
                width,
                height,
                style: { width: `${width}px`, height: `${height}px`, flex: "0 0 auto", overflow: "visible" },
              }),
            )
            .then((data) => {
              if (active) {
                setExportPreview(data);
              }
            })
            .catch(() => {
              if (active) {
                setExportPreview("");
                setExportPreviewFailed(true);
              }
            })
            .finally(() => {
              const original = previewOriginalRef.current;
              if (original) {
                element.classList.remove("exporting");
                element.style.width = original.width;
                element.style.height = original.height;
                element.style.flex = original.flex;
                element.style.overflow = original.overflow;
                void reactFlow.setViewport(original.viewport);
              }
              if (active) {
                setExportPreviewLoading(false);
              }
            });
        }),
      );
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [exportOpen, exportTransparent, exportMargin, exportFormat, reactFlow, getExportBounds]);
  useEffect(() => {
    if (exportOpen) {
      return;
    }
    const original = previewOriginalRef.current;
    previewOriginalRef.current = null;
    if (original && canvas.current) {
      const element = canvas.current;
      element.classList.remove("exporting");
      applyExportBoxStyle(element, original);
      void reactFlow.setViewport(original.viewport);
    }
  }, [exportOpen, reactFlow]);
  useEffect(() => {
    if (!exportPreviewOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setExportPreviewOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [exportPreviewOpen]);
  useEffect(() => {
    if (!codeFullscreen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setCodeFullscreen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [codeFullscreen]);
  const closeExportPanel = useCallback(() => {
    setExportOpen(false);
    setExportPreviewLoading(false);
  }, []);
  const exportJson = useCallback(() => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ nodes: nodes.map(normalizeNodeDimensions), edges }, null, 2)], {
        type: "application/json",
      }),
    );
    a.download = `${project.name.replaceAll(/[\\/:*?"<>|]+/g, "-").trim() || "archboard-diagram"}.json`;
    a.click();
  }, [nodes, edges, project.name]);
  const exportImage = useCallback(
    async (
      format: "png" | "svg" | "jpg" | "json" = exportFormat,
      overrides: {
        transparent?: boolean;
        quality?: number;
        dpi?: number;
        margin?: number;
        download?: boolean;
        width?: number;
        height?: number;
        scale?: number;
        originX?: number;
        originY?: number;
        nodeIds?: ReadonlyArray<string>;
        filename?: string;
      } = {},
    ) => {
      if (format === "json") {
        exportJson();
        closeExportPanel();
        return null;
      }
      const canvasElement = canvas.current;
      if (!canvasElement || exportBusyRef.current) {
        return null;
      }
      const includedNodeIds = overrides.nodeIds ? new Set(overrides.nodeIds) : undefined;
      const includedEdgeIds = includedNodeIds
        ? new Set(
            edges
              .filter((edge) => includedNodeIds.has(edge.source) && includedNodeIds.has(edge.target))
              .map((edge) => edge.id),
          )
        : undefined;
      const hiddenElements: Array<{ element: HTMLElement; visibility: string }> = [];
      if (includedNodeIds) {
        canvasElement
          .querySelectorAll<HTMLElement>(
            ".react-flow__node[data-id], .react-flow__edge[data-id], .edge-label[data-edge-id], .diagram-reference-layer",
          )
          .forEach((element) => {
            if (element.classList.contains("diagram-reference-layer")) {
              hiddenElements.push({ element, visibility: element.style.visibility });
              element.style.visibility = "hidden";
              return;
            }
            const id = element.matches(".react-flow__node")
              ? element.dataset.id
              : (element.dataset.edgeId ?? element.dataset.id);
            const isIncluded =
              id !== undefined &&
              (element.matches(".react-flow__node") ? includedNodeIds.has(id) : includedEdgeIds?.has(id) === true);
            if (isIncluded) {
              return;
            }
            hiddenElements.push({ element, visibility: element.style.visibility });
            element.style.visibility = "hidden";
          });
      }
      const restoreHiddenElements = () => {
        for (const { element, visibility } of hiddenElements) {
          element.style.visibility = visibility;
        }
      };
      const originalViewport = reactFlow.getViewport(),
        originalWidth = canvasElement.style.width,
        originalHeight = canvasElement.style.height,
        originalFlex = canvasElement.style.flex,
        originalOverflow = canvasElement.style.overflow;
      const bounds = getExportBounds(includedNodeIds);
      if (!bounds) {
        restoreHiddenElements();
        return null;
      }
      exportBusyRef.current = true;
      setExportBusy(true);
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      const explicitViewport =
        overrides.width !== undefined ||
        overrides.height !== undefined ||
        overrides.scale !== undefined ||
        overrides.originX !== undefined ||
        overrides.originY !== undefined;
      const margin = clampExportMargin(overrides.margin ?? exportMargin),
        minX = bounds.minX,
        minY = bounds.minY;
      const exportWidth = Math.max(
        1,
        Math.round(explicitViewport ? (overrides.width ?? 1200) : bounds.maxX - bounds.minX + margin * 2),
      );
      const exportHeight = Math.max(
        1,
        Math.round(explicitViewport ? (overrides.height ?? 800) : bounds.maxY - bounds.minY + margin * 2),
      );
      const scale = overrides.scale ?? 1,
        originX = overrides.originX ?? 0,
        originY = overrides.originY ?? 0;
      const transparent = overrides.transparent ?? exportTransparent,
        quality = overrides.quality ?? exportQuality,
        dpi = overrides.dpi ?? exportDpi;
      const backgroundColor = transparent ? undefined : "#f8fafc";
      const element = canvasElement;
      try {
        element.classList.add("exporting");
        applyExportBoxStyle(element, {
          width: `${exportWidth}px`,
          height: `${exportHeight}px`,
          flex: "0 0 auto",
          overflow: "visible",
        });
        void reactFlow.setViewport(
          explicitViewport
            ? { x: -originX * scale, y: -originY * scale, zoom: scale }
            : { x: margin - minX, y: margin - minY, zoom: 1 },
        );
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        });
        if (explicitViewport) {
          const renderedViewport = reactFlow.getViewport();
          assistantTransformRef.current = {
            scale: renderedViewport.zoom,
            translateX: renderedViewport.x,
            translateY: renderedViewport.y,
          };
        }
        const exportStyle = {
          width: `${exportWidth}px`,
          height: `${exportHeight}px`,
          flex: "0 0 auto",
          overflow: "visible",
        };
        const background = backgroundColor === undefined ? {} : { backgroundColor };
        const options = {
          ...background,
          skipFonts: true,
          quality: quality / 100,
          pixelRatio: explicitViewport ? 1 : dpi / 96,
          width: exportWidth,
          height: exportHeight,
          style: exportStyle,
        };
        const { toPng, toJpeg, toSvg } = await import("html-to-image");
        const data =
          format === "png"
            ? await toPng(element, options)
            : format === "jpg"
              ? await toJpeg(element, options)
              : await toSvg(element, {
                  ...background,
                  skipFonts: true,
                  width: exportWidth,
                  height: exportHeight,
                  style: exportStyle,
                });
        if (overrides.download !== false) {
          const a = document.createElement("a");
          a.href = data;
          a.download = overrides.filename ?? `archboard.${format === "jpg" ? "jpg" : format}`;
          a.click();
          closeExportPanel();
        }
        return data;
      } finally {
        element.classList.remove("exporting");
        applyExportBoxStyle(element, {
          width: originalWidth,
          height: originalHeight,
          flex: originalFlex,
          overflow: originalOverflow,
        });
        void reactFlow.setViewport(originalViewport);
        restoreHiddenElements();
        setExportBusy(false);
        exportBusyRef.current = false;
      }
    },
    [
      exportFormat,
      exportJson,
      closeExportPanel,
      reactFlow,
      getExportBounds,
      exportMargin,
      exportTransparent,
      exportQuality,
      exportDpi,
      edges,
    ],
  );
  useEffect(() => {
    assistantImageExportRef.current = (options) =>
      exportImage("png", { ...options, download: false, transparent: false, dpi: 96 });
  }, [exportImage]);
  const copyPngToClipboard = async () => {
    if (copyPngBusy || exportBusyRef.current) {
      return;
    }
    if (!navigator.clipboard || typeof ClipboardItem === "undefined") {
      window.alert("Copying images to the clipboard is not supported in this browser.");
      return;
    }
    setCopyPngBusy(true);
    try {
      const data = await exportImage("png", { download: false, transparent: true });
      if (!data) {
        throw new Error("Could not compile the diagram image.");
      }
      const blob = await (await fetch(data)).blob();
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setCopyPngDone(true);
      window.setTimeout(() => setCopyPngDone(false), 1600);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Could not copy the image to the clipboard.");
    } finally {
      setCopyPngBusy(false);
    }
  };
  const updateLiveShare = async (enabled: boolean, tools: boolean) => {
    if (liveShareBusy || liveShareLoading) {
      return;
    }
    setLiveShareEnabled(enabled);
    setLiveShareTools(tools);
    setLiveShareBusy(true);
    setLiveShareError("");
    try {
      const settings = await setLiveShareSettings(getAccessToken, project.id, enabled, tools);
      setLiveSharePath(settings.sharePath);
    } catch (error) {
      setLiveShareError(error instanceof Error ? error.message : "Could not update sharing settings.");
      void getLiveShareSettings(getAccessToken, project.id)
        .then((settings) => {
          setLiveShareEnabled(settings.enabled);
          setLiveShareTools(settings.tools);
          setLiveSharePath(settings.sharePath);
        })
        .catch(() => undefined);
    } finally {
      setLiveShareBusy(false);
    }
  };
  const copyLiveShare = async (value: string, kind: "link" | "iframe") => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const area = document.createElement("textarea");
      area.value = value;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.append(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setLiveShareCopied(kind);
    window.setTimeout(() => setLiveShareCopied(""), 1600);
  };

  const publishShare = async () => {
    if (shareBusy || exportBusyRef.current) {
      return;
    }
    const sourceRevision = diagramRevision();
    setShareBusy(true);
    setShareError("");
    try {
      const data = await exportImage(shareFormat, { download: false, transparent: true });
      if (!data) {
        throw new Error("Could not compile the diagram image.");
      }
      if (diagramRevision(latestDiagram.current.nodes, latestDiagram.current.edges) !== sourceRevision) {
        throw new Error("The diagram changed while compiling. Publish again.");
      }
      const result = await publishProjectShare(getAccessToken, {
        projectId: project.id,
        format: shareFormat,
        data,
        revision: sourceRevision,
        sourceUpdatedAt: project.updatedAt,
      });
      setSharePublishedRevision(result.share.revision);
      setShareUrl(result.share.url);
    } catch (error) {
      setShareError(error instanceof Error ? error.message : "Could not publish the shared image.");
    } finally {
      setShareBusy(false);
    }
  };
  const stopSharing = async () => {
    if (
      shareBusy ||
      shareDeleteBusy ||
      !shareUrl ||
      !window.confirm(`Stop sharing the public ${shareFormat.toUpperCase()} image?`)
    ) {
      return;
    }
    setShareDeleteBusy(true);
    setShareError("");
    try {
      await deleteProjectShare(getAccessToken, project.id, shareFormat);
      setShareUrl("");
      setSharePublishedRevision("");
    } catch (error) {
      setShareError(error instanceof Error ? error.message : "Could not delete the public image URL.");
    } finally {
      setShareDeleteBusy(false);
    }
  };
  const selectSingleNode = (id: string) => {
    setNodes((items) => items.map((node) => ({ ...node, selected: node.id === id })));
    setEdges((items) => items.map((edge) => ({ ...edge, selected: false })));
    setSelectedId(id);
  };
  const openCodeTab = () => {
    setCodeDraft(diagramJson());
    setCodeError("");
    setLeftTab("code");
  };
  const showNodeInCode = (id: string) => {
    setCodeHighlightId(id);
    openCodeTab();
    setContextMenu(null);
  };
  const exportSelectedPng = (ids: Array<string>) => {
    const includedNodeIds = collectDescendantNodeIds(nodes, ids);
    const projectFileName = project.name.replaceAll(/[\\/:*?"<>|]+/g, "-").trim() || "archboard";
    void exportImage("png", {
      nodeIds: [...includedNodeIds],
      filename: `${projectFileName}-selection.png`,
    });
    setContextMenu(null);
  };
  const changeLayerOrder = (ids: Array<string>, mode: "front" | "back" | "forward" | "backward") => {
    const selectedIds = new Set(ids);
    if (!selectedIds.size) {
      return;
    }
    snapshot();
    setNodes((items) => {
      const zIndexes = items.map((item) => Number(item.zIndex ?? 0));
      const highest = Math.max(...zIndexes, 0),
        lowest = Math.min(...zIndexes, 0);
      return items.map((item) => {
        if (!selectedIds.has(item.id)) {
          return item;
        }
        const current = Number(item.zIndex ?? 0);
        const zIndex =
          mode === "front"
            ? highest + 1
            : mode === "back"
              ? lowest - 1
              : mode === "forward"
                ? current + 1
                : current - 1;
        return { ...item, zIndex };
      });
    });
    setContextMenu(null);
  };
  const lineLabelDirectionProps =
    selected?.data.kind === "line" && selected.data.lineLabelDirection !== undefined
      ? { labelDirection: selected.data.lineLabelDirection }
      : {};
  const lineLabelHtmlProps =
    selected?.data.kind === "line" && selected.data.lineLabelHtml !== undefined
      ? { labelHtml: selected.data.lineLabelHtml }
      : {};
  const handleCanvasContextMenu = (event: ReactMouseEvent<HTMLDivElement>) => {
    const targetElement = isElementTarget(event.target) ? event.target : null;
    if (targetElement?.closest(".shape-context-menu")) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const clickedNodeId = targetElement?.closest<HTMLElement>(".react-flow__node[data-id]")?.dataset.id;
    const selectedIds = nodes.filter((item) => item.selected).map((item) => item.id);
    const nodeIds = clickedNodeId && !selectedIds.includes(clickedNodeId) ? [clickedNodeId] : selectedIds;
    const nodeId = clickedNodeId ?? nodeIds[0];
    if (!nodeId) {
      setContextMenu(null);
      return;
    }
    if (clickedNodeId && !selectedIds.includes(clickedNodeId)) {
      selectSingleNode(clickedNodeId);
    }
    setSelectedId(nodeId);
    setContextMenu({ x: event.clientX, y: event.clientY, nodeId, nodeIds });
  };
  return (
    <main className="flex h-screen flex-col bg-canvas-2">
      <header className="flex h-[66px] flex-none basis-[66px] items-center gap-[30px] border-b border-line-3 bg-surface px-[22px]">
        <div className="flex flex-1 items-center gap-2 pl-0.5 text-[13px] text-[#415762] max-[1200px]:hidden">
          <div className="inline-flex items-center overflow-hidden rounded-control border border-line bg-surface shadow-[0_1px_3px_rgb(24_58_67/0.06)] focus-within:border-brand-ring focus-within:shadow-[0_0_0_2px_rgb(74_157_179/0.2)] hover:border-brand-muted hover:bg-[#fbfefe]">
            {editingName ? (
              <input
                ref={documentTitleInputRef}
                className="w-[min(300px,30vw)] border-none bg-surface px-2.5 py-[5px] text-left text-sm font-semibold text-ink-3 outline-none"
                value={nameDraft}
                onChange={(event) => setNameDraft(event.target.value)}
                onBlur={saveProjectName}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    saveProjectName();
                  }
                  if (event.key === "Escape") {
                    setNameDraft(project.name);
                    setEditingName(false);
                  }
                }}
              />
            ) : (
              <>
                <button
                  type="button"
                  className="inline-flex cursor-text items-center overflow-hidden border-r border-none border-r-[#e4eeef] bg-transparent px-3 py-[5px] text-left text-sm leading-none font-semibold tracking-[-0.2px] whitespace-nowrap text-ink-3 hover:border-transparent hover:bg-transparent"
                  onClick={() => setEditingName(true)}
                  title="Rename project"
                >
                  {nameDraft}
                </button>
                <button
                  className="inline-flex h-full w-8 cursor-pointer items-center justify-center rounded-none border-none bg-transparent p-0 text-[#6a9eaa] transition-[color,background,box-shadow] duration-150 hover:bg-[#e8f6f7] hover:text-[#0f687c] focus-visible:shadow-[inset_0_0_0_1px_rgb(74_157_179/0.35)] focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[rgb(74_157_179/0.55)] active:bg-[#d9eef1] active:text-[#0a5668] [&_svg]:size-3.5"
                  type="button"
                  onClick={() => setEditingName(true)}
                  title="Rename project"
                  aria-label="Rename project"
                >
                  <Pencil size={13} strokeWidth={2} />
                </button>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="inline-flex h-[34px] min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-control border border-line bg-surface px-3 text-xs font-semibold tracking-[-0.2px] text-[#415762] transition-[background,border-color,color,box-shadow] duration-150 focus-visible:border-brand-ring focus-visible:shadow-[0_0_0_2px_rgb(74_157_179/0.2)] focus-visible:outline-none hover:enabled:border-brand-muted hover:enabled:bg-[#f1f9fa] hover:enabled:text-brand active:enabled:translate-y-[0.5px] active:enabled:bg-[#e4f2f3] disabled:cursor-not-allowed disabled:border-[#e4eeef] disabled:bg-surface-3 disabled:opacity-45 [&_svg]:size-[15px] [&_svg]:shrink-0"
            onClick={goHome}
            title="Home"
          >
            <Home size={17} />
          </button>
          <button
            type="button"
            className="inline-flex h-[34px] min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-control border border-line bg-surface px-3 text-xs font-semibold tracking-[-0.2px] text-[#415762] transition-[background,border-color,color,box-shadow] duration-150 focus-visible:border-brand-ring focus-visible:shadow-[0_0_0_2px_rgb(74_157_179/0.2)] focus-visible:outline-none hover:enabled:border-brand-muted hover:enabled:bg-[#f1f9fa] hover:enabled:text-brand active:enabled:translate-y-[0.5px] active:enabled:bg-[#e4f2f3] disabled:cursor-not-allowed disabled:border-[#e4eeef] disabled:bg-surface-3 disabled:opacity-45 [&_svg]:size-[15px] [&_svg]:shrink-0"
            onClick={openImportDialog}
            title="Import JSON"
          >
            <Upload size={17} />
          </button>
          <button
            type="button"
            className="inline-flex h-[34px] min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-control border border-line bg-surface px-3 text-xs font-semibold tracking-[-0.2px] text-[#415762] transition-[background,border-color,color,box-shadow] duration-150 focus-visible:border-brand-ring focus-visible:shadow-[0_0_0_2px_rgb(74_157_179/0.2)] focus-visible:outline-none hover:enabled:border-brand-muted hover:enabled:bg-[#f1f9fa] hover:enabled:text-brand active:enabled:translate-y-[0.5px] active:enabled:bg-[#e4f2f3] disabled:cursor-not-allowed disabled:border-[#e4eeef] disabled:bg-surface-3 disabled:opacity-45 [&_svg]:size-[15px] [&_svg]:shrink-0"
            disabled={copyPngBusy || exportBusy}
            onClick={() => void copyPngToClipboard()}
            title={copyPngDone ? "Copied PNG to clipboard" : "Copy diagram as PNG to clipboard"}
            aria-label="Copy diagram as PNG to clipboard"
          >
            {copyPngDone ? <Check size={17} /> : <Copy size={17} />}
          </button>
          <div className="mx-2 h-6 w-px bg-[#dce7e9]" />
          <button
            type="button"
            className="inline-flex h-[34px] min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-control border border-[#c8dbde] bg-[#f1f9fa] px-3 text-xs font-bold tracking-[-0.2px] text-[#0c5d70] transition-[background,border-color,color,box-shadow] duration-150 focus-visible:border-brand-ring focus-visible:shadow-[0_0_0_2px_rgb(74_157_179/0.2)] focus-visible:outline-none hover:enabled:border-[#9fc6cd] hover:enabled:bg-[#dff1f3] hover:enabled:text-brand active:enabled:bg-[#cfe8ea] disabled:cursor-not-allowed disabled:border-[#e4eeef] disabled:bg-surface-3 disabled:opacity-45 [&_svg]:size-[15px] [&_svg]:shrink-0"
            onClick={() => window.open(`/present/${project.id}`, "_blank", "noopener,noreferrer")}
            title="Open presentation in a new tab"
          >
            <PresentationIcon size={15} />
            Present
          </button>
          <button
            type="button"
            className="inline-flex h-[34px] min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-control border border-[#c8dbde] bg-[#f1f9fa] px-3 text-xs font-bold tracking-[-0.2px] text-brand transition-[background,border-color,color,box-shadow] duration-150 focus-visible:border-brand-ring focus-visible:shadow-[0_0_0_2px_rgb(74_157_179/0.2)] focus-visible:outline-none hover:enabled:border-[#9fc6cd] hover:enabled:bg-[#dff1f3] hover:enabled:text-[#0c5d70] active:enabled:bg-[#cfe8ea] disabled:cursor-not-allowed disabled:border-[#e4eeef] disabled:bg-surface-3 disabled:text-[#9aa8ac] disabled:opacity-45 [&_svg]:size-[15px] [&_svg]:shrink-0"
            disabled={exportBusy}
            onClick={() => void exportImage("png", { dpi: 300, transparent: true })}
            title="Download a 300 DPI PNG with a transparent background"
          >
            <Download size={16} />
            Quick PNG
          </button>
          <button
            type="button"
            className="inline-flex h-[34px] min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-control border border-brand-deep bg-brand-deep px-3 text-xs font-bold tracking-[-0.2px] text-white shadow-[0_3px_8px_rgb(0_84_109/0.18)] transition-[background,border-color,color,box-shadow] duration-150 focus-visible:border-brand-ring focus-visible:shadow-[0_0_0_2px_rgb(74_157_179/0.2)] focus-visible:outline-none hover:enabled:border-[#006c88] hover:enabled:bg-[#006c88] hover:enabled:text-white active:enabled:border-[#00455d] active:enabled:bg-[#00455d] active:enabled:shadow-[0_2px_5px_rgb(0_84_109/0.18)] disabled:border-[#9cc3cc] disabled:bg-[#9cc3cc] disabled:text-[#e4f2f3] disabled:opacity-45 [&_svg]:size-[15px] [&_svg]:shrink-0"
            onClick={() => {
              setExportPreviewOpen(false);
              setExportPreviewZoom(100);
              setExportPreview("");
              setExportPreviewLoading(true);
              setExportPreviewFailed(false);
              setExportOpen(true);
            }}
          >
            <Download size={16} />
            Export &amp; Share
          </button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside
          className="left-panel relative flex w-[250px] flex-[0_0_250px] flex-col border-r border-line-3 bg-surface px-[17px] pt-[23px] pb-[15px] max-[1200px]:w-[220px] max-[1200px]:basis-[220px]"
          style={{ width: leftWidth, flexBasis: leftWidth }}
        >
          <div className="mx-[-17px] mt-0 mb-[18px] flex gap-[18px] px-[17px]">
            <button
              type="button"
              className={`inline-flex items-center gap-1 rounded-none border-b-2 px-0 pt-0 pb-2.5 text-[11px] transition-[color,border-color] duration-150 hover:border-transparent hover:border-b-[#b9dce1] hover:bg-transparent ${
                leftTab === "shapes"
                  ? "border-[#1d869b] font-bold text-brand-2 hover:border-b-[#1d869b]"
                  : "border-transparent text-[#94a4a8]"
              }`}
              onClick={() => setLeftTab("shapes")}
            >
              Shapes
            </button>
            <button
              type="button"
              className={`inline-flex items-center gap-1 rounded-none border-b-2 px-0 pt-0 pb-2.5 text-[11px] transition-[color,border-color] duration-150 hover:border-transparent hover:border-b-[#b9dce1] hover:bg-transparent ${
                leftTab === "layers"
                  ? "border-[#1d869b] font-bold text-brand-2 hover:border-b-[#1d869b]"
                  : "border-transparent text-[#94a4a8]"
              }`}
              onClick={() => setLeftTab("layers")}
            >
              Layers
            </button>
            <button
              type="button"
              className={`inline-flex items-center gap-1 rounded-none border-b-2 px-0 pt-0 pb-2.5 text-[11px] transition-[color,border-color] duration-150 hover:border-transparent hover:border-b-[#b9dce1] hover:bg-transparent ${
                leftTab === "code"
                  ? "border-[#1d869b] font-bold text-brand-2 hover:border-b-[#1d869b]"
                  : "border-transparent text-[#94a4a8]"
              }`}
              onClick={openCodeTab}
            >
              <FileJson size={13} /> Code
            </button>
          </div>
          {leftTab === "shapes" && (
            <>
              <div className="flex items-start justify-between">
                <div>
                  <span className="mb-1 block font-sans text-[10px] tracking-[1.4px] text-muted uppercase">
                    Library
                  </span>
                  <h2 className="m-0 text-[18px] tracking-[-0.6px] text-[#193c48]">Shapes</h2>
                </div>
              </div>
              <div className="min-h-0 flex-auto overflow-y-auto pr-0.5">
                <p className="mx-0 mt-[18px] mb-3 text-[11px] leading-[1.5] text-[#91a0a4]">
                  Drag onto the canvas or click to place.
                </p>
                <div className="grid gap-1.5">
                  {shapeOptions.map(([kind, label, Icon]) => (
                    <button
                      type="button"
                      key={kind}
                      className="shape-item group flex cursor-pointer items-center gap-2.5 rounded-control border border-transparent px-[9px] py-2 text-left text-xs text-[#50656d] transition-all duration-150 hover:border-[#c6dfe3] hover:bg-[#f3fafb] hover:text-[#0b596d]"
                      draggable
                      onDragEnd={(e) => {
                        const rect = canvas.current?.getBoundingClientRect();
                        addShape(kind, {
                          x: e.clientX - (rect?.left ?? 0),
                          y: e.clientY - (rect?.top ?? 0),
                        });
                      }}
                      onClick={() => addShape(kind)}
                    >
                      <span
                        className={`grid h-[27px] w-[29px] place-items-center border ${
                          kind === "rounded"
                            ? "rounded-[7px] border-[#76a99b] bg-[#e4f3ef] text-[#377568]"
                            : kind === "ellipse"
                              ? "rounded-full border-[#aa87bd] bg-[#f3eafa] text-[#725687]"
                              : kind === "diamond"
                                ? "rotate-45 border-[#c5ab4b] bg-[#fff4c8] text-[#756219] [&_svg]:-rotate-45"
                                : kind === "text"
                                  ? "border-dashed border-[#79a9b6] bg-white text-[#22687a]"
                                  : kind === "container"
                                    ? "border-dashed border-[#79a9b6] bg-[#f2f5f7] text-[#22687a]"
                                    : "border-[#79a9b6] bg-[#e8f8fb] text-[#22687a]"
                        }`}
                      >
                        <Icon size={18} />
                      </span>
                      <span>{label}</span>
                      <Plus size={13} className="ml-auto text-[#7ba0a8] opacity-0 group-hover:opacity-100" />
                    </button>
                  ))}
                </div>
                {sharedImageStale && (
                  <div
                    className="mt-4 grid gap-[7px] rounded-[5px] border border-[#ecd39e] bg-[#fff8e9] px-[11px] py-2.5 text-[10px] leading-[1.45] text-[#714b22]"
                    role="status"
                  >
                    <strong className="text-[10px]">Shared image is stale.</strong>
                    <span className="text-[#886d48]">Your public image no longer matches this canvas.</span>
                    <button
                      type="button"
                      className="justify-self-start rounded-[3px] bg-[#9a641f] px-[10px] py-[5px] text-[10px] font-bold text-white hover:bg-[#7f5018] disabled:cursor-not-allowed disabled:opacity-55"
                      onClick={() => {
                        setExportOpen(true);
                        setExportTab("link");
                      }}
                    >
                      Publish updated image
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
          {leftTab === "code" && (
            <div className="flex h-auto min-h-0 flex-1 flex-col gap-2.5">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-[1_1_100%]">
                  <span className="mb-1 block font-sans text-[10px] tracking-[1.4px] text-muted uppercase">
                    Current file
                  </span>
                  <strong className="mt-1 block overflow-hidden text-sm text-ellipsis whitespace-nowrap text-[#244754]">
                    {codeFormat === "mermaid" ? "Mermaid Markdown" : "Diagram JSON"}
                  </strong>
                </div>
                <div
                  className="inline-flex w-full flex-[1_1_100%] gap-4 rounded-none border-0 bg-transparent p-0"
                  role="tablist"
                  aria-label="Code format"
                >
                  <button
                    type="button"
                    className={`${codeFormatTabClass} ${codeFormat === "json" ? codeFormatTabActiveClass : codeFormatTabIdleClass}`}
                    onClick={() => {
                      setCodeFormat("json");
                      setCodeDraft(diagramJson());
                      setCodeError("");
                      setCodeCopied(false);
                    }}
                    role="tab"
                    aria-selected={codeFormat === "json"}
                  >
                    <FileJson size={13} /> JSON
                  </button>
                  <button
                    type="button"
                    className={`${codeFormatTabClass} ${codeFormat === "mermaid" ? codeFormatTabActiveClass : codeFormatTabIdleClass}`}
                    onClick={() => {
                      setCodeFormat("mermaid");
                      setCodeDraft(mermaidDiagram());
                      setCodeError("");
                      setCodeCopied(false);
                    }}
                    role="tab"
                    aria-selected={codeFormat === "mermaid"}
                  >
                    <Code2 size={13} /> Mermaid
                  </button>
                </div>
                <div className="flex w-full flex-[1_1_100%] flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    className={codeActionButtonClass}
                    onClick={refreshCodeSource}
                    title={`Refresh ${codeFormat === "mermaid" ? "Mermaid" : "JSON"}`}
                  >
                    <RefreshCw size={13} /> Refresh
                  </button>
                  <button
                    type="button"
                    className={codeActionButtonClass}
                    onClick={() => void copyCodeSource()}
                    title="Copy current code"
                  >
                    <Copy size={13} /> {codeCopied ? "Copied" : "Copy"}
                  </button>
                  {codeFormat === "mermaid" && (
                    <button
                      type="button"
                      className={codeActionButtonClass}
                      onClick={downloadMermaidMarkdown}
                      title="Download Markdown"
                    >
                      <Download size={13} /> .md
                    </button>
                  )}
                  <button
                    type="button"
                    className={codeActionButtonClass}
                    onClick={() => setCodeFullscreen(true)}
                    title="Open code in full screen"
                  >
                    <Maximize2 size={14} /> <span>Full screen</span>
                  </button>
                </div>
              </div>
              {!codeFullscreen && (
                <Suspense fallback={<div className="min-h-0 w-full flex-1 overflow-hidden" />}>
                  <MonacoEditor
                    className="min-h-0 w-full flex-1 overflow-hidden"
                    height="100%"
                    language={codeFormat === "mermaid" ? "markdown" : "json"}
                    theme="light"
                    value={codeFormat === "mermaid" ? mermaidDiagram() : codeDraft}
                    onMount={(editor) => {
                      codeEditorRef.current = editor;
                      setCodeEditorReady((value) => value + 1);
                    }}
                    onChange={(value) => {
                      if (codeFormat === "json") {
                        setCodeDraft(value ?? "");
                      }
                    }}
                    options={{
                      automaticLayout: true,
                      readOnly: codeFormat === "mermaid",
                      minimap: { enabled: false },
                      fontSize: 13,
                      lineNumbers: "on",
                      glyphMargin: false,
                      folding: true,
                      wordWrap: "off",
                      scrollBeyondLastLine: false,
                      padding: { top: 10, bottom: 10 },
                    }}
                  />
                </Suspense>
              )}
              {codeError && <p className={codeErrorClass}>{codeError}</p>}
              {codeFormat === "json" && (
                <button
                  type="button"
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-control border border-brand-deep bg-brand-deep px-3 py-[9px] text-xs font-bold whitespace-nowrap text-white shadow-[0_3px_8px_rgb(0_84_109/0.18)] transition-all duration-150 hover:border-[#006c88] hover:bg-[#006c88] active:translate-y-[0.5px] active:border-[#00455d] active:bg-[#00455d] active:shadow-[0_2px_5px_rgb(0_84_109/0.18)] [&_svg]:size-3.5 [&_svg]:shrink-0"
                  onClick={() => applyDiagramJson(codeDraft)}
                >
                  <FileJson size={14} /> Apply JSON
                </button>
              )}
            </div>
          )}
          <div className="left-footer hidden">
            <div className="hidden">
              <Hand size={14} /> Space + drag to pan
            </div>
            <div className="hidden">
              <MousePointer2 size={14} /> Shift + click to multi-select
            </div>
          </div>
          <div
            className="absolute inset-y-0 right-[-3px] z-30 w-1.5 cursor-col-resize touch-none hover:bg-[#7ab5c0] hover:opacity-45"
            onPointerDown={(event) => startPanelResize("left", event)}
          />
        </aside>
        <section className="relative flex min-w-0 flex-1 flex-col bg-surface-3">
          <div
            className="canvas-stage relative min-h-0 flex-1"
            ref={canvas}
            onContextMenuCapture={handleCanvasContextMenu}
          >
            {selectedLayoutNodes().length >= 2 && (
              <div
                className="absolute top-3.5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-[#d7e4e6] bg-[rgb(255_255_255/0.96)] px-2 py-1.5 whitespace-nowrap text-[#36545d] shadow-[0_8px_24px_rgb(37_73_82/0.14)] select-none [&>button]:inline-flex [&>button]:h-[26px] [&>button]:min-w-7 [&>button]:cursor-pointer [&>button]:items-center [&>button]:justify-center [&>button]:rounded-[4px] [&>button]:border [&>button]:border-transparent [&>button]:bg-transparent [&>button]:px-1.5 [&>button]:font-sans [&>button]:text-[10px] [&>button]:text-[#47636b] [&>button:hover]:border-[#b8d9de] [&>button:hover]:bg-[#e8f5f7] [&>button:hover]:text-[#075d73]"
                role="toolbar"
                aria-label="Align selected shapes"
              >
                <span className="py-0 pr-[5px] pl-0.5 font-sans text-[10px] text-[#698087]">
                  {selectedLayoutNodes().length} selected
                </span>
                <button type="button" onClick={() => alignSelected("left")} title="Align left">
                  <AlignLeft size={14} />
                </button>
                <button type="button" onClick={() => alignSelected("centerX")} title="Horizontal centers">
                  <AlignCenter size={14} />
                </button>
                <button type="button" onClick={() => alignSelected("right")} title="Align right">
                  <AlignRight size={14} />
                </button>
                <span className="mx-[3px] h-[18px] w-px bg-[#dbe7e9]" />
                <button type="button" onClick={() => alignSelected("top")} title="Align top">
                  <AlignVerticalJustifyStart size={14} />
                </button>
                <button type="button" onClick={() => alignSelected("centerY")} title="Vertical centers">
                  <AlignVerticalJustifyCenter size={14} />
                </button>
                <button type="button" onClick={() => alignSelected("bottom")} title="Align bottom">
                  <AlignVerticalJustifyEnd size={14} />
                </button>
                <span className="mx-[3px] h-[18px] w-px bg-[#dbe7e9]" />
                <button
                  type="button"
                  onClick={() => distributeSelected("horizontal")}
                  title="Distribute horizontal spacing"
                >
                  H Space
                </button>
                <button
                  type="button"
                  onClick={() => distributeSelected("vertical")}
                  title="Distribute vertical spacing"
                >
                  V Space
                </button>
                <button type="button" onClick={tidySelected} title="Tidy up selected shapes">
                  Tidy
                </button>
                <button type="button" onClick={autoLayoutSelected} title="Auto layout selected shapes">
                  Auto
                </button>
              </div>
            )}
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onlyRenderVisibleElements={false}
              onNodesChange={(changes) => {
                if (changes.some((c) => c.type === "position" && c.dragging === true)) {
                  snapshot();
                }
                onNodesChange(changes);
              }}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onReconnect={onReconnect}
              edgesReconnectable
              reconnectRadius={24}
              onNodeDragStop={handleNodeDragStop}
              onNodeDoubleClick={(_, node) => setEditingNodeId(node.id)}

              onNodeClick={(event, n) => {
                setEditingNodeId(null);
                setContextMenu(null);
                if (event.ctrlKey || event.metaKey) {
                  setEdges((items) => items.map((item) => ({ ...item, selected: false })));
                  if (n.selected) {
                    if (selectedId === n.id) {
                      const fallback = nodes.find((item) => item.id !== n.id && item.selected);
                      setSelectedId(fallback?.id ?? "");
                    }
                  } else {
                    setSelectedId(n.id);
                  }
                  return;
                }
                setSelectedId(n.id);
                setNodes((items) => items.map((item) => ({ ...item, selected: item.id === n.id })));
                setEdges((items) => items.map((item) => ({ ...item, selected: false })));
              }}
              onEdgeClick={(_, e) => {
                setEditingNodeId(null);
                setSelectedId(e.id);
                setEdges((items) => items.map((item) => ({ ...item, selected: item.id === e.id })));
                setNodes((items) => items.map((item) => ({ ...item, selected: false })));
              }}
              onSelectionChange={({ nodes: selectedNodes }) => {
                const selectedNodeIds = new Set(selectedNodes.map((node) => node.id));
                setEdges((items) => {
                  const next = items.map((edge) => ({
                    ...edge,
                    selected: selectedNodeIds.has(edge.source) && selectedNodeIds.has(edge.target),
                  }));
                  return next.every((edge, index) => edge.selected === items[index]?.selected) ? items : next;
                });
              }}
              onSelectionStart={(event) => {
                selectionStart.current = { x: event.clientX, y: event.clientY };
              }}
              onSelectionEnd={(event) => {
                const start = selectionStart.current;
                selectionStart.current = null;
                if (!start || !canvas.current) {
                  return;
                }
                const end = event;
                const selection = {
                  left: Math.min(start.x, end.clientX),
                  right: Math.max(start.x, end.clientX),
                  top: Math.min(start.y, end.clientY),
                  bottom: Math.max(start.y, end.clientY),
                };
                if (selection.right - selection.left < 4 || selection.bottom - selection.top < 4) {
                  return;
                }
                const intersects = (rect: DOMRect) =>
                  rect.right >= selection.left &&
                  rect.left <= selection.right &&
                  rect.bottom >= selection.top &&
                  rect.top <= selection.bottom;
                const selectedEdgeIds = new Set(
                  edges
                    .filter((edge) => {
                      const element = [
                        ...required(canvas.current, "Canvas is not mounted").querySelectorAll<SVGGElement>(
                          ".react-flow__edge",
                        ),
                      ].find((candidate) => candidate.getAttribute("data-id") === edge.id);
                      return element ? intersects(element.getBoundingClientRect()) : false;
                    })
                    .map((edge) => edge.id),
                );
                if (selectedEdgeIds.size) {
                  setEdges((items) => items.map((edge) => ({ ...edge, selected: selectedEdgeIds.has(edge.id) })));
                  setSelectedId(selectedEdgeIds.values().next().value ?? "");
                }
              }}
              onPaneClick={() => {
                setSelectedId("");
                setContextMenu(null);
                setNodes((items) => items.map((item) => ({ ...item, selected: false })));
                setEdges((items) => items.map((item) => ({ ...item, selected: false })));
              }}
              panOnDrag={[1]}
              panActivationKeyCode="Space"
              zoomOnScroll={false}
              selectionOnDrag
              selectionMode={SelectionMode.Partial}
              multiSelectionKeyCode={["Control", "Meta"]}
              snapToGrid={snap}
              snapGrid={[16, 16]}
              fitView
              defaultEdgeOptions={{ type: "smart" }}
            >
              <Background gap={20} size={2} color={grid ? "#b8cbd0" : "transparent"} />
              <ReferenceImageLayer
                reference={referenceImage}
                visible={referenceVisible}
                onDimensions={(width, height) => {
                  if (referenceImage && (referenceImage.width !== width || referenceImage.height !== height)) {
                    setReferenceImage({ ...referenceImage, width, height });
                  }
                }}
              />
              <MiniMap nodeColor={(n) => nodeFill(n.data)} maskColor="rgba(248,250,252,.75)" />
              <Controls showInteractive={false} />
            </ReactFlow>
            {!rightPanelOpen && (
              <button
                className="absolute top-3.5 right-3.5 z-20 grid size-7 cursor-pointer place-items-center rounded-[4px] border border-[#d7e4e6] bg-surface p-0 text-[#64777f] shadow-[0_5px_16px_rgb(37_73_82/0.14)] hover:border-brand-muted hover:bg-brand-soft hover:text-brand"
                type="button"
                title="Show inspector"
                aria-label="Show inspector"
                onClick={() => setRightPanelOpen(true)}
              >
                <PanelRight size={17} />
              </button>
            )}
            {contextMenu && (
              <div
                className="fixed z-100 grid min-w-[190px] rounded-[7px] border border-[#d7e4e6] bg-surface p-[5px] shadow-[0_10px_28px_rgb(37_73_82/0.18)] [&>button]:flex [&>button]:w-full [&>button]:cursor-pointer [&>button]:items-center [&>button]:gap-2 [&>button]:rounded-[4px] [&>button]:border-0 [&>button]:bg-transparent [&>button]:px-[9px] [&>button]:py-2 [&>button]:text-left [&>button]:font-sans [&>button]:text-[11px] [&>button]:text-[#36545d] [&>button:hover]:bg-[#e8f5f7] [&>button:hover]:text-[#075d73]"
                style={{ left: contextMenu.x, top: contextMenu.y }}
              >
                <button type="button" onClick={() => showNodeInCode(contextMenu.nodeId)}>
                  <FileJson size={14} /> Show in Code Pane
                </button>
                {contextMenu.nodeIds.length === 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      selectSingleNode(contextMenu.nodeId);
                      setContextMenu(null);
                    }}
                  >
                    <PanelRight size={14} /> Edit Properties
                  </button>
                )}
                <button type="button" onClick={() => changeLayerOrder(contextMenu.nodeIds, "front")}>
                  <ChevronUp size={14} /> Bring to Front
                </button>
                <button type="button" onClick={() => changeLayerOrder(contextMenu.nodeIds, "back")}>
                  <ChevronDown size={14} /> Bring to Back
                </button>
                <button type="button" onClick={() => changeLayerOrder(contextMenu.nodeIds, "forward")}>
                  <ChevronUp size={14} /> Move Front
                </button>
                <button type="button" onClick={() => changeLayerOrder(contextMenu.nodeIds, "backward")}>
                  <ChevronDown size={14} /> Move Back
                </button>
                <button type="button" onClick={() => exportSelectedPng(contextMenu.nodeIds)}>
                  <Download size={14} /> Export Shape(s) PNG
                </button>
              </div>
            )}
            <div className="canvas-history">
              <button type="button" onClick={undoDiagram} disabled={!state.past.length} title="Undo">
                <Undo2 size={15} />
              </button>
              <button type="button" onClick={redoDiagram} disabled={!state.future.length} title="Redo">
                <Redo2 size={15} />
              </button>
            </div>
          </div>
        </section>
        <aside
          className={`relative flex w-[250px] flex-[0_0_250px] flex-col overflow-hidden border-l border-line-3 bg-surface max-[1200px]:w-[220px] max-[1200px]:basis-[220px] ${rightPanelOpen ? "" : "hidden"} [&>*]:min-w-0`}
          style={{ width: rightPanelOpen ? rightWidth : 0, flexBasis: rightPanelOpen ? rightWidth : 0 }}
        >
          <div className="flex flex-none items-center gap-1.5 px-[17px] pt-3.5 pr-3 pb-0">
            <div
              className="flex min-w-0 flex-1 gap-[18px] [&>button]:inline-flex [&>button]:cursor-pointer [&>button]:items-center [&>button]:gap-[5px] [&>button]:rounded-none [&>button]:border-b-2 [&>button]:border-transparent [&>button]:px-0 [&>button]:pb-[9px] [&>button]:text-[11px] [&>button]:font-semibold [&>button]:text-[#94a4a8] [&>button_svg]:size-[13px] [&>button_svg]:shrink-0 [&>button.active]:border-[#1d869b] [&>button.active]:font-bold [&>button.active]:text-brand-2 [&>button:hover]:text-brand-2"
              role="tablist"
              aria-label="Right panel"
            >
              <button
                type="button"
                className={rightTab === "inspector" ? "active" : ""}
                role="tab"
                aria-selected={rightTab === "inspector"}
                onClick={() => setRightTab("inspector")}
              >
                Inspector
              </button>
              <button
                type="button"
                className={rightTab === "assistant" ? "active" : ""}
                role="tab"
                aria-selected={rightTab === "assistant"}
                onClick={() => {
                  setRightTab("assistant");
                  setRightPanelOpen(true);
                  setRightWidth((width) => Math.max(width, 360));
                  void assistant.initializeAssistant().catch(() => {});
                }}
              >
                <MessageCircle size={13} /> Assistant
              </button>
            </div>
            {rightTab === "assistant" && (
              <button
                type="button"
                className="mb-0.5 grid size-[30px] flex-none place-items-center rounded-[5px] border border-transparent text-[#607780] hover:bg-[#f1f6f7]"
                title="Assistant settings"
                aria-label="Open assistant settings in your profile"
                onClick={() => navigate("/profile#assistant-settings")}
              >
                <Settings2 size={16} />
              </button>
            )}
            <button
              className="mb-0.5 grid size-7 flex-none place-items-center rounded-[4px] border border-transparent p-0 text-[#64777f] hover:border-brand-muted hover:bg-brand-soft hover:text-brand"
              type="button"
              title="Hide inspector"
              aria-label="Hide inspector"
              onClick={() => setRightPanelOpen(false)}
            >
              <PanelRight size={17} />
            </button>
          </div>
          {rightTab === "assistant" ? (
            <section className="flex min-h-0 flex-1 flex-col overflow-hidden bg-surface" aria-label="Diagram assistant">
              <AssistantPanel
                messages={assistant.chatMessages}
                busy={assistant.chatBusy}
                input={assistant.chatInput}
                attachments={assistant.chatAttachments}
                error={assistant.chatError}
                onInputChange={assistant.setChatInput}
                onAttachmentsChange={assistant.setChatAttachments}
                onSend={(text, attachments) => void assistant.sendChatMessage(text, attachments)}
                onStop={() =>
                  assistant.stopAssistantRequest("Stopped. Your prompt remains in the durable conversation.")
                }
              />
              <p className="m-0 flex-none bg-surface px-3 pb-[9px] text-center text-[9px] leading-[1.35] text-[#87979b]">
                Enter to send · Shift+Enter for a new line · Images up to 8 MB, text files up to 1 MB
              </p>
            </section>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col px-[17px] pt-[18px] pb-[15px]">
              <div className="flex items-start justify-between">
                <div>
                  <span className="mb-1 block font-sans text-[10px] tracking-[1.4px] text-muted uppercase">
                    Selection
                  </span>
                  <h2>
                    {selectedEdge
                      ? "Connector"
                      : selected
                        ? `${selected.data.kind.charAt(0).toUpperCase()}${selected.data.kind.slice(1)}`
                        : "Properties"}
                  </h2>
                </div>
              </div>
              {selected || selectedEdge ? (
                <>
                  <div className="mt-[23px] mb-4 flex gap-[15px]">
                    {availableTabs.map((t) => (
                      <button
                        type="button"
                        className={`rounded-none border-b-2 border-transparent px-0 pb-[9px] text-[11px] text-[#9aa8ac] capitalize hover:border-b-[#b9dce1] hover:bg-transparent ${activeTab === t ? "border-[#1d869b] font-bold text-[#1d697a]" : ""}`}
                        key={t}
                        onClick={() => setTab(t)}
                      >
                        {selected?.data.kind === "line" && t === "connector" ? "Text" : t}
                      </button>
                    ))}
                  </div>
                  <div
                    className="min-h-0 flex-1 scrollbar-none overflow-x-hidden overflow-y-auto pb-2.5 [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                    ref={inspectorScrollRef}
                    onScroll={(event) => saveInspectorScroll(activeTab, event.currentTarget.scrollTop)}
                  >
                    {selected && !selectedEdge && activeTab === "text" && (
                      <TextPanel data={selected.data} update={updateSelected} />
                    )}
                    {selected && !selectedEdge && activeTab === "appearance" && (
                      <AppearancePanel data={selected.data} update={updateSelected} arrange={arrangeSelectedFrame} />
                    )}
                    {selected && !selectedEdge && activeTab === "themes" && (
                      <ThemePanel
                        apply={(t) =>
                          updateSelected({
                            fill: t.fill,
                            border: t.border,
                            textColor: t.text,
                          })
                        }
                      />
                    )}
                    {selected?.data.kind === "line" && !selectedEdge && activeTab === "connector" && (
                      <ConnectorPanel
                        data={{
                          route: selected.data.lineRoute ?? "straight",
                          arrow: selected.data.lineArrow ?? "single",
                          stroke: selected.data.lineStroke ?? "#27576B",
                          width: selected.data.lineWidth ?? 1.5,
                          dashed: selected.data.lineDashed ?? false,
                          dash: selected.data.lineDash ?? 6,
                          gap: selected.data.lineGap ?? 5,
                          label: selected.data.label,
                          ...lineLabelDirectionProps,
                          ...lineLabelHtmlProps,
                          labelColor: selected.data.textColor,
                          labelFill: selected.data.fill,
                          labelBorder: selected.data.border,
                          labelBorderWidth: selected.data.borderWidth,
                          labelRadius: selected.data.radius,
                          labelPadding: selected.data.padding,
                          labelFontFamily: selected.data.fontFamily,
                          labelFontSize: selected.data.fontSize,
                          labelFontWeight: selected.data.fontWeight,
                          labelAlign: selected.data.align,
                        }}
                        update={(patch) => {
                          const nextPatch: Partial<NodeData> = {};
                          if (patch.route) {
                            nextPatch.lineRoute = patch.route;
                          }
                          if (patch.arrow) {
                            nextPatch.lineArrow = patch.arrow;
                          }
                          if (patch.stroke) {
                            nextPatch.lineStroke = patch.stroke;
                          }
                          if (patch.width !== undefined) {
                            nextPatch.lineWidth = patch.width;
                          }
                          if (patch.dashed !== undefined) {
                            nextPatch.lineDashed = patch.dashed;
                          }
                          if (patch.dash !== undefined) {
                            nextPatch.lineDash = patch.dash;
                          }
                          if (patch.gap !== undefined) {
                            nextPatch.lineGap = patch.gap;
                          }
                          if (patch.label !== undefined) {
                            nextPatch.label = patch.label;
                          }
                          if (patch.labelDirection) {
                            nextPatch.lineLabelDirection = patch.labelDirection;
                          }
                          if (patch.labelHtml !== undefined) {
                            nextPatch.lineLabelHtml = patch.labelHtml;
                          }
                          if (patch.labelColor) {
                            nextPatch.textColor = patch.labelColor;
                          }
                          if (patch.labelFill) {
                            nextPatch.fill = patch.labelFill;
                          }
                          if (patch.labelBorder) {
                            nextPatch.border = patch.labelBorder;
                          }
                          if (patch.labelBorderWidth !== undefined) {
                            nextPatch.borderWidth = patch.labelBorderWidth;
                          }
                          if (patch.labelRadius !== undefined) {
                            nextPatch.radius = patch.labelRadius;
                          }
                          if (patch.labelPadding !== undefined) {
                            nextPatch.padding = patch.labelPadding;
                          }
                          if (patch.labelFontFamily) {
                            nextPatch.fontFamily = patch.labelFontFamily;
                          }
                          if (patch.labelFontSize !== undefined) {
                            nextPatch.fontSize = patch.labelFontSize;
                          }
                          if (patch.labelFontWeight !== undefined) {
                            nextPatch.fontWeight = patch.labelFontWeight;
                          }
                          if (patch.labelAlign) {
                            nextPatch.align = patch.labelAlign;
                          }
                          updateSelected(nextPatch);
                        }}
                        includeLabelColors={false}
                        includeRouting={false}
                      />
                    )}
                    {selectedEdge && activeTab === "connector" && (
                      <ConnectorPanel data={required(selectedEdge.data, "Missing edge data")} update={updateEdge} />
                    )}
                  </div>
                  <button
                    type="button"
                    className="mt-auto flex items-center justify-center gap-[7px] border-t border-[#e9eeee] p-[9px] text-[11px] text-[#b05f5f] hover:bg-[#fff4f4]"
                    onClick={() => {
                      snapshot();
                      setNodes((ns) => ns.filter((n) => n.id !== selectedId));
                      setEdges((es) =>
                        es.filter((e) => e.id !== selectedId && e.source !== selectedId && e.target !== selectedId),
                      );
                      setSelectedId("");
                    }}
                  >
                    <Trash2 size={14} /> Delete selected
                  </button>
                </>
              ) : (
                <div className="mt-[95px] grid place-items-center gap-2.5 p-5 text-center text-[#96a6aa] [&_span]:text-[10px] [&_span]:leading-normal [&_strong]:text-xs [&_strong]:text-[#6c858b] [&_svg]:text-[#bfd0d3]">
                  <Square size={24} />
                  <strong>Select an object</strong>
                  <span>Properties and styling controls will appear here.</span>
                </div>
              )}
            </div>
          )}
          <div
            className="absolute inset-y-0 left-[-3px] z-30 w-1.5 cursor-col-resize touch-none hover:bg-[#7ab5c0] hover:opacity-45"
            onPointerDown={(event) => startPanelResize("right", event)}
          />
        </aside>
      </div>
      {exportOpen && (
        <>
          <div className="fixed inset-0 z-100 grid place-items-center bg-[rgb(20_48_57/0.28)]">
            <section
              className="max-h-[calc(100vh-28px)] w-[min(420px,calc(100vw-28px))] overflow-y-auto border border-[#cbdcde] bg-surface p-5 shadow-[0_18px_50px_rgb(19_57_67/0.2)] max-[520px]:p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="export-title"
            >
              <div className="flex items-start justify-between border-b border-[#e5ecec] pb-4 [&_h2]:m-0">
                <div>
                  <span className="mb-1 block font-sans text-[10px] tracking-[1.4px] text-muted uppercase">
                    Canvas export
                  </span>
                  <h2 id="export-title">Export &amp; Share</h2>
                </div>
                <button type="button" className={quietIconButtonClass} onClick={closeExportPanel}>
                  <X size={17} />
                </button>
              </div>
              <div
                className="flex gap-[18px] border-b border-[#e5ecec] [&>button]:cursor-pointer [&>button]:rounded-none [&>button]:border-b-2 [&>button]:border-transparent [&>button]:px-0.5 [&>button]:pt-[11px] [&>button]:pb-[9px] [&>button]:text-[11px] [&>button]:text-[#8b9ca0] [&>button.active]:border-b-[#1d869b] [&>button.active]:font-bold [&>button.active]:text-brand-2 [&>button:hover]:border-b-[#b9dce1] [&>button:hover]:bg-transparent"
                role="tablist"
              >
                <button
                  type="button"
                  className={exportTab === "export" ? "active" : ""}
                  onClick={() => setExportTab("export")}
                >
                  Export
                </button>
                <button
                  type="button"
                  className={exportTab === "link" ? "active" : ""}
                  onClick={() => setExportTab("link")}
                >
                  Link
                </button>
                <button
                  type="button"
                  className={exportTab === "share" ? "active" : ""}
                  onClick={() => setExportTab("share")}
                >
                  Share
                </button>
              </div>
              {exportTab === "export" ? (
                <>
                  {exportFormat !== "json" && (
                    <div className="relative mt-3.5 mb-1 grid h-[150px] place-items-center overflow-hidden border border-[#d5e2e4] bg-[#f4f8f9] [&_img]:size-full [&_img]:object-contain">
                      {exportPreviewLoading || (!exportPreview && !exportPreviewFailed) ? (
                        <div
                          className="flex items-center gap-2 text-[10px] tracking-[0.02em] text-[#71878e]"
                          role="status"
                          aria-live="polite"
                        >
                          <span
                            className="size-4 animate-export-spin rounded-full border-2 border-[#cfe5e8] border-t-brand"
                            aria-hidden="true"
                          />
                          <span>Rendering preview…</span>
                        </div>
                      ) : exportPreviewFailed ? (
                        <div className="flex items-center gap-2 text-[10px] tracking-[0.02em] text-[#9a641f]">
                          Preview unavailable
                        </div>
                      ) : (
                        <>
                          <img src={exportPreview} alt="Diagram export preview" />
                          <button
                            className="absolute right-[7px] bottom-[7px] inline-flex cursor-pointer items-center gap-[5px] rounded-[4px] border border-[#c8dbde] bg-[rgb(255_255_255/0.94)] px-2 py-[5px] text-[10px] font-bold text-brand-2 shadow-[0_2px_7px_rgb(24_58_67/0.12)] hover:border-[#9fc6cd] hover:bg-surface hover:text-[#0c5d70]"
                            type="button"
                            title="View the full export image"
                            onClick={() => {
                              setExportPreviewZoom(100);
                              setExportPreviewOpen(true);
                            }}
                          >
                            <Maximize2 size={13} /> Full preview
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  <div className="grid gap-[15px] pt-[18px] pb-2.5">
                    <Field label="Format">
                      <select
                        value={exportFormat}
                        onChange={(e) => {
                          if (isOption(e.target.value, "json", "png", "svg", "jpg")) {
                            setExportFormat(e.target.value);
                          }
                        }}
                      >
                        <option value="json">JSON</option>
                        <option value="png">PNG</option>
                        <option value="svg">SVG</option>
                        <option value="jpg">JPG</option>
                      </select>
                    </Field>
                    {(exportFormat === "png" || exportFormat === "jpg") && (
                      <Field label="DPI">
                        <select value={exportDpi} onChange={(e) => setExportDpi(+e.target.value)}>
                          <option value="96">96 DPI</option>
                          <option value="144">144 DPI</option>
                          <option value="192">192 DPI</option>
                          <option value="300">300 DPI</option>
                        </select>
                      </Field>
                    )}
                    {exportFormat === "jpg" && (
                      <Field label="Quality">
                        <input
                          type="range"
                          min="40"
                          max="100"
                          value={exportQuality}
                          onChange={(e) => setExportQuality(+e.target.value)}
                        />
                        <b>{exportQuality}%</b>
                      </Field>
                    )}
                    {exportFormat !== "json" && (
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        {exportFormat !== "jpg" && (
                          <label className="flex items-center gap-2 text-[11px] text-[#5f747b] [&_input]:accent-brand-deep">
                            <input
                              type="checkbox"
                              checked={exportTransparent}
                              onChange={(e) => setExportTransparent(e.target.checked)}
                            />{" "}
                            Transparent background
                          </label>
                        )}
                        <label
                          className="inline-flex items-center gap-[5px] text-[11px] text-[#5f747b] [&_input]:w-[58px] [&_input]:rounded-[4px] [&_input]:border [&_input]:border-[#d5e1e3] [&_input]:bg-surface [&_input]:px-1.5 [&_input]:py-[5px] [&_input]:text-right [&_input]:font-sans [&_input]:text-[11px] [&_input]:text-[#244650] [&_input:focus]:border-[#7ab5c0] [&_input:focus]:shadow-[0_0_0_2px_rgb(122_181_192/0.22)] [&_input:focus]:outline-none"
                          title="Space around the diagram in the exported image"
                        >
                          <span>Margin</span>
                          <input
                            type="number"
                            min={0}
                            max={400}
                            step={4}
                            value={exportMargin}
                            aria-label="Export margin in pixels"
                            onChange={(e) => setExportMargin(clampExportMargin(Number(e.target.value)))}
                          />
                          <span>px</span>
                        </label>
                      </div>
                    )}
                  </div>
                  <div className="flex justify-end gap-2 border-t border-[#e5ecec] pt-[15px]">
                    <button type="button" className={secondaryButtonClass} onClick={closeExportPanel}>
                      Cancel
                    </button>
                    <button
                      type="button"
                      className={primaryButtonClass}
                      disabled={exportBusy}
                      onClick={() => void exportImage()}
                    >
                      <Download size={15} /> Download {exportFormat.toUpperCase()}
                    </button>
                  </div>
                </>
              ) : exportTab === "link" ? (
                <div className="pt-[18px]">
                  <Field label="Image format">
                    <select
                      value={shareFormat}
                      disabled={shareLoading || Boolean(shareUrl) || shareBusy || shareDeleteBusy}
                      title={shareUrl ? "Delete the current public URL before changing format" : undefined}
                      onChange={(event) => {
                        if (isOption(event.target.value, "png", "svg")) {
                          setShareFormat(event.target.value);
                        }
                        setShareUrl("");
                        setShareError("");
                      }}
                    >
                      <option value="png">PNG</option>
                      <option value="svg">SVG</option>
                    </select>
                  </Field>
                  <p className={`${helperTextClass} mt-[5px]`}>
                    Create a public, read-only image URL for this project.
                  </p>
                  {sharedImageStale && (
                    <div
                      className="mt-3.5 mb-0 grid gap-[7px] rounded-[5px] border border-[#ecd39e] bg-[#fff8e9] px-[11px] py-2.5 text-[10px] leading-[1.45] text-[#714b22] [&_button]:cursor-pointer [&_button]:justify-self-start [&_button]:rounded-[3px] [&_button]:bg-[#9a641f] [&_button]:px-2.5 [&_button]:py-[5px] [&_button]:text-[10px] [&_button]:font-bold [&_button]:text-white [&_button:disabled]:cursor-not-allowed [&_button:disabled]:opacity-55 [&_button:hover]:bg-[#7f5018] [&_span]:text-[#886d48] [&_strong]:text-[10px]"
                      role="status"
                    >
                      <strong>Shared image is stale.</strong>
                      <span>Your public image no longer matches this canvas.</span>
                      <button
                        type="button"
                        disabled={shareBusy || shareDeleteBusy || exportBusy}
                        onClick={() => void publishShare()}
                      >
                        {shareBusy ? "Publishing…" : "Update public URL"}
                      </button>
                    </div>
                  )}
                  {shareUrl && (
                    <div className="my-3.5 grid gap-2.5 border border-[#d5e2e4] bg-[#f3f8f8] p-[11px] [&_code]:font-sans [&_code]:text-[11px] [&_code]:leading-normal [&_code]:wrap-break-word [&_code]:text-[#285765]">
                      <code>
                        {window.location.origin}
                        {shareUrl}
                      </code>
                      <div className="flex flex-wrap gap-[7px] max-[520px]:grid max-[520px]:grid-cols-1 [&>button]:inline-flex [&>button]:cursor-pointer [&>button]:items-center [&>button]:justify-center [&>button]:gap-1.5 [&>button]:rounded-control [&>button]:border [&>button]:border-[#b9dce1] [&>button]:px-[9px] [&>button]:py-[7px] [&>button]:text-[11px] [&>button]:text-brand-2 max-[520px]:[&>button]:w-full [&>button:disabled]:cursor-not-allowed [&>button:disabled]:opacity-55 [&>button:hover]:bg-[#eef7f8] [&>button:hover]:text-[#0c5d70]">
                        <button
                          type="button"
                          onClick={() => void navigator.clipboard?.writeText(`${window.location.origin}${shareUrl}`)}
                        >
                          <Copy size={14} /> Copy public URL
                        </button>
                        <button
                          type="button"
                          className="border-[#ead4d6]! text-[#a0444d]! hover:border-[#e2bfc2]! hover:bg-[#fff5f5]! hover:text-[#8d3942]!"
                          disabled={shareBusy || shareDeleteBusy}
                          onClick={() => void stopSharing()}
                        >
                          {shareDeleteBusy ? "Stopping…" : "Delete public URL"}
                        </button>
                      </div>
                    </div>
                  )}
                  {shareError && <p className={codeErrorClass}>{shareError}</p>}
                  <div className="flex justify-end gap-2 border-t border-[#e5ecec] pt-[15px]">
                    <button type="button" className={secondaryButtonClass} onClick={closeExportPanel}>
                      Cancel
                    </button>
                    {shareLoading ? (
                      <span className="ml-auto self-center font-sans text-[10px] text-[#28705f]" role="status">
                        Checking public URL…
                      </span>
                    ) : shareUrl ? (
                      sharedImageStale ? (
                        <button
                          type="button"
                          className={primaryButtonClass}
                          disabled={shareBusy || shareDeleteBusy || exportBusy}
                          onClick={() => void publishShare()}
                        >
                          {shareBusy ? "Publishing…" : "Update public URL"}
                        </button>
                      ) : (
                        <span className="ml-auto self-center font-sans text-[10px] text-[#28705f]" role="status">
                          Public URL active
                        </span>
                      )
                    ) : (
                      <button
                        type="button"
                        className={primaryButtonClass}
                        disabled={shareBusy || shareDeleteBusy || exportBusy}
                        onClick={() => void publishShare()}
                      >
                        {shareBusy ? "Publishing…" : "Create public URL"}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="pt-[18px]">
                  <p className={`${helperTextClass} mb-[13px]`}>
                    Embed this diagram in presentation mode anywhere with an iframe. The link always shows the latest
                    saved version and needs no account.
                  </p>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={liveShareEnabled}
                    aria-busy={liveShareBusy}
                    disabled={liveShareLoading || liveShareBusy}
                    className={`mb-2 flex w-full cursor-pointer items-start gap-[11px] rounded-control border border-[#d9e5e7] bg-[#f8fbfb] px-[11px] py-2.5 text-left text-[#36545d] hover:border-brand-muted hover:bg-[#f3fafb] disabled:cursor-progress disabled:opacity-65 hover:disabled:border-[#d9e5e7] hover:disabled:bg-[#f8fbfb] [&.is-on>span:first-child]:bg-brand [&.is-on>span:first-child>span]:translate-x-[15px] ${liveShareEnabled ? "is-on" : ""}`}
                    onClick={() => void updateLiveShare(!liveShareEnabled, liveShareTools)}
                  >
                    <span
                      className="relative mt-px h-[19px] w-[34px] flex-none rounded-full bg-[#cbdadd] transition-[background] duration-150"
                      aria-hidden="true"
                    >
                      <span className="absolute top-0.5 left-0.5 size-[15px] rounded-full bg-surface shadow-[0_1px_3px_rgb(24_58_67/0.25)] transition-transform duration-150" />
                    </span>
                    <span className="grid min-w-0 gap-0.5 [&_small]:text-[10px] [&_small]:leading-[1.4] [&_small]:text-[#71878e] [&_strong]:text-[11px] [&_strong]:font-bold">
                      <strong>Public sharing</strong>
                      <small>Anyone with the link can open this diagram.</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={liveShareTools}
                    aria-busy={liveShareBusy}
                    disabled={liveShareLoading || liveShareBusy}
                    className={`mb-2 flex w-full cursor-pointer items-start gap-[11px] rounded-control border border-[#d9e5e7] bg-[#f8fbfb] px-[11px] py-2.5 text-left text-[#36545d] hover:border-brand-muted hover:bg-[#f3fafb] disabled:cursor-progress disabled:opacity-65 hover:disabled:border-[#d9e5e7] hover:disabled:bg-[#f8fbfb] [&.is-on>span:first-child]:bg-brand [&.is-on>span:first-child>span]:translate-x-[15px] ${liveShareTools ? "is-on" : ""}`}
                    onClick={() => void updateLiveShare(liveShareEnabled, !liveShareTools)}
                  >
                    <span
                      className="relative mt-px h-[19px] w-[34px] flex-none rounded-full bg-[#cbdadd] transition-[background] duration-150"
                      aria-hidden="true"
                    >
                      <span className="absolute top-0.5 left-0.5 size-[15px] rounded-full bg-surface shadow-[0_1px_3px_rgb(24_58_67/0.25)] transition-transform duration-150" />
                    </span>
                    <span className="grid min-w-0 gap-0.5 [&_small]:text-[10px] [&_small]:leading-[1.4] [&_small]:text-[#71878e] [&_strong]:text-[11px] [&_strong]:font-bold">
                      <strong>Presentation tools</strong>
                      <small>Show the toolbar, laser pointer, and annotation tools.</small>
                    </span>
                  </button>
                  {liveShareError && <p className={codeErrorClass}>{liveShareError}</p>}
                  {liveShareEnabled && liveShareUrl ? (
                    <>
                      <div className="mt-3.5 grid gap-[9px] rounded-[5px] border border-[#d5e2e4] bg-[#f3f8f8] p-[11px] [&_code]:block [&_code]:max-h-[72px] [&_code]:overflow-auto [&_code]:font-sans [&_code]:text-[10px] [&_code]:leading-normal [&_code]:wrap-break-word [&_code]:text-[#285765]">
                        <span className="text-[9px] font-bold tracking-[0.08em] text-[#71878e] uppercase">
                          Public link
                        </span>
                        <code>{liveShareUrl}</code>
                        <div className="flex flex-wrap gap-[7px] [&>button]:inline-flex [&>button]:cursor-pointer [&>button]:items-center [&>button]:justify-center [&>button]:gap-1.5 [&>button]:rounded-[3px] [&>button]:border [&>button]:border-[#b9dce1] [&>button]:bg-surface [&>button]:px-[9px] [&>button]:py-1.5 [&>button]:text-[10px] [&>button]:font-semibold [&>button]:text-brand-2 [&>button:hover]:bg-[#eef7f8] [&>button:hover]:text-[#0c5d70]">
                          <button type="button" onClick={() => void copyLiveShare(liveShareUrl, "link")}>
                            <Copy size={13} /> {liveShareCopied === "link" ? "Copied" : "Copy link"}
                          </button>
                          <button
                            type="button"
                            onClick={() => window.open(liveShareUrl, "_blank", "noopener,noreferrer")}
                          >
                            <PresentationIcon size={13} /> Open preview
                          </button>
                        </div>
                      </div>
                      <div className="mt-3 rounded-[5px] border border-[#d5e2e4] bg-[#f3f8f8] [&_code]:block [&_code]:font-sans [&_code]:text-[10px] [&_code]:leading-[1.55] [&_code]:wrap-break-word [&_code]:whitespace-pre-wrap [&_code]:text-[#285765] [&_pre]:m-0 [&_pre]:max-h-[132px] [&_pre]:overflow-auto [&_pre]:p-2.5">
                        <div className="flex items-center justify-between gap-2 border-b border-[#dde8ea] px-2.5 py-[7px] text-[9px] font-bold tracking-[0.08em] text-[#526d76] uppercase [&_button]:inline-flex [&_button]:cursor-pointer [&_button]:items-center [&_button]:gap-1.5 [&_button]:rounded-[3px] [&_button]:border [&_button]:border-[#b9dce1] [&_button]:bg-surface [&_button]:px-[9px] [&_button]:py-1.5 [&_button]:text-[10px] [&_button]:font-semibold [&_button]:text-brand-2 [&_button:hover]:bg-[#eef7f8] [&_button:hover]:text-[#0c5d70]">
                          <span>Iframe embed</span>
                          <button type="button" onClick={() => void copyLiveShare(liveShareIframe, "iframe")}>
                            <Copy size={12} /> {liveShareCopied === "iframe" ? "Copied" : "Copy code"}
                          </button>
                        </div>
                        <pre>
                          <code>{liveShareIframe}</code>
                        </pre>
                      </div>
                      <p className={helperTextClass}>
                        Paste the snippet into any page.{" "}
                        {liveShareTools ? "Presentation tools are on." : "Presentation tools are hidden."}
                      </p>
                    </>
                  ) : (
                    <div className="mt-3.5 flex items-center gap-[9px] rounded-control border border-dashed border-[#cfdee0] bg-[#f6f9fa] p-3.5 text-[10px] leading-[1.45] text-[#71878e] [&_svg]:shrink-0 [&_svg]:text-[#8fb2b8]">
                      <Link2 size={16} />
                      <span>
                        {liveShareLoading
                          ? "Loading sharing settings…"
                          : "Turn on public sharing to generate a presentation link and iframe embed."}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-end gap-2 border-t border-[#e5ecec] pt-[15px]">
                    <button type="button" className={secondaryButtonClass} onClick={closeExportPanel}>
                      Close
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
          {exportPreviewOpen && exportPreview && (
            <div className="fixed inset-0 z-240 grid place-items-center bg-[rgb(15_38_46/0.58)] p-6 max-[520px]:p-2.5">
              <section
                className="flex h-[min(840px,calc(100vh-48px))] w-[min(1120px,100%)] flex-col border border-[#cbdcde] bg-surface shadow-[0_26px_80px_rgb(12_40_48/0.32)] max-[520px]:h-[calc(100vh-20px)]"
                role="dialog"
                aria-modal="true"
                aria-labelledby="export-preview-title"
              >
                <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#e5ecec] px-3.5 py-3 [&_h3]:mt-0.5 [&_h3]:mb-0 [&_h3]:text-base [&_h3]:text-[#143c49]">
                  <div>
                    <span className="mb-1 block font-sans text-[10px] tracking-[1.4px] text-muted uppercase">
                      Full preview
                    </span>
                    <h3 id="export-preview-title">Export image</h3>
                  </div>
                  <div
                    className="inline-flex items-center gap-[5px] [&>button]:inline-flex [&>button]:h-7 [&>button]:min-w-[30px] [&>button]:cursor-pointer [&>button]:items-center [&>button]:justify-center [&>button]:rounded-[4px] [&>button]:border [&>button]:border-[#d5e2e4] [&>button]:bg-[#f7fbfb] [&>button]:px-[9px] [&>button]:text-[11px] [&>button]:font-semibold [&>button]:text-[#36545d] [&>button:hover]:border-[#b9dce1] [&>button:hover]:bg-[#eef7f8] [&>button:hover]:text-[#0c5d70] [&>span]:min-w-12 [&>span]:text-center [&>span]:font-sans [&>span]:text-[11px] [&>span]:text-muted-2"
                    role="toolbar"
                    aria-label="Preview zoom"
                  >
                    <button
                      type="button"
                      onClick={() => setExportPreviewZoom((value) => Math.max(25, value - 25))}
                      title="Zoom out"
                      aria-label="Zoom out"
                    >
                      <Minus size={14} />
                    </button>
                    <span>{exportPreviewZoom}%</span>
                    <button
                      type="button"
                      onClick={() => setExportPreviewZoom((value) => Math.min(400, value + 25))}
                      title="Zoom in"
                      aria-label="Zoom in"
                    >
                      <Plus size={14} />
                    </button>
                    <button type="button" onClick={() => setExportPreviewZoom(100)} title="Fit to width">
                      Fit
                    </button>
                    <button
                      className="border-transparent! bg-transparent! text-[#9aa8ac]! hover:bg-brand-soft! hover:text-brand!"
                      type="button"
                      onClick={() => setExportPreviewOpen(false)}
                      title="Close preview"
                      aria-label="Close preview"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </header>
                <div className="min-h-0 flex-1 overflow-auto bg-[#f4f8f9] bg-[linear-gradient(45deg,#e7eef0_25%,transparent_25%),linear-gradient(-45deg,#e7eef0_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#e7eef0_75%),linear-gradient(-45deg,transparent_75%,#e7eef0_75%)] bg-size-[18px_18px] bg-position-[0_0,0_9px,9px_-9px,-9px_0] p-[18px] max-[520px]:p-3 [&_img]:mx-auto [&_img]:block [&_img]:h-auto [&_img]:max-w-none [&_img]:shadow-[0_4px_18px_rgb(23_60_70/0.1)]">
                  <img
                    src={exportPreview}
                    alt="Full diagram export preview"
                    style={{ width: `${exportPreviewZoom}%` }}
                  />
                </div>
              </section>
            </div>
          )}
        </>
      )}
      {importOpen && (
        <div className="fixed inset-0 z-220 grid place-items-center bg-[rgb(18_39_46/0.42)] p-6">
          <section
            className="flex h-[min(720px,calc(100vh-48px))] w-[min(820px,100%)] flex-col border border-[#cbdcde] bg-surface p-[22px] shadow-[0_22px_70px_rgb(19_57_67/0.25)]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-title"
          >
            <div className="flex items-start justify-between border-b border-[#e5ecec] pb-3.5 [&_h2]:mt-1 [&_h2]:mb-0 [&_h2]:text-[21px] [&_h2]:tracking-[-0.5px] [&_h2]:text-[#1d3f4c]">
              <div>
                <span className="mb-1 block font-sans text-[10px] tracking-[1.4px] text-muted uppercase">
                  Diagram source
                </span>
                <h2 id="import-title">Import JSON</h2>
              </div>
              <button type="button" className={quietIconButtonClass} onClick={() => setImportOpen(false)}>
                <X size={17} />
              </button>
            </div>
            <p className={`${helperTextClass} my-3.5`}>
              Paste an Archboard diagram object or choose a `.json` file. It must contain `nodes` and `edges` arrays.
            </p>
            <label
              className={`mb-2.5 grid cursor-pointer justify-items-center gap-[5px] rounded-control border border-dashed bg-[#f7fbfb] p-[18px] text-center transition-[border-color,background,color] duration-150 [&_span]:font-sans [&_span]:text-[10px] [&_strong]:text-xs [&_strong]:text-[#36545d] [&_svg]:text-[#1c8da5] ${importDragActive ? "border-[#1c8da5] bg-[#e8f5f7] text-[#075d73]" : "border-[#a9cbd0] text-[#6c858b]"}`}
              onDragOver={(event) => {
                event.preventDefault();
                setImportDragActive(true);
              }}
              onDragLeave={() => setImportDragActive(false)}
              onDrop={(event) => {
                event.preventDefault();
                setImportDragActive(false);
                const file = event.dataTransfer.files[0];
                if (file) {
                  readImportFile(file);
                }
              }}
            >
              <Upload size={22} />
              <strong>{importFileName || "Drop a JSON file here"}</strong>
              <span>{importFileName ? "File loaded into the code preview" : "or click to browse for a JSON file"}</span>
              <input
                className="hidden"
                type="file"
                accept=".json,application/json"
                onChange={(event) => event.target.files?.[0] && readImportFile(event.target.files[0])}
              />
            </label>
            <textarea
              className="min-h-0 w-full flex-1 resize-none rounded-[4px] border border-[#c6dadd] bg-[#f7fbfb] p-3 font-sans text-[11px] leading-[1.55] tab-2 text-[#294957] outline-none focus:border-[#6aaab4] focus:shadow-[0_0_0_2px_rgb(74_151_165/0.12)]"
              value={importDraft}
              onChange={(event) => setImportDraft(event.target.value)}
              spellCheck={false}
              aria-label="Import diagram JSON"
            />
            {importError && <p className={codeErrorClass}>{importError}</p>}
            <div className="flex items-center justify-end gap-2 pt-3.5">
              <button type="button" className={secondaryButtonClass} onClick={() => setImportOpen(false)}>
                Cancel
              </button>
              <button type="button" className={primaryButtonClass} onClick={() => applyDiagramJson(importDraft, true)}>
                <Upload size={15} /> Upload JSON
              </button>
            </div>
          </section>
        </div>
      )}
      {codeFullscreen && (
        <div className="fixed inset-0 z-300 grid place-items-center bg-[rgb(18_39_46/0.48)] p-6">
          <section
            className="flex h-[min(860px,94vh)] min-h-0 w-[min(1180px,100%)] flex-col overflow-hidden rounded-lg border border-[#d7e3e5] bg-surface shadow-[0_24px_80px_rgb(15_48_58/0.28)]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fullscreen-code-title"
          >
            <header className="grid grid-cols-[minmax(150px,1fr)_minmax(260px,420px)_auto] items-center gap-4 border-b border-[#dce7e8] px-[22px] pt-[18px] pb-3.5 max-[760px]:flex max-[760px]:flex-wrap max-[760px]:items-start max-[760px]:gap-3 max-[760px]:p-3.5 [&_h2]:mt-1 [&_h2]:mb-0 [&_h2]:text-xl [&>div:first-child]:max-[760px]:flex-[1_1_100%]">
              <div>
                <span className="mb-1 block font-sans text-[10px] tracking-[1.4px] text-muted uppercase">
                  Editable source
                </span>
                <h2 id="fullscreen-code-title">{codeFormat === "mermaid" ? "Mermaid Markdown" : "Diagram JSON"}</h2>
              </div>
              <div
                className="inline-flex w-full flex-[1_1_100%] gap-4 rounded-none border-0 bg-transparent p-0 max-[760px]:w-auto max-[760px]:flex-[1_1_auto] max-[480px]:w-full"
                role="tablist"
                aria-label="Full screen code format"
              >
                <button
                  type="button"
                  className={`${codeFormatTabClass} ${codeFormat === "json" ? codeFormatTabActiveClass : codeFormatTabIdleClass}`}
                  onClick={() => {
                    setCodeFormat("json");
                    setCodeDraft(diagramJson());
                    setCodeError("");
                  }}
                  role="tab"
                  aria-selected={codeFormat === "json"}
                >
                  <FileJson size={13} /> JSON
                </button>
                <button
                  type="button"
                  className={`${codeFormatTabClass} ${codeFormat === "mermaid" ? codeFormatTabActiveClass : codeFormatTabIdleClass}`}
                  onClick={() => {
                    setCodeFormat("mermaid");
                    setCodeDraft(mermaidDiagram());
                    setCodeError("");
                  }}
                  role="tab"
                  aria-selected={codeFormat === "mermaid"}
                >
                  <Code2 size={13} /> Mermaid
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 max-[760px]:flex-[1_1_auto] max-[760px]:justify-end max-[480px]:w-full [&>button]:max-[480px]:flex-[1_1_calc(50%-3px)]">
                <button
                  type="button"
                  className={codeActionButtonHeadClass}
                  onClick={refreshCodeSource}
                  title={`Refresh ${codeFormat === "mermaid" ? "Mermaid" : "JSON"}`}
                >
                  <RefreshCw size={13} /> Refresh
                </button>
                <button
                  type="button"
                  className={codeActionButtonHeadClass}
                  onClick={() => void copyCodeSource()}
                  title="Copy current code"
                >
                  <Copy size={13} /> {codeCopied ? "Copied" : "Copy"}
                </button>
                {codeFormat === "mermaid" && (
                  <button
                    type="button"
                    className={codeActionButtonHeadClass}
                    onClick={downloadMermaidMarkdown}
                    title="Download Markdown"
                  >
                    <Download size={13} /> .md
                  </button>
                )}
                <button
                  type="button"
                  className={codeActionButtonHeadClass}
                  onClick={() => setCodeFullscreen(false)}
                  title="Close full screen"
                >
                  <X size={16} /> Close
                </button>
              </div>
            </header>
            <div className="min-h-0 flex-1 overflow-hidden bg-[#f8fbfb]">
              <Suspense fallback={<div className="min-h-0 flex-1 overflow-hidden bg-[#f8fbfb]" />}>
                <MonacoEditor
                  height="100%"
                  language={codeFormat === "mermaid" ? "markdown" : "json"}
                  theme="light"
                  value={codeFormat === "mermaid" ? mermaidDiagram() : codeDraft}
                  onMount={(editor) => {
                    codeEditorRef.current = editor;
                    setCodeEditorReady((value) => value + 1);
                  }}
                  onChange={(value) => {
                    if (codeFormat === "json") {
                      setCodeDraft(value ?? "");
                    }
                  }}
                  options={{
                    automaticLayout: true,
                    readOnly: codeFormat === "mermaid",
                    minimap: { enabled: false },
                    fontSize: 14,
                    lineNumbers: "on",
                    glyphMargin: false,
                    folding: true,
                    wordWrap: "off",
                    scrollBeyondLastLine: false,
                    padding: { top: 14, bottom: 14 },
                  }}
                />
              </Suspense>
            </div>
            {codeError && <p className={codeErrorClass}>{codeError}</p>}
            <footer className="flex justify-end gap-2 border-t border-[#dce7e8] px-[22px] py-3">
              <button type="button" className={codeActionButtonFooterClass} onClick={() => setCodeFullscreen(false)}>
                Close
              </button>
              {codeFormat === "json" ? (
                <button
                  type="button"
                  className={primaryButtonClass}
                  onClick={() => {
                    applyDiagramJson(codeDraft);
                    setCodeFullscreen(false);
                  }}
                >
                  <FileJson size={14} /> Apply JSON
                </button>
              ) : (
                <button type="button" className={primaryButtonClass} onClick={downloadMermaidMarkdown}>
                  <Download size={14} /> Download Markdown
                </button>
              )}
            </footer>
          </section>
        </div>
      )}
      {exportBusy && (
        <div
          className="fixed inset-0 z-1000 grid cursor-progress place-items-center bg-[rgb(18_39_46/0.48)] backdrop-blur-[2px]"
          role="status"
          aria-live="polite"
        >
          <div className="grid min-w-[230px] justify-items-center gap-[9px] rounded-[7px] border border-[#d7e3e5] bg-surface px-8 py-[26px] text-center text-[#1d3f4c] shadow-[0_24px_70px_rgb(15_48_58/0.28)] [&_strong]:text-sm [&>span:last-child]:text-[11px] [&>span:last-child]:text-[#71878e]">
            <span className="mb-0.5 size-[34px] animate-export-spin rounded-full border-[3px] border-[#cfe5e8] border-t-brand" />
            <strong>Exporting image</strong>
            <span>Rendering your diagram...</span>
          </div>
        </div>
      )}
    </main>
  );
}
