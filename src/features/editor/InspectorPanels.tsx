import type { Edge, Node } from "@xyflow/react";
import DOMPurify from "dompurify";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ChevronDown,
  ChevronRight,
  Grid3X3,
  Group,
  Maximize2,
  Pipette,
  Upload,
  Waypoints,
  X,
} from "lucide-react";
import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { cloneElement, isValidElement, lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from "react";
import { z } from "zod";

import { layerShapeIcons } from "../diagram/diagramNodes";
import {
  connectionPointCount,
  connectionPointOptions,
  isOption,
  themes,
  useInitialFocus,
} from "../diagram/editorModel";
import type { EdgeData, NodeData, ShapeKind, Theme } from "../diagram/types";
import { FontPicker } from "./FontPicker";
import { iconCategories, iconManifest, inferIconCategory } from "./iconStore";
import type { StoreIcon } from "./iconStore";

const MonacoEditor = lazy(() => import("@monaco-editor/react"));

export function Field({ label, children }: { label: string; children: ReactNode }) {
  const labelId = useId();
  const control = isValidElement<{ "aria-labelledby"?: string }>(children)
    ? cloneElement(children, { "aria-labelledby": labelId })
    : children;
  return (
    <div className="grid min-w-0 gap-1.5 text-[10px] text-[#788e95] [&_b]:text-[10px] [&_b]:font-normal [&_b]:text-[#71888f] [&_input]:w-full [&_input]:rounded-[2px] [&_input]:border [&_input]:border-line-2 [&_input]:bg-surface-2 [&_input]:px-[9px] [&_input]:py-2 [&_input]:text-[11px] [&_input]:text-ink-3 [&_input]:outline-none [&_input:focus]:border-[#64aabd] [&_input:focus]:shadow-[0_0_0_2px_#e5f4f6] [&_input[type=color]]:h-8 [&_input[type=color]]:p-0.5 [&_input[type=range]]:p-0 [&_input[type=range]]:accent-[#27798b] [&_select]:w-full [&_select]:rounded-[2px] [&_select]:border [&_select]:border-line-2 [&_select]:bg-surface-2 [&_select]:px-[9px] [&_select]:py-2 [&_select]:text-[11px] [&_select]:text-ink-3 [&_select]:outline-none [&_select:disabled]:cursor-not-allowed [&_select:disabled]:border-[#cbd7d9] [&_select:disabled]:bg-[#eef3f3] [&_select:disabled]:text-[#7f8f93] [&_select:disabled]:opacity-[0.85] [&_select:focus]:border-[#64aabd] [&_select:focus]:shadow-[0_0_0_2px_#e5f4f6] [&_textarea]:w-full [&_textarea]:resize-y [&_textarea]:rounded-[2px] [&_textarea]:border [&_textarea]:border-line-2 [&_textarea]:bg-surface-2 [&_textarea]:px-[9px] [&_textarea]:py-2 [&_textarea]:text-[11px] [&_textarea]:leading-[1.5] [&_textarea]:text-ink-3 [&_textarea]:outline-none [&_textarea:focus]:border-[#64aabd] [&_textarea:focus]:shadow-[0_0_0_2px_#e5f4f6]">
      <span id={labelId}>{label}</span>
      {control}
    </div>
  );
}
function hexToHsv(value: string | undefined) {
  const hex = (value || "#FFFFFF").replace("#", "").padEnd(6, "0");
  const r = Number.parseInt(hex.slice(0, 2), 16) / 255;
  const g = Number.parseInt(hex.slice(2, 4), 16) / 255;
  const b = Number.parseInt(hex.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    delta = max - min;
  let h = 0;
  if (delta) {
    h = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  }
  return { h: (h * 60 + 360) % 360, s: max ? (delta / max) * 100 : 0, v: max * 100 };
}
function hsvToHex(h: number, s: number, v: number) {
  const c = (v / 100) * (s / 100),
    x = c * (1 - Math.abs(((h / 60) % 2) - 1)),
    m = v / 100 - c;
  const [r, g, b] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return `#${[r, g, b]
    .map((channel) =>
      Math.round((channel + m) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .toUpperCase()}`;
}
function rgba(hex: string | undefined, opacity = 100) {
  if (hex === "transparent") {
    return "transparent";
  }
  const clean = (hex || "#000000").replace("#", "").padEnd(6, "0");
  return `rgba(${Number.parseInt(clean.slice(0, 2), 16)}, ${Number.parseInt(clean.slice(2, 4), 16)}, ${Number.parseInt(clean.slice(4, 6), 16)}, ${Math.max(0, Math.min(100, opacity)) / 100})`;
}
export function ColorPicker({
  value,
  opacity = 100,
  onChange,
  "aria-labelledby": labelledBy,
}: {
  value: string;
  opacity?: number;
  onChange: (color: string, opacity: number) => void;
  "aria-labelledby"?: string;
}) {
  const [open, setOpen] = useState(false);
  const [popoverPosition, setPopoverPosition] = useState({ left: 12, top: 12 });
  const [hsv, setHsv] = useState(() => hexToHsv(value === "transparent" ? "#FFFFFF" : value));
  const [alpha, setAlpha] = useState(opacity);
  const [previousValue, setPreviousValue] = useState(value);
  const [previousOpacity, setPreviousOpacity] = useState(opacity);
  if (value !== previousValue) {
    setPreviousValue(value);
    setHsv(hexToHsv(value === "transparent" ? "#FFFFFF" : value));
  }
  if (opacity !== previousOpacity) {
    setPreviousOpacity(opacity);
    setAlpha(opacity);
  }
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) {
      return;
    }
    const close = (event: MouseEvent) => {
      if (!root.current || !event.composedPath().includes(root.current)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const update = (next: Partial<typeof hsv>, nextAlpha = alpha) => {
    const nextHsv = { ...hsv, ...next };
    setHsv(nextHsv);
    setAlpha(nextAlpha);
    onChange(hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v), nextAlpha);
  };
  const sampleColor = async () => {
    const EyeDropperApi = (window as Window & { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } })
      .EyeDropper;
    if (!EyeDropperApi) {
      return;
    }
    try {
      const result = await new EyeDropperApi().open();
      const nextColor = result.sRGBHex.toUpperCase();
      setHsv(hexToHsv(nextColor));
      onChange(nextColor, alpha);
    } catch {
      // Sampling is cancelled when the browser rejects the picker promise.
    }
  };
  const setFromPointer = (event: ReactPointerEvent<HTMLDivElement>, mode: "sv" | "hue" | "alpha") => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    if (mode === "sv") {
      update({ s: ratio * 100, v: 100 - Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) * 100 });
    } else if (mode === "hue") {
      update({ h: ratio * 360 });
    } else {
      update({}, ratio * 100);
    }
  };
  const togglePicker = () => {
    if (!open && root.current) {
      const rect = root.current.getBoundingClientRect();
      const width = 264;
      const height = 330;
      setPopoverPosition({
        left: Math.max(12, Math.min(window.innerWidth - width - 12, rect.right - width)),
        top: rect.bottom + 8 + height > window.innerHeight ? Math.max(12, rect.top - height - 8) : rect.bottom + 8,
      });
    }
    setOpen(!open);
  };
  return (
    <div className="relative" ref={root}>
      <button
        className="h-8 w-full cursor-pointer rounded-[3px] border border-line-2 bg-surface-2 p-[3px]"
        type="button"
        aria-label="Open color picker"
        aria-labelledby={labelledBy}
        onClick={togglePicker}
      >
        <span className="block size-full rounded-[2px]" style={{ background: rgba(value, opacity) }} />
      </button>
      {open && (
        <div
          className="fixed z-1000 w-[264px] rounded-[7px] border border-[#454545] bg-[#292929] p-3 text-[#e7e7e7] shadow-[0_16px_34px_rgb(0_0_0/0.28)]"
          style={{ left: popoverPosition.left, top: popoverPosition.top }}
        >
          <div
            className="relative h-[188px] cursor-crosshair overflow-hidden rounded-[5px]"
            style={{
              background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))`,
            }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              setFromPointer(event, "sv");
            }}
            onPointerMove={(event) => {
              if (event.buttons) {
                setFromPointer(event, "sv");
              }
            }}
          >
            <span
              className="pointer-events-none absolute z-1 size-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_1px_3px_rgb(0_0_0/0.65)]"
              style={{ left: `${hsv.s}%`, top: `${100 - hsv.v}%` }}
            />
          </div>
          <div className="mx-[5px] mt-3 mb-2.5 flex items-center gap-2.5">
            <button
              className="grid size-[22px] flex-[0_0_auto] place-items-center rounded-[4px] p-0 text-[#e7e7e7] hover:bg-[#454545] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#76c8d4]"
              type="button"
              title="Pick a color from the screen"
              aria-label="Pick a color from the screen"
              onClick={() => void sampleColor()}
            >
              <Pipette size={16} />
            </button>
            <div
              className="relative h-[18px] flex-1 cursor-ew-resize rounded-[10px] bg-[linear-gradient(to_right,#ff0000_0%,#ffff00_17%,#00ff00_33%,#00ffff_50%,#0000ff_67%,#ff00ff_83%,#ff0000_100%)]"
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                setFromPointer(event, "hue");
              }}
              onPointerMove={(event) => {
                if (event.buttons) {
                  setFromPointer(event, "hue");
                }
              }}
            >
              <span
                className="pointer-events-none absolute top-1/2 z-1 size-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_1px_3px_rgb(0_0_0/0.65)]"
                style={{ left: `${hsv.h / 3.6}%` }}
              />
            </div>
          </div>
          <div
            className="relative mx-[5px] mb-[13px] h-[18px] cursor-ew-resize overflow-hidden rounded-[10px] bg-[#4a4a4a] bg-[linear-gradient(45deg,#555_25%,transparent_25%),linear-gradient(-45deg,#555_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#555_75%),linear-gradient(-45deg,transparent_75%,#555_75%)] bg-size-[10px_10px] bg-position-[0_0,0_5px,5px_-5px,-5px_0]"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              setFromPointer(event, "alpha");
            }}
            onPointerMove={(event) => {
              if (event.buttons) {
                setFromPointer(event, "alpha");
              }
            }}
          >
            <span className="absolute inset-0" style={{ background: rgba(hsvToHex(hsv.h, hsv.s, hsv.v), alpha) }} />
            <i
              className="pointer-events-none absolute top-1/2 z-1 size-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_1px_3px_rgb(0_0_0/0.65)]"
              style={{ left: `${alpha}%` }}
            />
          </div>
          <div className="grid grid-cols-[68px_1fr_54px_12px] items-center gap-[5px] [&_input]:h-[30px] [&_input]:min-w-0 [&_input]:rounded-[4px] [&_input]:border [&_input]:border-[#4a4a4a] [&_input]:bg-[#3a3a3a] [&_input]:px-2 [&_input]:py-0 [&_input]:text-[11px] [&_input]:text-[#f0f0f0] [&_input]:outline-none [&_select]:h-[30px] [&_select]:min-w-0 [&_select]:rounded-[4px] [&_select]:border [&_select]:border-[#4a4a4a] [&_select]:bg-[#3a3a3a] [&_select]:px-2 [&_select]:py-0 [&_select]:text-[11px] [&_select]:text-[#f0f0f0] [&_select]:outline-none [&_span]:text-[11px] [&_span]:text-[#a7a7a7]">
            <select aria-label="Color format" defaultValue="hex">
              <option value="hex">Hex</option>
            </select>
            <input
              aria-label="Hex color"
              value={hsvToHex(hsv.h, hsv.s, hsv.v)}
              onChange={(event) => {
                const next = event.target.value.startsWith("#") ? event.target.value : `#${event.target.value}`;
                if (/^#[0-9a-f]{6}$/i.test(next)) {
                  setHsv(hexToHsv(next));
                  onChange(next.toUpperCase(), alpha);
                }
              }}
            />
            <input
              aria-label="Opacity"
              type="number"
              min="0"
              max="100"
              value={Math.round(alpha)}
              onChange={(event) => update({}, Math.max(0, Math.min(100, +event.target.value)))}
            />
            <span>%</span>
          </div>
        </div>
      )}
    </div>
  );
}
type ImageAssetKey = "imageAssetId" | "imageAssetName" | "imageAssetSource";
const imageAssetKeys: ReadonlyArray<ImageAssetKey> = ["imageAssetId", "imageAssetName", "imageAssetSource"];
export type NodeUpdate = (
  patch: Partial<NodeData> & { style?: CSSProperties },
  clear?: ReadonlyArray<ImageAssetKey>,
) => void;
function ExpandedContentModal({
  value,
  html,
  onChange,
  onClose,
  onApply,
}: {
  value: string;
  html: boolean;
  onChange: (value: string) => void;
  onClose: () => void;
  onApply: () => void;
}) {
  const titleId = useId();
  const backdropRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);
  useEffect(() => {
    const backdrop = backdropRef.current;
    if (!backdrop) {
      return;
    }
    const handleMouseDown = (event: MouseEvent) => {
      if (event.target === backdrop) {
        onClose();
      }
    };
    backdrop.addEventListener("mousedown", handleMouseDown);
    return () => backdrop.removeEventListener("mousedown", handleMouseDown);
  }, [onClose]);
  useEffect(() => {
    if (!html) {
      textareaRef.current?.focus();
    }
  }, [html]);
  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-100 grid place-items-center bg-[#183a43]/40 p-6 backdrop-blur-[2px]"
    >
      <section
        className="flex h-[min(760px,calc(100vh-48px))] w-[min(960px,calc(100vw-48px))] flex-col overflow-hidden rounded-xl border border-[#cfdfe2] bg-white shadow-[0_24px_64px_rgb(20_52_61/0.24)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="flex items-center justify-between gap-4 border-b border-[#e3ecef] bg-[#f8fbfb] px-5 py-3.5">
          <div>
            <span className="font-mono text-[10px] font-semibold tracking-[0.08em] text-[#6c858c] uppercase">
              Expanded editor
            </span>
            <h2 id={titleId} className="mt-1 text-xl font-semibold text-[#183a43]">
              {html ? "HTML source" : "Text content"}
            </h2>
          </div>
          <button
            type="button"
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[#cfdfe2] bg-white px-2.5 text-xs font-medium text-[#36545d] hover:border-[#9dc4cc] hover:bg-[#f0f7f8]"
            onClick={onClose}
          >
            <X size={16} /> Close
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-hidden bg-[#f8fbfb]">
          {html ? (
            <Suspense
              fallback={
                <div className="grid h-full place-items-center text-[13px] text-[#6c858c]">Loading code editor…</div>
              }
            >
              <MonacoEditor
                height="100%"
                language="html"
                theme="light"
                value={value}
                onChange={(nextValue) => onChange(nextValue ?? "")}
                options={{
                  automaticLayout: true,
                  minimap: { enabled: false },
                  fontSize: 14,
                  lineNumbers: "on",
                  glyphMargin: false,
                  folding: true,
                  wordWrap: "on",
                  scrollBeyondLastLine: false,
                  padding: { top: 14, bottom: 14 },
                }}
              />
            </Suspense>
          ) : (
            <textarea
              ref={textareaRef}
              className="box-border size-full resize-none border-0 bg-[#f8fbfb] px-[22px] py-[18px] font-sans text-sm leading-[1.6] text-[#244650] outline-none"
              value={value}
              onChange={(event) => onChange(event.target.value)}
              aria-label="Expanded text content"
            />
          )}
        </div>
        <footer className="flex items-center justify-end gap-2.5 border-t border-[#e3ecef] bg-white px-5 py-3">
          <button
            type="button"
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[#cfdfe2] bg-white px-3 text-xs font-medium text-[#36545d] hover:border-[#9dc4cc] hover:bg-[#f0f7f8]"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[#0b7285] bg-[#0b7285] px-3 text-xs font-medium text-white hover:bg-[#095c6b]"
            onClick={onApply}
          >
            Apply content
          </button>
        </footer>
      </section>
    </div>
  );
}
export function TextPanel({ data, update }: { data: NodeData; update: NodeUpdate }) {
  const [html, setHtml] = useState(data.html);
  const [storeOpen, setStoreOpen] = useState(false);
  const [expandedOpen, setExpandedOpen] = useState(false);
  const [expandedDraft, setExpandedDraft] = useState("");
  const [uploadError, setUploadError] = useState("");
  const uploadInput = useRef<HTMLInputElement>(null);
  const uploadImage = async (file: File) => {
    setUploadError("");
    const validType =
      ["image/svg+xml", "image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      /\.(svg|png|jpe?g|webp)$/i.test(file.name);
    if (!validType) {
      setUploadError("Use an SVG, PNG, JPG, or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError("Images must be smaller than 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      if (file.type === "image/svg+xml" || /\.svg$/i.test(file.name)) {
        const rawSvg = result.replace(/^data:image\/svg\+xml(?:;charset=[^;,]+)?;base64,/, "");
        const svgText =
          result.startsWith("data:") && result.includes("base64,")
            ? atob(rawSvg)
            : result.replace(/^data:image\/svg\+xml(?:;charset=[^;,]+)?,/, "");
        const safeSvg = DOMPurify.sanitize(svgText, { USE_PROFILES: { svg: true, svgFilters: true } });
        if (!/<svg[\s>]/i.test(safeSvg)) {
          setUploadError("That SVG could not be validated.");
          return;
        }
        update(
          {
            imageUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safeSvg)}`,
            imageSource: "upload",
            imageAssetId: `upload:${file.name}:${file.size}:${file.lastModified}`,
            imageAssetName: file.name,
          },
          ["imageAssetSource"],
        );
      } else {
        update(
          {
            imageUrl: result,
            imageSource: "upload",
            imageAssetId: `upload:${file.name}:${file.size}:${file.lastModified}`,
            imageAssetName: file.name,
          },
          ["imageAssetSource"],
        );
      }
    };
    reader.onerror = () => setUploadError("The image could not be read.");
    reader.readAsDataURL(file);
  };
  return (
    <div className="grid min-w-0 scrollbar-none gap-[14px] overflow-x-hidden overflow-y-auto pb-2.5 [&::-webkit-scrollbar]:hidden">
      <div className="mt-[5px] flex items-center gap-[9px] pt-[11px] font-mono text-[11px] font-semibold tracking-[0.9px] text-[#58747d] uppercase">
        Content format
      </div>
      <div className="flex overflow-hidden rounded-control border border-line-2 [&_button]:flex-1 [&_button]:border-r [&_button]:border-line-2 [&_button]:px-1 [&_button]:py-[7px] [&_button]:text-[10px] [&_button]:text-[#7b9096] [&_button.active]:bg-[#eaf6f7] [&_button.active]:font-bold [&_button.active]:text-brand-2 [&_button:last-child]:border-r-0">
        <button
          type="button"
          className={!html ? "active" : ""}
          onClick={() => {
            setHtml(false);
            const patch: Partial<NodeData> = { html: false };
            if (data.kind === "line") {
              patch.lineLabelHtml = false;
            }
            update(patch);
          }}
        >
          Text
        </button>
        <button
          type="button"
          className={html ? "active" : ""}
          onClick={() => {
            setHtml(true);
            const patch: Partial<NodeData> = { html: true };
            if (data.kind === "line") {
              patch.lineLabelHtml = true;
            }
            update(patch);
          }}
        >
          HTML source
        </button>
      </div>
      {data.kind === "image" && (
        <>
          <Field label="Image URL">
            <input
              type="url"
              value={data.imageSource === "upload" || data.imageSource === "store" ? "" : (data.imageUrl ?? "")}
              placeholder="https://example.com/image.png"
              onChange={(event) => update({ imageUrl: event.target.value, imageSource: "url" }, imageAssetKeys)}
            />
          </Field>
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-[7px]">
            <label className="inline-flex min-h-8 min-w-0 cursor-pointer items-center justify-center gap-1.5 overflow-hidden rounded-[3px] border border-[#b9dce1] bg-brand-soft px-1.5 py-[7px] text-center text-[10px] leading-[1.2] font-bold text-brand-2 hover:bg-[#dff1f3]">
              <Upload size={14} /> Upload Image
              <input
                ref={uploadInput}
                type="file"
                accept="image/svg+xml,image/png,image/jpeg,image/webp"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) {
                    void uploadImage(file);
                  }
                  event.currentTarget.value = "";
                }}
              />
            </label>
            <button
              type="button"
              className="inline-flex min-h-8 min-w-0 cursor-pointer items-center justify-center gap-1.5 overflow-hidden rounded-[3px] border border-[#b9dce1] bg-brand-soft px-1.5 py-[7px] text-center text-[10px] leading-[1.2] font-bold text-brand-2 hover:bg-[#dff1f3]"
              onClick={() => setStoreOpen(true)}
            >
              <Grid3X3 size={14} /> Browse from Store
            </button>
          </div>
          {data.imageUrl && (
            <div className="flex min-w-0 items-center gap-2 rounded-[3px] border border-[#dce7e8] bg-surface-3 p-[7px]">
              <img
                className="size-[30px] flex-[0_0_30px] rounded-[2px] bg-white object-contain"
                src={data.imageUrl}
                alt={data.imageAssetName ?? "Selected image"}
              />
              <span className="flex-1 truncate text-[10px] text-[#60777e]">
                {data.imageAssetName ?? (data.imageSource === "store" ? "Store icon" : "Remote image")}
              </span>
              <button
                className="text-[10px] text-[#b05f5f]"
                type="button"
                onClick={() => update({ imageUrl: "", imageSource: "url" }, imageAssetKeys)}
              >
                Remove
              </button>
            </div>
          )}
          {uploadError && <p className="mt-[-7px] mb-0 text-[10px] text-danger">{uploadError}</p>}
          {storeOpen && (
            <IconStoreModal
              {...(data.imageAssetId === undefined ? {} : { selectedId: data.imageAssetId })}
              onClose={() => setStoreOpen(false)}
              onSelect={(icon) => {
                update({
                  imageUrl: icon.url,
                  imageSource: "store",
                  imageAssetId: icon.id,
                  imageAssetName: icon.name,
                  imageAssetSource: icon.source,
                });
                setStoreOpen(false);
              }}
            />
          )}
          <div className="grid min-w-0 grid-cols-2 gap-[9px]">
            <Field label="Image position">
              <select
                value={data.imagePosition ?? "left"}
                onChange={(event) => {
                  const imagePosition = event.target.value;
                  if (isOption(imagePosition, "left", "right", "top", "bottom", "center")) {
                    update({ imagePosition });
                  }
                }}
              >
                <option value="left">Left</option>
                <option value="right">Right</option>
                <option value="top">Top</option>
                <option value="bottom">Bottom</option>
                <option value="center">Center</option>
              </select>
            </Field>
            <Field label="Image fit">
              <select
                value={data.imageFit ?? "contain"}
                onChange={(event) => {
                  const imageFit = event.target.value;
                  if (isOption(imageFit, "contain", "cover", "fill")) {
                    update({ imageFit });
                  }
                }}
              >
                <option value="contain">Contain</option>
                <option value="cover">Cover</option>
                <option value="fill">Stretch</option>
              </select>
            </Field>
          </div>
          <div className="grid min-w-0 grid-cols-2 gap-[9px]">
            <Field label="Image size">
              <input
                type="range"
                min="15"
                max="75"
                value={data.imageSize ?? 42}
                onChange={(event) => update({ imageSize: +event.target.value })}
              />
              <b>{data.imageSize ?? 42}%</b>
            </Field>
            <Field label="Image opacity">
              <input
                type="range"
                min="0"
                max="100"
                value={data.imageOpacity ?? 100}
                onChange={(event) => update({ imageOpacity: +event.target.value })}
              />
              <b>{data.imageOpacity ?? 100}%</b>
            </Field>
          </div>
          <Field label="Image corner radius">
            <input
              type="number"
              min="0"
              max="48"
              value={data.imageRadius ?? 4}
              onChange={(event) => update({ imageRadius: Math.max(0, +event.target.value) })}
            />
          </Field>
        </>
      )}
      <div className="mt-[5px] flex items-center gap-[9px] pt-[11px] font-mono text-[11px] font-semibold tracking-[0.9px] text-[#58747d] uppercase">
        Content
      </div>
      <Field label="Content">
        <textarea value={data.label} onChange={(e) => update({ label: e.target.value })} rows={6} />
      </Field>
      <button
        type="button"
        className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#d4e3e6] bg-[#f8fbfb] px-2.5 py-1.5 text-xs font-medium text-[#36545d] hover:border-[#9dc4cc] hover:bg-[#eef7f8]"
        onClick={() => {
          setExpandedDraft(data.label);
          setExpandedOpen(true);
        }}
      >
        <Maximize2 size={14} /> Expand editor
      </button>
      <p className="mt-[-5px] mb-0 text-[10px] leading-[1.55] text-[#91a0a4]">
        HTML is sanitized with DOMPurify. Use &lt;strong&gt;, &lt;em&gt;, &lt;u&gt;, &lt;p&gt;, lists, links and line
        breaks.
      </p>
      {expandedOpen && (
        <ExpandedContentModal
          value={expandedDraft}
          html={html}
          onChange={setExpandedDraft}
          onClose={() => setExpandedOpen(false)}
          onApply={() => {
            update({ label: expandedDraft });
            setExpandedOpen(false);
          }}
        />
      )}
      <div className="mt-[5px] flex items-center gap-[9px] pt-[11px] font-mono text-[11px] font-semibold tracking-[0.9px] text-[#58747d] uppercase">
        Typography
      </div>
      <Field label="Font family">
        <FontPicker value={data.fontFamily} onChange={(fontFamily) => update({ fontFamily })} />
      </Field>
      <div className="grid min-w-0 grid-cols-2 gap-[9px]">
        <Field label="Size">
          <input type="number" value={data.fontSize} onChange={(e) => update({ fontSize: +e.target.value })} />
        </Field>
        <Field label="Weight">
          <select value={data.fontWeight} onChange={(e) => update({ fontWeight: +e.target.value })}>
            <option value="400">Regular</option>
            <option value="600">Semibold</option>
            <option value="700">Bold</option>
          </select>
        </Field>
      </div>
      <div className="mt-[5px] flex items-center gap-[9px] pt-[11px] font-mono text-[11px] font-semibold tracking-[0.9px] text-[#58747d] uppercase">
        Alignment
      </div>
      <div className="flex items-center gap-[5px] [&_button]:grid [&_button]:h-[29px] [&_button]:w-[33px] [&_button]:place-items-center [&_button]:border [&_button]:border-line-2 [&_button]:text-[#789098] [&_button.active]:border-[#a7d1d7] [&_button.active]:bg-[#eaf6f7] [&_button.active]:text-[#196c7f] [&_button:hover]:border-[#a7d1d7] [&_button:hover]:bg-[#eaf6f7] [&_button:hover]:text-[#196c7f]">
        <button
          type="button"
          className={data.align === "left" ? "active" : ""}
          onClick={() => update({ align: "left" })}
          title="Align left"
        >
          <AlignLeft size={16} />
        </button>
        <button
          type="button"
          className={data.align === "center" ? "active" : ""}
          onClick={() => update({ align: "center" })}
          title="Align center"
        >
          <AlignCenter size={16} />
        </button>
        <button
          type="button"
          className={data.align === "right" ? "active" : ""}
          onClick={() => update({ align: "right" })}
          title="Align right"
        >
          <AlignRight size={16} />
        </button>
        <span className="mx-0.5 h-[22px] w-px bg-line-2" />
        <button
          type="button"
          className={data.vertical === "top" ? "active" : ""}
          onClick={() => update({ vertical: "top" })}
          title="Align top"
        >
          <AlignVerticalJustifyStart size={16} />
        </button>
        <button
          type="button"
          className={data.vertical === "center" ? "active" : ""}
          onClick={() => update({ vertical: "center" })}
          title="Align middle"
        >
          <AlignVerticalJustifyCenter size={16} />
        </button>
        <button
          type="button"
          className={data.vertical === "bottom" ? "active" : ""}
          onClick={() => update({ vertical: "bottom" })}
          title="Align bottom"
        >
          <AlignVerticalJustifyEnd size={16} />
        </button>
      </div>
    </div>
  );
}
const iconSearchSchema = z.object({ icons: z.array(z.string()) });

const iconifyCollectionSchema = z.object({
  width: z.number().optional(),
  height: z.number().optional(),
  icons: z
    .record(
      z.string(),
      z.object({
        body: z.string(),
        width: z.number().optional(),
        height: z.number().optional(),
        left: z.number().optional(),
        top: z.number().optional(),
      }),
    )
    .optional(),
});

type IconifyCollection = z.infer<typeof iconifyCollectionSchema>;

type IconifyCollectionData = {
  width?: number;
  height?: number;
  icons: NonNullable<IconifyCollection["icons"]>;
};

function isAbortError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "name" in error && error.name === "AbortError";
}

function iconSearchResult(value: unknown): Array<string> {
  const parsed = iconSearchSchema.safeParse(value);
  return parsed.success ? parsed.data.icons : [];
}

function iconifyCollection(value: unknown): IconifyCollectionData {
  const parsed = iconifyCollectionSchema.safeParse(value);
  const collection: IconifyCollectionData = {
    icons: parsed.success ? (parsed.data.icons ?? {}) : {},
  };
  if (parsed.success && parsed.data.width !== undefined) {
    collection.width = parsed.data.width;
  }
  if (parsed.success && parsed.data.height !== undefined) {
    collection.height = parsed.data.height;
  }
  return collection;
}

export function IconStoreCard({
  icon,
  selected,
  svg,
  failed,
  onSelect,
}: {
  icon: StoreIcon;
  selected: boolean;
  svg?: string;
  failed?: boolean;
  onSelect: (icon: StoreIcon) => void;
}) {
  return (
    <button
      type="button"
      className={`flex min-w-0 flex-col items-start gap-[5px] rounded-[4px] border border-[#e0eaec] p-2.5 text-left hover:border-[#72b7c2] hover:bg-[#f1f9fa] hover:shadow-[0_0_0_1px_#b9dce1] aria-pressed:border-[#72b7c2] aria-pressed:bg-[#f1f9fa] aria-pressed:shadow-[0_0_0_1px_#b9dce1] [&_small]:w-full [&_small]:overflow-hidden [&_small]:text-[9px] [&_small]:text-ellipsis [&_small]:whitespace-nowrap [&_small]:text-[#91a0a4] [&_strong]:w-full [&_strong]:overflow-hidden [&_strong]:text-[11px] [&_strong]:text-ellipsis [&_strong]:whitespace-nowrap [&_strong]:text-[#35545e]`}
      onClick={() => onSelect(icon)}
      aria-pressed={selected}
    >
      <span className="grid h-[58px] w-full place-items-center rounded-[3px] border border-[#edf2f3] bg-surface-2 [&_b]:font-mono [&_b]:text-[14px] [&_b]:font-bold [&_b]:text-brand-2 [&_img]:size-[38px] [&_img]:object-contain">
        {failed ? (
          <b>{icon.name.slice(0, 2).toUpperCase()}</b>
        ) : svg ? (
          <img src={svg} alt="" />
        ) : (
          <span className="size-[22px] animate-[icon-store-spin_0.7s_linear_infinite] rounded-full border-2 border-[#d8e7e9] border-t-[#2d8798]" />
        )}
      </span>
      <strong>{icon.name}</strong>
      <small>{icon.category}</small>
    </button>
  );
}
const EMPTY_STORE_ICONS: Array<StoreIcon> = [];

const layerKindClasses: Partial<Record<ShapeKind, string>> = {
  rectangle: "bg-[#eff6ff] text-[#2563eb]",
  rounded: "bg-[#ecfdf5] text-[#0d9488]",
  ellipse: "bg-[#f5f3ff] text-[#7c3aed]",
  diamond: "bg-[#fffbeb] text-[#d97706]",
  text: "bg-[#fdf2f8] text-[#db2777]",
  image: "bg-[#f0fdf4] text-[#16a34a]",
  container: "bg-[#eef2ff] text-[#4f46e5]",
  line: "bg-[#ecfeff] text-[#0891b2]",
};

export function IconStoreModal({
  selectedId,
  onClose,
  onSelect,
}: {
  selectedId?: string;
  onClose: () => void;
  onSelect: (icon: StoreIcon) => void;
}) {
  const searchInputRef = useInitialFocus<HTMLInputElement>();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [visibleCount, setVisibleCount] = useState(24);
  const [remote, setRemote] = useState<{
    term: string;
    icons: Array<StoreIcon>;
    loading: boolean;
    error: string;
  }>({ term: "", icons: [], loading: false, error: "" });
  const [assetSvgs, setAssetSvgs] = useState<Record<string, string>>({});
  const [assetFailures, setAssetFailures] = useState<Array<string>>([]);
  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setRemote((current) => ({ ...current, term, loading: true, error: "" }));
      fetch(`https://api.iconify.design/search?query=${encodeURIComponent(term)}&limit=64`, {
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok) {
            throw new Error("Icon search failed");
          }
          return iconSearchResult(await response.json());
        })
        .then((ids) => {
          if (controller.signal.aborted) {
            return;
          }
          setRemote({
            term,
            icons: ids.map((id) => {
              const separator = id.indexOf(":");
              const prefix = separator > 0 ? id.slice(0, separator) : "iconify";
              const name = separator > 0 ? id.slice(separator + 1) : id;
              return {
                id: `iconify:${id}`,
                name: name
                  .split("-")
                  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
                  .join(" "),
                category: inferIconCategory(id),
                aliases: [term],
                source: "iconify" as const,
                url: `https://api.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg?height=64`,
              };
            }),
            loading: false,
            error: "",
          });
        })
        .catch((error: unknown) => {
          if (!isAbortError(error) && !controller.signal.aborted) {
            setRemote({
              term,
              icons: [],
              loading: false,
              error: "Store search is unavailable. Try again or use the curated results.",
            });
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setRemote((current) => ({ ...current, loading: false }));
          }
        });
    }, 260);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);
  const currentTerm = query.trim();
  const remoteMatches = remote.term === currentTerm;
  const remoteIcons = remoteMatches ? remote.icons : EMPTY_STORE_ICONS;
  const remoteLoading = remoteMatches && remote.loading;
  const remoteError = remoteMatches ? remote.error : "";
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const local = iconManifest.filter(
      (icon) =>
        (category === "All" || icon.category === category) &&
        (!normalized ||
          [icon.name, icon.id, icon.category, ...icon.aliases].join(" ").toLowerCase().includes(normalized)),
    );
    const remote = remoteIcons.filter((icon) => category === "All" || icon.category === category);
    return [...local, ...remote].filter(
      (icon, index, all) => all.findIndex((candidate) => candidate.id === icon.id) === index,
    );
  }, [category, query, remoteIcons]);
  const visible = filtered.slice(0, visibleCount);
  useEffect(() => {
    const iconifyIcons = visible.filter((icon) => icon.source === "iconify" && !assetSvgs[icon.id]);
    const groups = new Map<string, Array<StoreIcon>>();
    iconifyIcons.forEach((icon) => {
      const parts = icon.id.slice("iconify:".length).split(":");
      const prefix = parts.shift();
      if (prefix) {
        groups.set(prefix, [...(groups.get(prefix) ?? []), icon]);
      }
    });
    if (!groups.size) {
      return;
    }
    let cancelled = false;
    Promise.all(
      [...groups.entries()].map(async ([prefix, icons]) => {
        const names = icons.map((icon) => icon.id.slice("iconify:".length).split(":").slice(1).join(":"));
        const response = await fetch(
          `https://api.iconify.design/${encodeURIComponent(prefix)}.json?icons=${names.sort().map(encodeURIComponent).join(",")}`,
        );
        if (!response.ok) {
          throw new Error("Icon collection failed");
        }
        const data = iconifyCollection(await response.json());
        return icons.map((icon) => {
          const name = icon.id.slice("iconify:".length).split(":").slice(1).join(":");
          const item = data.icons[name];
          if (!item) {
            throw new Error(`Missing icon ${name}`);
          }
          const width = item.width ?? data.width ?? 24,
            height = item.height ?? data.height ?? 24,
            left = item.left ?? 0,
            top = item.top ?? 0;
          const safeSvg = DOMPurify.sanitize(
            `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${left} ${top} ${width} ${height}">${item.body}</svg>`,
            { USE_PROFILES: { svg: true, svgFilters: true } },
          );
          return [icon.id, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safeSvg)}`] as const;
        });
      }),
    )
      .then((collections) => {
        if (!cancelled) {
          setAssetSvgs((current) => ({ ...current, ...Object.fromEntries(collections.flat()) }));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAssetFailures((current) => [...new Set([...current, ...iconifyIcons.map((icon) => icon.id)])]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [visible, assetSvgs]);
  return (
    <div className="fixed inset-0 z-210 grid place-items-center bg-[rgb(18_39_46/0.38)] p-7">
      <section
        className="flex max-h-[min(720px,90vh)] w-[min(820px,100%)] flex-col overflow-hidden rounded-control border border-[#d7e3e5] bg-white shadow-[0_22px_70px_rgb(15_48_58/0.24)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="icon-store-title"
      >
        <header className="flex justify-between gap-5 border-b border-[#e5edef] px-6 pt-[22px] pb-4 [&_h2]:mt-1.5 [&_h2]:mb-[5px] [&_h2]:text-xl [&_h2]:tracking-[-0.5px] [&_h2]:text-[#1d3f4c] [&_p]:m-0 [&_p]:text-[11px] [&_p]:text-[#81959b]">
          <div>
            <span className="mb-1 block font-sans text-[10px] tracking-[1.4px] text-muted uppercase">
              Asset library
            </span>
            <h2 id="icon-store-title">Browse from Store</h2>
            <p>Real logos loaded on demand from Simple Icons, SVG Logos, and Iconify.</p>
          </div>
          <button
            type="button"
            className="border-transparent bg-transparent p-0.5 text-[#526b73] hover:border-[#b9dce1] hover:bg-brand-soft hover:text-brand"
            onClick={onClose}
            title="Close"
          >
            <X size={17} />
          </button>
        </header>
        <div className="grid gap-3 px-6 pt-3.5 pb-2.5">
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            className="w-full rounded-[3px] border border-[#c4d9dc] bg-surface-2 px-[11px] py-2.5 text-[12px] text-ink-3 outline-none focus:border-[#64aabd] focus:shadow-[0_0_0_2px_#e5f4f6]"
            placeholder="Search Python, Render, PostgreSQL..."
            onChange={(event) => {
              setQuery(event.target.value);
              setVisibleCount(24);
            }}
          />
          <div className="flex scrollbar-none gap-[5px] overflow-x-auto pb-[3px] [&_button]:flex-[0_0_auto] [&_button]:rounded-[3px] [&_button]:border [&_button]:border-line-2 [&_button]:px-2 [&_button]:py-1.5 [&_button]:text-[10px] [&_button]:text-[#72878d] [&_button.active]:border-[#a7d1d7] [&_button.active]:bg-brand-soft [&_button.active]:text-brand-2 [&_button:hover]:border-[#a7d1d7] [&_button:hover]:bg-brand-soft [&_button:hover]:text-brand-2 [&::-webkit-scrollbar]:hidden">
            {iconCategories.map((item) => (
              <button
                type="button"
                key={item}
                className={category === item ? "active" : ""}
                onClick={() => {
                  setCategory(item);
                  setVisibleCount(24);
                }}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
        <div className="flex justify-between px-6 pb-2.5 font-mono text-[10px] text-[#91a0a4]">
          <span>{filtered.length} matching icons</span>
          <span>Showing {visible.length}</span>
        </div>
        {remoteLoading && (
          <div className="mx-6 mb-2.5 rounded-[3px] border border-[#c4e1e4] bg-brand-soft px-2.5 py-2 text-[10px] text-brand-2">
            Searching the full Iconify catalog...
          </div>
        )}
        {remoteError && (
          <div className="mx-6 mb-2.5 rounded-[3px] border border-danger-line bg-[#fff4f4] px-2.5 py-2 text-[10px] text-[#9d5555]">
            {remoteError}
          </div>
        )}
        {visible.length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(118px,1fr))] gap-2 overflow-y-auto px-6 pb-[18px]">
            {visible.map((icon) => {
              const svg = icon.source === "iconify" ? assetSvgs[icon.id] : icon.url;
              return (
                <IconStoreCard
                  icon={icon}
                  selected={selectedId === icon.id}
                  {...(svg === undefined ? {} : { svg })}
                  failed={assetFailures.includes(icon.id)}
                  key={icon.id}
                  onSelect={onSelect}
                />
              );
            })}
          </div>
        ) : (
          !remoteLoading && (
            <div className="grid min-h-[230px] place-items-center gap-2 text-[#91a0a4] [&_span]:text-[11px] [&_strong]:text-[13px] [&_strong]:text-[#526d76]">
              <Grid3X3 size={22} />
              <strong>No icons found</strong>
              <span>Try another name or category.</span>
            </div>
          )
        )}
        {visible.length < filtered.length && (
          <button
            type="button"
            className="mt-0 mb-[18px] self-center rounded-[3px] border border-[#b9dce1] bg-brand-soft px-3.5 py-2 text-[10px] font-bold text-brand-2"
            onClick={() => setVisibleCount((count) => count + 24)}
          >
            Load more icons
          </button>
        )}
      </section>
    </div>
  );
}
export function AppearancePanel({
  data,
  update,
  arrange,
}: {
  data: NodeData;
  update: NodeUpdate;
  arrange: () => void;
}) {
  return (
    <div className="grid min-w-0 scrollbar-none gap-[14px] overflow-x-hidden overflow-y-auto pb-2.5 [&::-webkit-scrollbar]:hidden">
      {data.kind === "line" && (
        <>
          <div className="mt-[5px] flex items-center gap-[9px] pt-[11px] font-mono text-[11px] font-semibold tracking-[0.9px] text-[#58747d] uppercase">
            Line styling
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 [&_span]:whitespace-nowrap">
            <Field label="Line color">
              <ColorPicker value={data.lineStroke ?? "#27576B"} onChange={(color) => update({ lineStroke: color })} />
            </Field>
          </div>
          <Field label="Arrowhead">
            <select
              value={data.lineArrow ?? "single"}
              onChange={(event) => {
                const lineArrow = event.target.value;
                if (isOption(lineArrow, "none", "single", "double")) {
                  update({ lineArrow });
                }
              }}
            >
              <option value="none">Plain</option>
              <option value="single">Single</option>
              <option value="double">Double</option>
            </select>
          </Field>
          <Field label="Stroke">
            <select
              value={data.lineDashed ? "dashed" : "solid"}
              onChange={(event) => update({ lineDashed: event.target.value === "dashed" })}
            >
              <option value="solid">Solid</option>
              <option value="dashed">Dashed</option>
            </select>
          </Field>
          <Field label="Label direction">
            <select
              value={data.lineLabelDirection ?? "horizontal"}
              onChange={(event) => {
                const lineLabelDirection = event.target.value;
                if (isOption(lineLabelDirection, "horizontal", "along", "vertical")) {
                  update({ lineLabelDirection });
                }
              }}
            >
              <option value="horizontal">Horizontal</option>
              <option value="along">Along line</option>
              <option value="vertical">Vertical</option>
            </select>
          </Field>
          <Field label="Route">
            <select
              value={data.lineRoute ?? "straight"}
              onChange={(event) => {
                const lineRoute = event.target.value;
                if (isOption(lineRoute, "straight", "orthogonal", "free")) {
                  update({ lineRoute });
                }
              }}
            >
              <option value="straight">Straight</option>
              <option value="orthogonal">Elbow</option>
              <option value="free">Free</option>
            </select>
          </Field>
          {data.lineDashed && (
            <div className="grid min-w-0 grid-cols-2 gap-[9px]">
              <Field label="Dash length">
                <input
                  type="number"
                  min="1"
                  value={data.lineDash ?? 6}
                  onChange={(event) => update({ lineDash: Math.max(1, +event.target.value) })}
                />
              </Field>
              <Field label="Gap">
                <input
                  type="number"
                  min="1"
                  value={data.lineGap ?? 5}
                  onChange={(event) => update({ lineGap: Math.max(1, +event.target.value) })}
                />
              </Field>
            </div>
          )}
        </>
      )}
      <div className="mt-[5px] flex items-center gap-[9px] pt-[11px] font-mono text-[11px] font-semibold tracking-[0.9px] text-[#58747d] uppercase">
        Surface styling
      </div>
      <div className="grid min-w-0 grid-cols-3 gap-[9px]">
        <Field label="Fill">
          <ColorPicker
            value={data.fill}
            {...(data.fillOpacity === undefined ? {} : { opacity: data.fillOpacity })}
            onChange={(color, opacity) => update({ fill: color, fillOpacity: opacity })}
          />
        </Field>
        <Field label="Border">
          <ColorPicker
            value={data.border}
            {...(data.borderOpacity === undefined ? {} : { opacity: data.borderOpacity })}
            onChange={(color, opacity) => update({ border: color, borderOpacity: opacity })}
          />
        </Field>
        <Field label="Text">
          <ColorPicker
            value={data.textColor}
            {...(data.textOpacity === undefined ? {} : { opacity: data.textOpacity })}
            onChange={(color, opacity) => update({ textColor: color, textOpacity: opacity })}
          />
        </Field>
      </div>
      <div className="mt-[5px] flex items-center gap-[9px] pt-[11px] font-mono text-[11px] font-semibold tracking-[0.9px] text-[#58747d] uppercase">
        Dimensions
      </div>
      <div className="grid min-w-0 grid-cols-2 gap-[9px]">
        <Field label="Width">
          <input
            type="number"
            value={data.width ?? 170}
            onChange={(e) =>
              update({
                width: +e.target.value,
                style: { width: +e.target.value },
              })
            }
          />
        </Field>
        <Field label="Height">
          <input
            type="number"
            value={data.height ?? 76}
            onChange={(e) =>
              update({
                height: +e.target.value,
                style: { height: +e.target.value },
              })
            }
          />
        </Field>
      </div>
      <Field label="Border width">
        <input
          type="range"
          min="0"
          max="5"
          step=".5"
          value={data.borderWidth}
          onChange={(e) => update({ borderWidth: +e.target.value })}
        />
        <b>{data.borderWidth}px</b>
      </Field>
      {data.kind === "line" && (
        <Field label="Line thickness">
          <input
            type="range"
            min=".5"
            max="8"
            step=".5"
            value={data.lineWidth ?? 1.5}
            onChange={(event) => update({ lineWidth: +event.target.value })}
          />
          <b>{data.lineWidth ?? 1.5}px</b>
        </Field>
      )}
      <div className="grid min-w-0 grid-cols-2 gap-[9px]">
        <Field label="Border style">
          <select
            value={data.borderStyle}
            onChange={(e) => {
              if (e.target.value === "solid" || e.target.value === "dashed") {
                update({ borderStyle: e.target.value });
              }
            }}
          >
            <option>solid</option>
            <option>dashed</option>
          </select>
        </Field>
        {data.kind === "container" && data.borderStyle === "dashed" && (
          <>
            <Field label="Dash length">
              <input
                type="number"
                min="1"
                value={data.dashLength ?? 8}
                onChange={(e) => update({ dashLength: Math.max(1, +e.target.value) })}
              />
            </Field>
            <Field label="Dash gap">
              <input
                type="number"
                min="1"
                value={data.dashGap ?? 5}
                onChange={(e) => update({ dashGap: Math.max(1, +e.target.value) })}
              />
            </Field>
          </>
        )}
        <Field label="Radius">
          <input type="number" value={data.radius} onChange={(e) => update({ radius: +e.target.value })} />
        </Field>
      </div>
      <Field label="Inner padding">
        <input
          type="range"
          min="0"
          max="32"
          value={data.padding}
          onChange={(e) => update({ padding: +e.target.value })}
        />
        <b>{data.padding}px</b>
      </Field>
      {data.kind !== "line" && data.kind !== "text" && (
        <>
          <div className="mt-[5px] flex items-center gap-[9px] pt-[11px] font-mono text-[11px] font-semibold tracking-[0.9px] text-[#58747d] uppercase">
            Connections
          </div>
          <div className="flex overflow-hidden rounded-control border border-line-2 [&_button]:flex-1 [&_button]:border-r [&_button]:border-line-2 [&_button]:px-1 [&_button]:py-[7px] [&_button]:text-[10px] [&_button]:text-[#7b9096] [&_button.active]:bg-[#eaf6f7] [&_button.active]:font-bold [&_button.active]:text-brand-2 [&_button:last-child]:border-r-0">
            {connectionPointOptions.map((count) => (
              <button
                type="button"
                key={count}
                className={connectionPointCount(data.connectionPoints) === count ? "active" : ""}
                title={`${count} connection points`}
                onClick={() => update({ connectionPoints: count })}
              >
                {count}
              </button>
            ))}
          </div>
          <p className="mt-[-5px] mb-0 text-[10px] leading-[1.55] text-[#91a0a4]">
            Connection dots are spaced evenly around the shape. Existing connectors snap to the nearest dot.
          </p>
        </>
      )}
      {data.kind === "container" && (
        <>
          <div className="mt-[5px] flex items-center gap-[9px] pt-[11px] font-mono text-[11px] font-semibold tracking-[0.9px] text-[#58747d] uppercase">
            Flow
          </div>
          <div className="flex overflow-hidden rounded-control border border-line-2 [&_button]:flex-1 [&_button]:border-r [&_button]:border-line-2 [&_button]:px-1 [&_button]:py-[7px] [&_button]:text-[10px] [&_button]:text-[#7b9096] [&_button.active]:bg-[#eaf6f7] [&_button.active]:font-bold [&_button.active]:text-brand-2 [&_button:last-child]:border-r-0">
            <button
              type="button"
              className={(data.layout ?? "grid") === "free" ? "active" : ""}
              onClick={() => update({ layout: "free" })}
            >
              Free
            </button>
            <button
              type="button"
              className={(data.layout ?? "grid") === "grid" ? "active" : ""}
              onClick={() => update({ layout: "grid" })}
            >
              Grid
            </button>
            <button
              type="button"
              className={data.layout === "horizontal" ? "active" : ""}
              onClick={() => update({ layout: "horizontal" })}
            >
              Row
            </button>
            <button
              type="button"
              className={data.layout === "vertical" ? "active" : ""}
              onClick={() => update({ layout: "vertical" })}
            >
              Column
            </button>
          </div>
          <button
            type="button"
            className="flex items-center justify-center gap-[7px] border border-[#b9dce1] bg-brand-soft p-2 text-[10px] font-bold text-brand-2 hover:bg-[#dff1f3]"
            onClick={arrange}
          >
            <Grid3X3 size={14} /> Arrange children
          </button>
          <label className="flex items-center gap-[7px] text-[10px] text-[#71888f] [&_input]:accent-[#27798b]">
            <input
              type="checkbox"
              checked={data.clipContent ?? false}
              onChange={(e) => update({ clipContent: e.target.checked })}
            />{" "}
            Clip content to frame
          </label>
        </>
      )}
      <div className="mt-[5px] flex items-center gap-[9px] pt-[11px] font-mono text-[11px] font-semibold tracking-[0.9px] text-[#58747d] uppercase">
        Alignment
      </div>
      <div className="flex items-center gap-[5px] [&_button]:grid [&_button]:h-[29px] [&_button]:w-[33px] [&_button]:place-items-center [&_button]:border [&_button]:border-line-2 [&_button]:text-[#789098] [&_button.active]:border-[#a7d1d7] [&_button.active]:bg-[#eaf6f7] [&_button.active]:text-[#196c7f] [&_button:hover]:border-[#a7d1d7] [&_button:hover]:bg-[#eaf6f7] [&_button:hover]:text-[#196c7f]">
        <button
          type="button"
          className={data.align === "left" ? "active" : ""}
          onClick={() => update({ align: "left" })}
          title="Align left"
        >
          <AlignLeft size={16} />
        </button>
        <button
          type="button"
          className={data.align === "center" ? "active" : ""}
          onClick={() => update({ align: "center" })}
          title="Align center"
        >
          <AlignCenter size={16} />
        </button>
        <button
          type="button"
          className={data.align === "right" ? "active" : ""}
          onClick={() => update({ align: "right" })}
          title="Align right"
        >
          <AlignRight size={16} />
        </button>
        <span className="mx-0.5 h-[22px] w-px bg-line-2" />
        <button
          type="button"
          className={data.vertical === "top" ? "active" : ""}
          onClick={() => update({ vertical: "top" })}
          title="Align top"
        >
          <AlignVerticalJustifyStart size={16} />
        </button>
        <button
          type="button"
          className={data.vertical === "center" ? "active" : ""}
          onClick={() => update({ vertical: "center" })}
          title="Align middle"
        >
          <AlignVerticalJustifyCenter size={16} />
        </button>
        <button
          type="button"
          className={data.vertical === "bottom" ? "active" : ""}
          onClick={() => update({ vertical: "bottom" })}
          title="Align bottom"
        >
          <AlignVerticalJustifyEnd size={16} />
        </button>
      </div>
    </div>
  );
}
function swatchStyle(theme: Theme): CSSProperties {
  const style: CSSProperties = { borderColor: theme.border, color: theme.text };
  if (theme.fill !== "transparent") {
    style.background = theme.fill;
  }
  return style;
}

export function ThemePanel({ apply }: { apply: (theme: Theme) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1.5 overflow-y-auto pb-2.5">
      {themes.map((t) => (
        <button
          type="button"
          className="flex items-center gap-[7px] px-1 py-1.5 text-left hover:bg-[#f1f7f8]"
          key={t.name}
          onClick={() => apply(t)}
        >
          <span
            className={`size-[27px] flex-[0_0_27px] border-2 ${t.fill === "transparent" ? "bg-white bg-[linear-gradient(45deg,#dfe4e5_25%,transparent_25%),linear-gradient(-45deg,#dfe4e5_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#dfe4e5_75%),linear-gradient(-45deg,transparent_75%,#dfe4e5_75%)] bg-size-[8px_8px] bg-position-[0_0,0_4px,4px_-4px,-4px_0]" : ""}`}
            style={swatchStyle(t)}
          />
          <small className="text-[9px] leading-[1.2] text-[#60777e]">{t.name}</small>
        </button>
      ))}
    </div>
  );
}
export function ConnectorPanel({
  data,
  update,
  includeLabelColors = true,
  includeRouting = true,
}: {
  data: EdgeData;
  update: (p: Partial<EdgeData>) => void;
  includeLabelColors?: boolean;
  includeRouting?: boolean;
}) {
  return (
    <div className="grid min-w-0 scrollbar-none gap-[14px] overflow-x-hidden overflow-y-auto pb-2.5 [&::-webkit-scrollbar]:hidden">
      <div className="mt-[5px] flex items-center gap-[9px] pt-[11px] font-mono text-[11px] font-semibold tracking-[0.9px] text-[#58747d] uppercase">
        Label content
      </div>
      <Field label="Label">
        <textarea
          value={data.label ?? ""}
          placeholder="e.g. HTTPS / events"
          rows={3}
          onChange={(e) => update({ label: e.target.value })}
        />
      </Field>
      <div className="flex overflow-hidden rounded-control border border-line-2 [&_button]:flex-1 [&_button]:border-r [&_button]:border-line-2 [&_button]:px-1 [&_button]:py-[7px] [&_button]:text-[10px] [&_button]:text-[#7b9096] [&_button.active]:bg-[#eaf6f7] [&_button.active]:font-bold [&_button.active]:text-brand-2 [&_button:last-child]:border-r-0">
        <button type="button" className={!data.labelHtml ? "active" : ""} onClick={() => update({ labelHtml: false })}>
          Plain text
        </button>
        <button type="button" className={data.labelHtml ? "active" : ""} onClick={() => update({ labelHtml: true })}>
          HTML source
        </button>
      </div>
      <p className="mt-[-5px] mb-0 text-[10px] leading-[1.55] text-[#91a0a4]">
        Supports line breaks and sanitized HTML such as &lt;strong&gt;, &lt;em&gt;, lists, links and inline formatting.
      </p>
      <div className="mt-[5px] flex items-center gap-[9px] pt-[11px] font-mono text-[11px] font-semibold tracking-[0.9px] text-[#58747d] uppercase">
        Label typography
      </div>
      {includeLabelColors && (
        <div className="grid min-w-0 grid-cols-3 gap-[9px]">
          <Field label="Text color">
            <ColorPicker value={data.labelColor ?? "#42606b"} onChange={(color) => update({ labelColor: color })} />
          </Field>
          <Field label="Fill">
            <ColorPicker value={data.labelFill ?? "#FFFFFF"} onChange={(color) => update({ labelFill: color })} />
          </Field>
          <Field label="Border">
            <ColorPicker value={data.labelBorder ?? "#C9D9DD"} onChange={(color) => update({ labelBorder: color })} />
          </Field>
        </div>
      )}
      <div className="grid min-w-0 grid-cols-2 gap-[9px]">
        <Field label="Font size">
          <input
            type="number"
            min="8"
            max="48"
            value={data.labelFontSize ?? 10}
            onChange={(event) => update({ labelFontSize: Math.max(8, +event.target.value) })}
          />
        </Field>
        <Field label="Weight">
          <select
            value={data.labelFontWeight ?? 400}
            onChange={(event) => update({ labelFontWeight: +event.target.value })}
          >
            <option value="400">Regular</option>
            <option value="500">Medium</option>
            <option value="600">Semibold</option>
            <option value="700">Bold</option>
          </select>
        </Field>
      </div>
      <div className="grid min-w-0 grid-cols-2 gap-[9px]">
        <Field label="Padding">
          <input
            type="number"
            min="0"
            max="24"
            value={data.labelPadding ?? 3}
            onChange={(event) => update({ labelPadding: Math.max(0, +event.target.value) })}
          />
        </Field>
        <Field label="Radius">
          <input
            type="number"
            min="0"
            max="24"
            value={data.labelRadius ?? 0}
            onChange={(event) => update({ labelRadius: Math.max(0, +event.target.value) })}
          />
        </Field>
      </div>
      <div className="grid min-w-0 grid-cols-2 gap-[9px]">
        {includeLabelColors && (
          <Field label="Border width">
            <input
              type="number"
              min="0"
              max="6"
              step=".5"
              value={data.labelBorderWidth ?? 1}
              onChange={(event) => update({ labelBorderWidth: Math.max(0, +event.target.value) })}
            />
          </Field>
        )}
        <Field label="Font family">
          <FontPicker
            value={data.labelFontFamily ?? "Google Sans"}
            onChange={(labelFontFamily) => update({ labelFontFamily })}
          />
        </Field>
      </div>
      <Field label="Text alignment">
        <select
          value={data.labelAlign ?? "center"}
          onChange={(event) => {
            const labelAlign = event.target.value;
            if (isOption(labelAlign, "left", "center", "right")) {
              update({ labelAlign });
            }
          }}
        >
          <option value="left">Left</option>
          <option value="center">Center</option>
          <option value="right">Right</option>
        </select>
      </Field>
      {includeRouting && (
        <div className="mt-[5px] flex items-center gap-[9px] pt-[11px] font-mono text-[11px] font-semibold tracking-[0.9px] text-[#58747d] uppercase">
          Line behavior
        </div>
      )}
      {includeRouting && (
        <div className="flex overflow-hidden rounded-control border border-line-2 [&_button]:flex-1 [&_button]:border-r [&_button]:border-line-2 [&_button]:px-1 [&_button]:py-[7px] [&_button]:text-[10px] [&_button]:text-[#7b9096] [&_button.active]:bg-[#eaf6f7] [&_button.active]:font-bold [&_button.active]:text-brand-2 [&_button:last-child]:border-r-0">
          <button
            type="button"
            className={(data.labelDirection ?? "horizontal") === "horizontal" ? "active" : ""}
            onClick={() => update({ labelDirection: "horizontal" })}
          >
            Horizontal
          </button>
          <button
            type="button"
            className={data.labelDirection === "along" ? "active" : ""}
            onClick={() => update({ labelDirection: "along" })}
          >
            Along line
          </button>
          <button
            type="button"
            className={data.labelDirection === "vertical" ? "active" : ""}
            onClick={() => update({ labelDirection: "vertical" })}
          >
            Vertical
          </button>
        </div>
      )}
      {includeRouting && (
        <div className="mt-[5px] flex items-center gap-[9px] pt-[11px] font-mono text-[11px] font-semibold tracking-[0.9px] text-[#58747d] uppercase">
          Arrowhead
        </div>
      )}
      {includeRouting && (
        <div className="flex overflow-hidden rounded-control border border-line-2 [&_button]:flex-1 [&_button]:border-r [&_button]:border-line-2 [&_button]:px-1 [&_button]:py-[7px] [&_button]:text-[10px] [&_button]:text-[#7b9096] [&_button.active]:bg-[#eaf6f7] [&_button.active]:font-bold [&_button.active]:text-brand-2 [&_button:last-child]:border-r-0">
          <button
            type="button"
            className={data.arrow === "none" ? "active" : ""}
            onClick={() => update({ arrow: "none" })}
          >
            Plain
          </button>
          <button
            type="button"
            className={data.arrow === "single" ? "active" : ""}
            onClick={() => update({ arrow: "single" })}
          >
            Single
          </button>
          <button
            type="button"
            className={data.arrow === "double" ? "active" : ""}
            onClick={() => update({ arrow: "double" })}
          >
            Double
          </button>
        </div>
      )}
      {includeRouting && (
        <div className="mt-[5px] flex items-center gap-[9px] pt-[11px] font-mono text-[11px] font-semibold tracking-[0.9px] text-[#58747d] uppercase">
          Route
        </div>
      )}
      {includeRouting && (
        <div className="flex overflow-hidden rounded-control border border-line-2 [&_button]:flex-1 [&_button]:border-r [&_button]:border-line-2 [&_button]:px-1 [&_button]:py-[7px] [&_button]:text-[10px] [&_button]:text-[#7b9096] [&_button.active]:bg-[#eaf6f7] [&_button.active]:font-bold [&_button.active]:text-brand-2 [&_button:last-child]:border-r-0">
          <button
            type="button"
            className={data.route === "straight" ? "active" : ""}
            onClick={() => update({ route: "straight" })}
          >
            Straight
          </button>
          <button
            type="button"
            className={data.route === "orthogonal" ? "active" : ""}
            onClick={() => update({ route: "orthogonal" })}
          >
            Elbow
          </button>
          <button
            type="button"
            className={data.route === "free" ? "active" : ""}
            onClick={() => update({ route: "free" })}
          >
            Free
          </button>
        </div>
      )}
      <div className="grid min-w-0 grid-cols-3 gap-[9px]">
        <Field label="Line">
          <ColorPicker value={data.stroke} onChange={(color) => update({ stroke: color })} />
        </Field>
        <Field label="Width">
          <input
            type="number"
            min=".5"
            max="8"
            step=".5"
            value={data.width}
            onChange={(e) => update({ width: +e.target.value })}
          />
        </Field>
      </div>
      <Field label="Stroke">
        <select
          value={data.dashed ? "dashed" : "solid"}
          onChange={(e) => update({ dashed: e.target.value === "dashed" })}
        >
          <option value="solid">Solid</option>
          <option value="dashed">Dashed</option>
        </select>
      </Field>
      {data.dashed && (
        <div className="grid min-w-0 grid-cols-2 gap-[9px]">
          <Field label="Dash length">
            <input type="number" value={data.dash} onChange={(e) => update({ dash: +e.target.value })} />
          </Field>
          <Field label="Gap">
            <input type="number" value={data.gap} onChange={(e) => update({ gap: +e.target.value })} />
          </Field>
        </div>
      )}
    </div>
  );
}

function cleanLabel(value?: string) {
  return (value ?? "")
    .replaceAll(/<[^>]+>/g, "")
    .replaceAll(/\s+/g, " ")
    .trim();
}

export function LayerView({
  nodes,
  edges,
  selectedIds,
  select,
  moveToFrame,
}: {
  nodes: Array<Node<NodeData>>;
  edges: Array<Edge<EdgeData>>;
  selectedIds: Set<string>;
  select: (id: string, options: { toggle: boolean; range: boolean; order: Array<string> }) => void;
  moveToFrame: (nodeId: string, frameId?: string) => void;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [canvasExpanded, setCanvasExpanded] = useState(true);
  const roots = nodes
    .filter((node) => !node.parentId)
    .slice()
    .reverse();
  const nodeName = (id: string) => cleanLabel(nodes.find((node) => node.id === id)?.data.label) || id;
  const visibleOrder = () => {
    const order: Array<string> = [];
    const walk = (node: Node<NodeData>) => {
      order.push(node.id);
      const children = nodes
        .filter((child) => child.parentId === node.id)
        .slice()
        .reverse();
      if (children.length && expanded[node.id] !== false) {
        children.forEach(walk);
      }
    };
    if (canvasExpanded) {
      nodes
        .filter((node) => !node.parentId)
        .slice()
        .reverse()
        .forEach(walk);
    }
    return order;
  };
  const selectRow = (event: Pick<ReactMouseEvent, "ctrlKey" | "metaKey" | "shiftKey">, id: string) => {
    select(id, { toggle: event.ctrlKey || event.metaKey, range: event.shiftKey, order: visibleOrder() });
  };
  const renderLayer = (node: Node<NodeData>): ReactNode => {
    const children = nodes
      .filter((child) => child.parentId === node.id)
      .slice()
      .reverse();
    const isExpanded = expanded[node.id] !== false;
    const Icon = layerShapeIcons[node.data.kind];
    const label = cleanLabel(node.data.label) || (node.data.kind === "line" ? "Line" : "Untitled");
    return (
      <div className="relative" key={node.id}>
        <div
          role="treeitem"
          tabIndex={0}
          className={`relative flex w-full items-center gap-[7px] rounded-[4px] px-1 py-1.5 pr-2 text-left text-[10px] text-[#5f747b] hover:bg-brand-soft hover:text-brand-2 [&_small]:ml-auto [&_small]:flex-[0_0_auto] [&_small]:font-mono [&_small]:text-[8px] [&_small]:tracking-[0.2px] [&_small]:text-[#a2afb2] [&.active]:bg-brand-soft [&.active]:text-brand-2 ${selectedIds.has(node.id) ? "active" : ""}`}
          title={label}
          draggable
          aria-level={1}
          aria-selected={selectedIds.has(node.id)}
          aria-expanded={children.length ? isExpanded : undefined}
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("application/archboard-layer", node.id);
            event.dataTransfer.setData("text/plain", node.id);
          }}
          onDragOver={(event) => {
            if (node.data.kind === "container") {
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
            }
          }}
          onDrop={(event) => {
            event.preventDefault();
            event.stopPropagation();
            const nodeId =
              event.dataTransfer.getData("application/archboard-layer") || event.dataTransfer.getData("text/plain");
            if (nodeId && nodeId !== node.id && node.data.kind === "container") {
              moveToFrame(nodeId, node.id);
            }
          }}
          onClick={(event) => selectRow(event, node.id)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              selectRow(event, node.id);
            }
            if (event.key === "ArrowRight" && children.length && !isExpanded) {
              setExpanded((current) => ({ ...current, [node.id]: true }));
            }
            if (event.key === "ArrowLeft" && children.length && isExpanded) {
              setExpanded((current) => ({ ...current, [node.id]: false }));
            }
          }}
        >
          {children.length > 0 ? (
            <button
              type="button"
              className="inline-flex h-4 w-3 flex-[0_0_12px] cursor-pointer items-center justify-center text-[#8ca1a6] empty:invisible empty:cursor-default"
              aria-label={`${isExpanded ? "Collapse" : "Expand"} ${label}`}
              onClick={(event) => {
                event.stopPropagation();
                setExpanded((current) => ({ ...current, [node.id]: current[node.id] === false }));
              }}
            >
              {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            </button>
          ) : (
            <span
              className="inline-flex h-4 w-3 flex-[0_0_12px] cursor-pointer items-center justify-center text-[#8ca1a6] empty:invisible empty:cursor-default"
              aria-hidden="true"
            />
          )}
          <span
            className={`inline-flex size-[18px] flex-[0_0_18px] items-center justify-center rounded-[4px] bg-[#f1f7f8] text-[#5d8b95] [&_svg]:block ${layerKindClasses[node.data.kind] ?? ""}`}
          >
            <Icon size={13} strokeWidth={2.1} />
          </span>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          <small>{node.data.kind === "container" ? "FRAME" : node.data.kind.toUpperCase()}</small>
        </div>
        {children.length > 0 && isExpanded && (
          <div className="relative ml-4 border-l border-[#d7e4e6] pl-2 [&>div>div:first-child::before]:absolute [&>div>div:first-child::before]:top-1/2 [&>div>div:first-child::before]:-left-2 [&>div>div:first-child::before]:w-2 [&>div>div:first-child::before]:border-t [&>div>div:first-child::before]:border-[#d7e4e6] [&>div>div:first-child::before]:content-['']">
            {children.map(renderLayer)}
          </div>
        )}
      </div>
    );
  };
  return (
    <div className="size-full overflow-hidden border-0 bg-transparent shadow-none" role="tree" aria-label="Layers">
      <button
        className="my-0 mr-0 mb-2 cursor-pointer border border-dashed border-[#c7d8db] px-2 py-[7px] font-mono text-[10px] tracking-[0.5px] text-[#7c9298] uppercase hover:border-[#80b8c2] hover:bg-brand-soft hover:text-brand-2"
        type="button"
        aria-expanded={canvasExpanded}
        onClick={() => setCanvasExpanded((value) => !value)}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const nodeId = event.dataTransfer.getData("application/archboard-layer");
          if (nodeId) {
            moveToFrame(nodeId);
          }
        }}
      >
        <span className="inline-flex h-4 w-3 flex-[0_0_12px] cursor-pointer items-center justify-center text-[#8ca1a6] empty:invisible empty:cursor-default">
          {roots.length ? canvasExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} /> : null}
        </span>
        <span className="inline-flex size-[18px] flex-[0_0_18px] items-center justify-center rounded-[4px] bg-[#f1f5f9] text-[#64748b] [&_svg]:block">
          <Group size={13} strokeWidth={2.1} />
        </span>
        <span className="min-w-0 flex-1 truncate">Canvas</span>
        <small>{roots.length}</small>
      </button>
      {canvasExpanded && (
        <div className="relative ml-4 h-[calc(100%-43px)] scrollbar-none overflow-y-auto border-l border-[#d7e4e6] py-[3px] pr-0 pl-2 [&::-webkit-scrollbar]:hidden [&>div>div:first-child::before]:absolute [&>div>div:first-child::before]:top-1/2 [&>div>div:first-child::before]:-left-2 [&>div>div:first-child::before]:w-2 [&>div>div:first-child::before]:border-t [&>div>div:first-child::before]:border-[#d7e4e6] [&>div>div:first-child::before]:content-['']">
          {roots.map(renderLayer)}
          {edges.length > 0 && (
            <div className="relative mt-[5px] border-t border-[#e3eaeb] pt-[5px]">
              <div className="flex w-full cursor-default items-center gap-[7px] rounded-[4px] px-1 py-1.5 pr-2 text-left text-[10px] text-[#5f747b] hover:bg-transparent hover:text-[#5f747b]">
                <span className="inline-flex h-4 w-3 flex-[0_0_12px] cursor-pointer items-center justify-center text-[#8ca1a6] empty:invisible empty:cursor-default" />
                <span className="inline-flex size-[18px] flex-[0_0_18px] items-center justify-center rounded-[4px] bg-[#fff7ed] text-[#ea580c] [&_svg]:block">
                  <Waypoints size={13} strokeWidth={2.1} />
                </span>
                <span className="min-w-0 flex-1 truncate">Connectors</span>
                <small>{edges.length}</small>
              </div>
              <div className="relative ml-4 border-l border-[#d7e4e6] pl-2 [&>div>div:first-child::before]:absolute [&>div>div:first-child::before]:top-1/2 [&>div>div:first-child::before]:-left-2 [&>div>div:first-child::before]:w-2 [&>div>div:first-child::before]:border-t [&>div>div:first-child::before]:border-[#d7e4e6] [&>div>div:first-child::before]:content-['']">
                {edges
                  .slice()
                  .reverse()
                  .map((edge) => {
                    const label = cleanLabel(edge.data?.label) || `${nodeName(edge.source)} → ${nodeName(edge.target)}`;
                    return (
                      <button
                        key={edge.id}
                        className={`relative flex w-full items-center gap-[7px] rounded-[4px] px-1 py-1.5 pr-2 text-left text-[10px] text-[#5f747b] hover:bg-brand-soft hover:text-brand-2 [&_small]:ml-auto [&_small]:flex-[0_0_auto] [&_small]:font-mono [&_small]:text-[8px] [&_small]:tracking-[0.2px] [&_small]:text-[#a2afb2] [&.active]:bg-brand-soft [&.active]:text-brand-2 ${selectedIds.has(edge.id) ? "active" : ""}`}
                        type="button"
                        title={label}
                        onClick={(event) => selectRow(event, edge.id)}
                      >
                        <span className="inline-flex h-4 w-3 flex-[0_0_12px] cursor-pointer items-center justify-center text-[#8ca1a6] empty:invisible empty:cursor-default" />
                        <span className="inline-flex size-[18px] flex-[0_0_18px] items-center justify-center rounded-[4px] bg-[#fff7ed] text-[#ea580c] [&_svg]:block">
                          <Waypoints size={13} strokeWidth={2.1} />
                        </span>
                        <span className="min-w-0 flex-1 truncate">{label}</span>
                        <small>CONNECTOR</small>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
          {!roots.length && !edges.length && (
            <div className="px-0 py-2.5 pr-2 text-[10px] text-[#94a4a8]">No layers yet</div>
          )}
        </div>
      )}
    </div>
  );
}
