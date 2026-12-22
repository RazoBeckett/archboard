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
  Settings2,
  Upload,
  Waypoints,
  X,
} from "lucide-react";
import type { CSSProperties, MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { lazy, memo, Suspense, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { z } from "zod";

import { Button } from "../../components/ui/Button";
import { Checkbox } from "../../components/ui/Checkbox";
import { ColorPicker } from "../../components/ui/ColorPicker";
import { Eyebrow } from "../../components/ui/Eyebrow";
import { Heading } from "../../components/ui/Heading";
import { Segmented } from "../../components/ui/Segmented";
import { Select } from "../../components/ui/Select";
import { Slider } from "../../components/ui/Slider";
import { Text } from "../../components/ui/Text";
import { Textarea } from "../../components/ui/Textarea";
import { isError } from "../../lib/validation";
import { connectionPointCount, connectionPointOptions } from "../diagram/dataSchemas";
import { ColorGradientPicker, gradientValues } from "./ColorGradientPicker";
import { Field, SectionLabel } from "./InspectorField";
export { ColorGradientPicker } from "./ColorGradientPicker";
export { Field } from "./InspectorField";
export { ThemePanel } from "./ThemePanel";
import { layerShapeIcons } from "../diagram/diagramShapes";
import { IMAGE_UPLOAD_PLACEHOLDER_URL, isOption, useInitialFocus } from "../diagram/editorModel";
import { imageUploadFromFile } from "../diagram/imageUpload";
import { DEFAULT_LABEL_APPEARANCE } from "../diagram/labelShapes";
import type { EdgeData, NodeData } from "../diagram/types";
import { useRenderedTheme } from "../themes/renderedColors";
import { FontPicker } from "./FontPicker";
import type { StoreIcon } from "./iconStore";
import { iconCategories, iconManifest, inferIconCategory } from "./iconStore";
import { LabelShapeConfiguration } from "./LabelShapeConfiguration";

const cleanLabel = (value?: string) =>
  (value ?? "")
    .replaceAll(/<[^>]+>/g, "")
    .replaceAll(/\s+/g, " ")
    .trim();

const MonacoEditor = lazy(() => import("@monaco-editor/react"));

type FontWeightOption = { label: string; value: number };

function TypographyPicker({
  fontFamily,
  onFontFamilyChange,
  size,
  onSizeChange,
  sizeLabel = "Size",
  sizeMin,
  sizeMax,
  weight,
  weightOptions,
  onWeightChange,
}: {
  fontFamily: string;
  onFontFamilyChange: (value: string) => void;
  size: number;
  onSizeChange: (value: number) => void;
  sizeLabel?: string;
  sizeMin?: number;
  sizeMax?: number;
  weight: number;
  weightOptions: ReadonlyArray<FontWeightOption>;
  onWeightChange: (value: number) => void;
}) {
  return (
    <div className="grid [min-width:0] gap-3.5">
      <Field label="Font family">
        <FontPicker value={fontFamily} onChange={onFontFamilyChange} />
      </Field>
      <div className="grid [min-width:0] [grid-template-columns:1fr_1fr] gap-ui-9">
        <Field label={sizeLabel}>
          <Text
            type="number"
            {...(sizeMin === undefined ? {} : { min: sizeMin })}
            {...(sizeMax === undefined ? {} : { max: sizeMax })}
            value={size}
            onChange={(event) => onSizeChange(+event.target.value)}
          />
        </Field>
        <Field label="Weight">
          <Select value={weight} onChange={(event) => onWeightChange(+event.target.value)}>
            {weightOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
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
  const renderedTheme = useRenderedTheme();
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
  return createPortal(
    <div
      ref={backdropRef}
      className="fixed [inset:0] [z-index:300] grid [place-items:center] p-6 [background:rgb(18_39_46_/_48%)]"
    >
      <section
        className="flex [height:min(760px,_88vh)] [min-height:0] [width:min(1180px,_100%)] flex-col overflow-hidden [border-radius:var(--ui-radius)] [box-shadow:0_24px_80px_rgb(15_48_58_/_28%)] [background:#fff] [border:1px_solid_var(--color-ui-teal-360)] dark:border-(--border-subtle) dark:bg-(--surface-panel) dark:text-(--text-primary)"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="flex items-start justify-between gap-4 [padding:18px_22px_14px] [border-bottom:1px_solid_var(--color-ui-teal-320)] dark:border-(--border-subtle) [&_h2]:m-[4px_0_0] [&_h2]:text-ui-20">
          <div>
            <Eyebrow>Expanded editor</Eyebrow>
            <Heading id={titleId}>{html ? "HTML source" : "Text content"}</Heading>
          </div>
          <Button type="button" variant="quiet" size="compact" onClick={onClose}>
            <X size={16} /> Close
          </Button>
        </header>
        <div className="[min-height:0] flex-1 overflow-hidden [background:var(--color-ui-teal-20)]">
          {html ? (
            <Suspense
              fallback={
                <div className="grid [height:100%] [place-items:center] text-ui-13 [color:#6c858c]">
                  Loading code editor…
                </div>
              }
            >
              <MonacoEditor
                height="100%"
                language="html"
                theme={renderedTheme === "dark" ? "vs-dark" : "light"}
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
              className="box-border h-full w-full resize-none bg-ui-teal-20 p-[18px_22px] text-[#244650] [outline:0] [border:0] [font:var(--text-ui-14)_/_1.6_'Google_Sans',_sans-serif] dark:bg-(--surface-control) dark:text-(--text-primary)"
              value={value}
              onChange={(event) => onChange(event.target.value)}
              aria-label="Expanded text content"
            />
          )}
        </div>
        <footer className="flex justify-end gap-2 [padding:12px_22px] [border-top:1px_solid_var(--color-ui-teal-320)] dark:border-(--border-subtle)">
          <Button type="button" variant="quiet" size="compact" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" variant="primary" size="compact" onClick={onApply}>
            Apply content
          </Button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
export const TextPanel = memo(function TextPanel({ data, update }: { data: NodeData; update: NodeUpdate }) {
  const [html, setHtml] = useState(data.html);
  const [storeOpen, setStoreOpen] = useState(false);
  const [expandedOpen, setExpandedOpen] = useState(false);
  const [expandedDraft, setExpandedDraft] = useState("");
  const [uploadError, setUploadError] = useState("");
  const uploadInput = useRef<HTMLInputElement>(null);
  const contentFormatControl = (
    <>
      <SectionLabel subtle={data.kind === "image"}>Content Format</SectionLabel>
      <Segmented label="Content format">
        <button
          type="button"
          className={!html ? "active" : ""}
          onClick={() => {
            setHtml(false);
            update(data.kind === "line" ? { html: false, lineLabelHtml: false } : { html: false });
          }}
        >
          Text
        </button>
        <button
          type="button"
          className={html ? "active" : ""}
          onClick={() => {
            setHtml(true);
            update(data.kind === "line" ? { html: true, lineLabelHtml: true } : { html: true });
          }}
        >
          HTML source
        </button>
      </Segmented>
    </>
  );
  const uploadImage = async (file: File) => {
    setUploadError("");
    const result = await imageUploadFromFile(file);
    if (!result.ok) {
      setUploadError(result.error);
      return;
    }
    update(result.image, ["imageAssetSource"]);
  };
  return (
    <div className="inspector-content grid [min-width:0] [scrollbar-width:none] gap-3.5 [overflow-x:hidden] [overflow-y:auto] pb-2.5 [&::-webkit-scrollbar]:hidden [&>*]:min-w-0 [.inspector-scroll_&]:overflow-visible [.inspector-scroll_&]:pb-0">
      {data.kind !== "image" && contentFormatControl}
      {data.kind === "image" && (
        <>
          <SectionLabel>Content</SectionLabel>
          <Field label="Image URL">
            <Text
              type="url"
              value={
                data.imageSource === "upload" ||
                data.imageSource === "store" ||
                data.imageUrl === IMAGE_UPLOAD_PLACEHOLDER_URL
                  ? ""
                  : (data.imageUrl ?? "")
              }
              placeholder="https://example.com/image.png"
              onChange={(event) => update({ imageUrl: event.target.value, imageSource: "url" }, imageAssetKeys)}
            />
          </Field>
          <div className="grid grid-cols-[repeat(auto-fit,_minmax(min(100%,_160px),_1fr))] gap-2">
            <label className="[.inspector-content_&]:box-border [.inspector-content_&]:flex [.inspector-content_&]:min-h-10 [.inspector-content_&]:w-full [.inspector-content_&]:min-w-0 [.inspector-content_&]:cursor-pointer [.inspector-content_&]:items-center [.inspector-content_&]:justify-center [.inspector-content_&]:gap-2 [.inspector-content_&]:rounded-(--ui-radius) [.inspector-content_&]:bg-ui-teal-120 [.inspector-content_&]:p-[9px_10px] [.inspector-content_&]:text-center [.inspector-content_&]:[font-family:inherit] [.inspector-content_&]:text-ui-11 [.inspector-content_&]:leading-[1.2] [.inspector-content_&]:[font-weight:650] [.inspector-content_&]:whitespace-nowrap [.inspector-content_&]:text-ui-teal-880 [.inspector-content_&]:[border:1px_solid_var(--color-ui-teal-520)] [.inspector-content_&]:[transition:var(--control-transition)] dark:[.inspector-content_&]:border-ui-teal-810 dark:[.inspector-content_&]:bg-ui-teal-950 dark:[.inspector-content_&]:text-ui-teal-480 [.inspector-content_&_svg]:[flex:0_0_auto] [.inspector-content_&:hover]:border-[#83bdc6] [.inspector-content_&:hover]:bg-ui-teal-220 dark:[.inspector-content_&:hover]:border-[#56818a] dark:[.inspector-content_&:hover]:bg-[#2b5159]">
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
            <Button type="button" variant="secondary" size="compact" onClick={() => setStoreOpen(true)}>
              <Grid3X3 size={14} /> Browse from Store
            </Button>
          </div>
          {data.imageUrl && data.imageUrl !== IMAGE_UPLOAD_PLACEHOLDER_URL && (
            <div className="flex [min-width:0] items-center gap-2 [border-radius:var(--ui-radius)] [padding:7px] [background:var(--color-ui-blue-20)] [border:1px_solid_var(--color-ui-teal-320)] [&_img]:h-7.5 [&_img]:w-7.5 [&_img]:[flex:0_0_30px] [&_img]:rounded-(--ui-radius) [&_img]:bg-white [&_img]:[object-fit:contain] [&_span]:flex-1 [&_span]:overflow-hidden [&_span]:text-ui-10 [&_span]:text-ellipsis [&_span]:whitespace-nowrap [&_span]:text-ui-slate-230">
              <img src={data.imageUrl} alt={data.imageAssetName ?? "Selected image"} />
              <span>{data.imageAssetName ?? (data.imageSource === "store" ? "Store icon" : "Remote image")}</span>
              <Button
                variant="destructive"
                size="compact"
                type="button"
                onClick={() => update({ imageUrl: "", imageSource: "url" }, imageAssetKeys)}
              >
                Remove
              </Button>
            </div>
          )}
          {uploadError && <p className="[margin:-7px_0_0] text-ui-10 text-ui-rose-80">{uploadError}</p>}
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
          <div className="grid [min-width:0] [grid-template-columns:1fr_1fr] gap-ui-9">
            <Field label="Image position">
              <Select
                value={data.imagePosition ?? "center"}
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
              </Select>
            </Field>
            <Field label="Image fit">
              <Select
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
              </Select>
            </Field>
          </div>
          <div className="grid [min-width:0] [grid-template-columns:1fr_1fr] gap-ui-9">
            <Field label="Image size">
              <Slider
                min="15"
                max="100"
                value={data.imageSize ?? 100}
                onChange={(event) => update({ imageSize: +event.target.value })}
              />
              <b>{data.imageSize ?? 100}%</b>
            </Field>
            <Field label="Image opacity">
              <Slider
                min="0"
                max="100"
                value={data.imageOpacity ?? 100}
                onChange={(event) => update({ imageOpacity: +event.target.value })}
              />
              <b>{data.imageOpacity ?? 100}%</b>
            </Field>
          </div>
          <Field label="Image corner radius">
            <Text
              type="number"
              min="0"
              max="48"
              value={data.imageRadius ?? 4}
              onChange={(event) => update({ imageRadius: Math.max(0, +event.target.value) })}
            />
          </Field>
        </>
      )}
      {data.kind !== "image" && <SectionLabel>Content</SectionLabel>}
      {data.kind === "image" && contentFormatControl}
      <Field label="Content">
        <Textarea value={data.label} onChange={(e) => update({ label: e.target.value })} rows={6} />
      </Field>
      <div className="grid">
        <Button
          type="button"
          variant="ghost"
          size="small"
          onClick={() => {
            setExpandedDraft(data.label);
            setExpandedOpen(true);
          }}
        >
          <Maximize2 size={14} /> Expand editor
        </Button>
      </div>
      <p className="helper [margin:-5px_0_0] text-ui-10 [line-height:1.55] text-ui-slate-90 dark:text-(--text-secondary) [.import-dialog>&]:m-[14px_0] [.live-share-panel>&]:m-[0_0_13px] [.share-panel>&]:m-[5px_0_0]">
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
      <SectionLabel>Typography</SectionLabel>
      <TypographyPicker
        fontFamily={data.fontFamily}
        onFontFamilyChange={(fontFamily) => update({ fontFamily })}
        size={data.fontSize}
        onSizeChange={(fontSize) => update({ fontSize })}
        weight={data.fontWeight}
        weightOptions={[
          { value: 400, label: "Regular" },
          { value: 600, label: "Semibold" },
          { value: 700, label: "Bold" },
        ]}
        onWeightChange={(fontWeight) => update({ fontWeight })}
      />
      <SectionLabel>Alignment</SectionLabel>
      <Segmented size="icon" label="Horizontal alignment">
        <button
          type="button"
          className={data.align === "left" ? "active" : ""}
          onClick={() => update({ align: "left" })}
          aria-label="Align left"
        >
          <AlignLeft size={16} />
        </button>
        <button
          type="button"
          className={data.align === "center" ? "active" : ""}
          onClick={() => update({ align: "center" })}
          aria-label="Align center"
        >
          <AlignCenter size={16} />
        </button>
        <button
          type="button"
          className={data.align === "right" ? "active" : ""}
          onClick={() => update({ align: "right" })}
          aria-label="Align right"
        >
          <AlignRight size={16} />
        </button>
      </Segmented>
      <Segmented size="icon" label="Vertical alignment">
        <button
          type="button"
          className={data.vertical === "top" ? "active" : ""}
          onClick={() => update({ vertical: "top" })}
          aria-label="Align top"
        >
          <AlignVerticalJustifyStart size={16} />
        </button>
        <button
          type="button"
          className={data.vertical === "center" ? "active" : ""}
          onClick={() => update({ vertical: "center" })}
          aria-label="Align middle"
        >
          <AlignVerticalJustifyCenter size={16} />
        </button>
        <button
          type="button"
          className={data.vertical === "bottom" ? "active" : ""}
          onClick={() => update({ vertical: "bottom" })}
          aria-label="Align bottom"
        >
          <AlignVerticalJustifyEnd size={16} />
        </button>
      </Segmented>
    </div>
  );
});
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
      className={`flex [min-width:0] flex-col items-start gap-ui-5 [border-radius:var(--ui-radius)] p-2.5 text-left [border:1px_solid_#e0eaec] hover:border-ui-teal-630 hover:[box-shadow:0_0_0_1px_var(--color-ui-teal-520)] hover:[background:var(--color-ui-teal-90)] [&_small]:w-full [&_small]:overflow-hidden [&_small]:text-ui-9 [&_small]:text-ellipsis [&_small]:whitespace-nowrap [&_small]:text-ui-slate-90 [&_strong]:w-full [&_strong]:overflow-hidden [&_strong]:text-ui-11 [&_strong]:text-ellipsis [&_strong]:whitespace-nowrap [&_strong]:text-[#35545e] [&.selected]:border-ui-teal-630 [&.selected]:bg-ui-teal-90 [&.selected]:shadow-[0_0_0_1px_var(--color-ui-teal-520)] ${selected ? "selected" : ""}`}
      onClick={() => onSelect(icon)}
    >
      <span className="grid [height:58px] [width:100%] [place-items:center] [border-radius:var(--ui-radius)] [background:var(--color-ui-teal-10)] [border:1px_solid_var(--color-ui-teal-180)] [&_b]:text-ui-teal-880 [&_b]:[font:700_14px_'Google_Sans',_monospace] [&_img]:h-9.5 [&_img]:w-9.5 [&_img]:[object-fit:contain]">
        {failed ? (
          <b>{icon.name.slice(0, 2).toUpperCase()}</b>
        ) : svg ? (
          <img src={svg} alt="" />
        ) : (
          <span className="[height:22px] [width:22px] [animation:icon-store-spin_0.7s_linear_infinite] [border-radius:50%] [border-top-color:#2d8798] [border:2px_solid_#d8e7e9]" />
        )}
      </span>
      <strong>{icon.name}</strong>
      <small>{icon.category}</small>
    </button>
  );
}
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
  const [remoteIcons, setRemoteIcons] = useState<Array<StoreIcon>>([]);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [remoteError, setRemoteError] = useState("");
  const [assetSvgs, setAssetSvgs] = useState<Record<string, string>>({});
  const [assetFailures, setAssetFailures] = useState<Array<string>>([]);
  const [previousQuery, setPreviousQuery] = useState(query);
  if (previousQuery !== query) {
    setPreviousQuery(query);
    if (query.trim().length < 2) {
      setRemoteIcons([]);
      setRemoteError("");
      setRemoteLoading(false);
    }
  }
  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setRemoteLoading(true);
      setRemoteError("");
      fetch(`https://api.iconify.design/search?query=${encodeURIComponent(term)}&limit=64`, {
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok) {
            throw new Error("Icon search failed");
          }
          return z.object({ icons: z.array(z.string()).optional() }).parse(await response.json());
        })
        .then((result) =>
          setRemoteIcons(
            (result.icons ?? []).map((id) => {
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
          ),
        )
        .catch((error: unknown) => {
          if (!isError(error) || error.name !== "AbortError") {
            setRemoteIcons([]);
            setRemoteError("Store search is unavailable. Try again or use the curated results.");
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setRemoteLoading(false);
          }
        });
    }, 260);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);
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
        const data = z
          .object({
            prefix: z.string().optional(),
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
          })
          .parse(await response.json());
        return icons.map((icon) => {
          const name = icon.id.slice("iconify:".length).split(":").slice(1).join(":");
          const item = data.icons?.[name];
          if (!item) {
            throw new Error(`Missing icon ${name}`);
          }
          const width = item.width ?? data.width ?? 24;
          const height = item.height ?? data.height ?? 24;
          const left = item.left ?? 0;
          const top = item.top ?? 0;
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
  return createPortal(
    <div className="fixed [inset:0] [z-index:210] grid [place-items:center] p-7 [background:rgb(18_39_46_/_38%)]">
      <section
        className="flex [max-height:min(720px,_90vh)] [width:min(820px,_100%)] flex-col overflow-hidden [border-radius:var(--ui-radius)] [box-shadow:0_22px_70px_rgb(15_48_58_/_24%)] [background:#fff] [border:1px_solid_var(--color-ui-teal-360)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="icon-store-title"
      >
        <header className="flex justify-between gap-5 [padding:22px_24px_16px] [border-bottom:1px_solid_var(--color-ui-teal-210)] [&_h2]:m-[6px_0_5px] [&_h2]:text-ui-20 [&_h2]:tracking-[-0.5px] [&_h2]:text-(--text-primary) [&_p]:m-0 [&_p]:text-ui-11 [&_p]:text-[#81959b]">
          <div>
            <Eyebrow>Asset library</Eyebrow>
            <Heading id="icon-store-title">Browse from Store</Heading>
            <p>Real logos loaded on demand from Simple Icons, SVG Logos, and Iconify.</p>
          </div>
          <Button type="button" variant="quiet" onClick={onClose} title="Close">
            <X size={17} />
          </Button>
        </header>
        <div className="grid gap-3 [padding:14px_24px_10px] [&>input]:w-full [&>input]:rounded-(--ui-radius) [&>input]:bg-ui-teal-10 [&>input]:p-[10px_11px] [&>input]:text-ui-12 [&>input]:text-ui-blue-140 [&>input]:outline-none [&>input]:[border:1px_solid_#c4d9dc] [&>input:focus]:border-[#64aabd] [&>input:focus]:shadow-[0_0_0_2px_#e5f4f6]">
          <Text
            ref={searchInputRef}
            type="search"
            value={query}
            placeholder="Search Python, Render, PostgreSQL..."
            onChange={(event) => {
              setQuery(event.target.value);
              setVisibleCount(24);
            }}
          />
          <div className="flex [scrollbar-width:none] gap-ui-5 [overflow-x:auto] [padding-bottom:3px] [&_button]:[flex:0_0_auto] [&_button]:rounded-(--ui-radius) [&_button]:p-[6px_8px] [&_button]:text-ui-10 [&_button]:text-[#72878d] [&_button]:[border:1px_solid_#d5e1e3] [&_button.active]:border-ui-teal-540 [&_button.active]:bg-ui-teal-120 [&_button.active]:text-ui-teal-880 [&_button:hover]:border-ui-teal-540 [&_button:hover]:bg-ui-teal-120 [&_button:hover]:text-ui-teal-880 [&::-webkit-scrollbar]:hidden">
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
        <div className="flex justify-between p-[0_24px_10px] text-ui-slate-90 [font:var(--text-ui-10)_'Google_Sans',_monospace]">
          <span>{filtered.length} matching icons</span>
          <span>Showing {visible.length}</span>
        </div>
        {remoteLoading && (
          <div className="icon-store-status [margin:0_24px_10px] [border-radius:var(--ui-radius)] [padding:8px_10px] text-ui-10 text-ui-teal-880 [background:var(--color-ui-teal-120)] [border:1px_solid_var(--color-ui-teal-460)]">
            Searching the full Iconify catalog...
          </div>
        )}
        {remoteError && (
          <div className="icon-store-status error [margin:0_24px_10px] [border-radius:var(--ui-radius)] [padding:8px_10px] text-ui-10 text-ui-teal-880 [background:var(--color-ui-teal-120)] [border:1px_solid_var(--color-ui-teal-460)] [.assistant-tool-result&]:text-ui-rose-100 [.icon-store-status&]:border-ui-rose-60 [.icon-store-status&]:bg-ui-rose-10 [.icon-store-status&]:text-ui-rose-90">
            {remoteError}
          </div>
        )}
        {visible.length ? (
          <div className="grid [grid-template-columns:repeat(auto-fill,_minmax(118px,_1fr))] gap-2 [overflow-y:auto] [padding:0_24px_18px]">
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
            <div className="grid [min-height:230px] [place-items:center] gap-2 text-ui-slate-90 [&_span]:text-ui-11 [&_strong]:text-ui-13 [&_strong]:text-ui-blue-90">
              <Grid3X3 size={22} />
              <strong>No icons found</strong>
              <span>Try another name or category.</span>
            </div>
          )
        )}
        {visible.length < filtered.length && (
          <Button type="button" variant="secondary" onClick={() => setVisibleCount((count) => count + 24)}>
            Load more icons
          </Button>
        )}
      </section>
    </div>,
    document.body,
  );
}
export const AppearancePanel = memo(function AppearancePanel({
  data,
  update,
  arrange,
}: {
  data: NodeData;
  update: NodeUpdate;
  arrange: () => void;
}) {
  const hasFillGradient = data.kind !== "text" && gradientValues(data.fill) !== null;

  return (
    <div className="inspector-content grid [min-width:0] [scrollbar-width:none] gap-3.5 [overflow-x:hidden] [overflow-y:auto] pb-2.5 [&::-webkit-scrollbar]:hidden [&>*]:min-w-0 [.inspector-scroll_&]:overflow-visible [.inspector-scroll_&]:pb-0">
      <SectionLabel>Colors</SectionLabel>
      <div
        className={`grid min-w-0 grid-cols-[repeat(auto-fit,_minmax(min(100%,_98px),_1fr))]! items-start gap-ui-9${hasFillGradient ? " color-row-gradient" : " color-row-solid"}`}
      >
        {data.kind !== "text" && (
          <Field label="Fill">
            <ColorGradientPicker
              value={data.fill}
              {...(data.fillOpacity === undefined ? {} : { opacity: data.fillOpacity })}
              onChange={(color, opacity) => update({ fill: color, fillOpacity: opacity })}
            />
          </Field>
        )}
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
        {data.kind === "line" && (
          <Field label="Line color">
            <ColorPicker value={data.lineStroke ?? "#27576B"} onChange={(color) => update({ lineStroke: color })} />
          </Field>
        )}
      </div>
      <SectionLabel>Dimensions</SectionLabel>
      <div className="grid [min-width:0] [grid-template-columns:1fr_1fr] gap-ui-9">
        <Field label="Width">
          <Text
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
          <Text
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
      <SectionLabel>Border and stroke</SectionLabel>
      <Field label="Border width">
        <Slider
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
          <Slider
            min=".5"
            max="8"
            step=".5"
            value={data.lineWidth ?? 1.5}
            onChange={(event) => update({ lineWidth: +event.target.value })}
          />
          <b>{data.lineWidth ?? 1.5}px</b>
        </Field>
      )}
      {data.kind === "line" && (
        <Field label="Line stroke">
          <Select
            value={data.lineDashed ? "dashed" : "solid"}
            onChange={(event) => update({ lineDashed: event.target.value === "dashed" })}
          >
            <option value="solid">Solid</option>
            <option value="dashed">Dashed</option>
          </Select>
        </Field>
      )}
      {data.kind === "line" && data.lineDashed && (
        <div className="grid [min-width:0] [grid-template-columns:1fr_1fr] gap-ui-9">
          <Field label="Dash length">
            <Text
              type="number"
              min="1"
              value={data.lineDash ?? 6}
              onChange={(event) => update({ lineDash: Math.max(1, +event.target.value) })}
            />
          </Field>
          <Field label="Gap">
            <Text
              type="number"
              min="1"
              value={data.lineGap ?? 5}
              onChange={(event) => update({ lineGap: Math.max(1, +event.target.value) })}
            />
          </Field>
        </div>
      )}
      <div className="grid [min-width:0] [grid-template-columns:1fr_1fr] gap-ui-9">
        <Field label="Border style">
          <Select
            value={data.borderStyle}
            onChange={(e) => update({ borderStyle: z.enum(["solid", "dashed"]).parse(e.target.value) })}
          >
            <option>solid</option>
            <option>dashed</option>
          </Select>
        </Field>
        {data.kind === "container" && data.borderStyle === "dashed" && (
          <>
            <Field label="Dash length">
              <Text
                type="number"
                min="1"
                value={data.dashLength ?? 8}
                onChange={(e) => update({ dashLength: Math.max(1, +e.target.value) })}
              />
            </Field>
            <Field label="Dash gap">
              <Text
                type="number"
                min="1"
                value={data.dashGap ?? 5}
                onChange={(e) => update({ dashGap: Math.max(1, +e.target.value) })}
              />
            </Field>
          </>
        )}
      </div>
      <SectionLabel>Padding and radius</SectionLabel>
      <Field label="Radius">
        <Text type="number" value={data.radius} onChange={(e) => update({ radius: +e.target.value })} />
      </Field>
      <Field label="Inner padding">
        <Slider min="0" max="32" value={data.padding} onChange={(e) => update({ padding: +e.target.value })} />
        <b>{data.padding}px</b>
      </Field>
      {data.kind !== "line" && data.kind !== "text" && (
        <>
          <SectionLabel>Connections</SectionLabel>
          <Segmented label="Connection points">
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
          </Segmented>
          <p className="helper [margin:-5px_0_0] text-ui-10 [line-height:1.55] text-ui-slate-90 dark:text-(--text-secondary) [.import-dialog>&]:m-[14px_0] [.live-share-panel>&]:m-[0_0_13px] [.share-panel>&]:m-[5px_0_0]">
            Connection dots are spaced evenly around the shape. Existing connectors snap to the nearest dot.
          </p>
        </>
      )}
      {data.kind === "container" && (
        <>
          <SectionLabel>Flow</SectionLabel>
          <Segmented label="Container flow">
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
          </Segmented>
          <Button type="button" variant="tinted" onClick={arrange}>
            <Grid3X3 size={14} /> Arrange children
          </Button>
          <label className="flex items-center gap-ui-7 text-ui-10 text-ui-slate-150 [&_input]:[accent-color:#27798b]">
            <Checkbox checked={data.clipContent ?? false} onChange={(checked) => update({ clipContent: checked })} />{" "}
            Clip content to frame
          </label>
        </>
      )}
      {data.kind === "line" && (
        <>
          <SectionLabel>Routing</SectionLabel>
          <Field label="Arrowhead">
            <Select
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
            </Select>
          </Field>
          <Field label="Label direction">
            <Select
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
            </Select>
          </Field>
          <Field label="Route">
            <Select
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
            </Select>
          </Field>
        </>
      )}
    </div>
  );
});
export const ConnectorPanel = memo(function ConnectorPanel({
  data,
  update,
  includeLabelColors = true,
  includeAppearance = true,
  includeRouting = true,
  onConfigurationOpenChange,
}: {
  data: EdgeData;
  update: (p: Partial<EdgeData>) => void;
  includeLabelColors?: boolean;
  includeAppearance?: boolean;
  includeRouting?: boolean;
  onConfigurationOpenChange: (isOpen: boolean) => void;
}) {
  const [shapeConfigurationOpen, setShapeConfigurationOpen] = useState(false);
  const closeShapeConfiguration = () => {
    setShapeConfigurationOpen(false);
    onConfigurationOpenChange(false);
  };
  if (shapeConfigurationOpen) {
    return <LabelShapeConfiguration data={data} update={update} onBack={closeShapeConfiguration} />;
  }

  return (
    <div className="inspector-content grid [min-width:0] [scrollbar-width:none] gap-3.5 [overflow-x:hidden] [overflow-y:auto] pb-2.5 [&::-webkit-scrollbar]:hidden [&>*]:min-w-0 [.inspector-scroll_&]:overflow-visible [.inspector-scroll_&]:pb-0">
      <SectionLabel>Content format</SectionLabel>
      <Segmented label="Connector label format">
        <button type="button" className={!data.labelHtml ? "active" : ""} onClick={() => update({ labelHtml: false })}>
          Plain text
        </button>
        <button type="button" className={data.labelHtml ? "active" : ""} onClick={() => update({ labelHtml: true })}>
          HTML source
        </button>
      </Segmented>
      <SectionLabel>Content</SectionLabel>
      <Field label="Label">
        <Textarea
          value={data.label ?? ""}
          placeholder="e.g. HTTPS / events"
          rows={3}
          onChange={(e) => update({ label: e.target.value })}
        />
      </Field>
      <Field label="Label shape">
        <Select
          value={data.labelShape ?? DEFAULT_LABEL_APPEARANCE.labelShape}
          onChange={(event) => {
            const labelShape = event.target.value;
            if (isOption(labelShape, "connector", "rectangle", "diamond", "circle", "image")) {
              update({
                labelShape,
                labelRadius: labelShape === "connector" ? DEFAULT_LABEL_APPEARANCE.labelRadius : 0,
              });
            }
          }}
        >
          <option value="connector">Default · Connector label</option>
          <option value="rectangle">Rectangle</option>
          <option value="diamond">Diamond</option>
          <option value="circle">Circle</option>
          <option value="image">Image</option>
        </Select>
      </Field>
      {(data.labelShape ?? "connector") !== "connector" && (
        <div className="grid">
          <Button
            type="button"
            variant="tinted"
            onClick={() => {
              setShapeConfigurationOpen(true);
              onConfigurationOpenChange(true);
            }}
          >
            <Settings2 size={14} /> Configure {data.labelShape ?? "label"} shape
          </Button>
        </div>
      )}
      <p className="helper [margin:-5px_0_0] text-ui-10 [line-height:1.55] text-ui-slate-90 dark:text-(--text-secondary) [.import-dialog>&]:m-[14px_0] [.live-share-panel>&]:m-[0_0_13px] [.share-panel>&]:m-[5px_0_0]">
        Supports line breaks and sanitized HTML such as &lt;strong&gt;, &lt;em&gt;, lists, links and inline formatting.
      </p>
      <SectionLabel>Typography</SectionLabel>
      <TypographyPicker
        fontFamily={data.labelFontFamily ?? "Google Sans"}
        onFontFamilyChange={(labelFontFamily) => update({ labelFontFamily })}
        size={data.labelFontSize ?? 10}
        onSizeChange={(fontSize) => update({ labelFontSize: Math.max(8, fontSize) })}
        sizeLabel="Font size"
        sizeMin={8}
        sizeMax={48}
        weight={data.labelFontWeight ?? 400}
        weightOptions={[
          { value: 400, label: "Regular" },
          { value: 500, label: "Medium" },
          { value: 600, label: "Semibold" },
          { value: 700, label: "Bold" },
        ]}
        onWeightChange={(labelFontWeight) => update({ labelFontWeight })}
      />
      <SectionLabel>Alignment</SectionLabel>
      <Field label="Horizontal alignment">
        <Segmented label="Connector label alignment">
          {(["left", "center", "right"] as const).map((labelAlign) => (
            <button
              key={labelAlign}
              type="button"
              className={(data.labelAlign ?? "center") === labelAlign ? "active" : ""}
              aria-pressed={(data.labelAlign ?? "center") === labelAlign}
              onClick={() => update({ labelAlign })}
            >
              {labelAlign.charAt(0).toUpperCase() + labelAlign.slice(1)}
            </button>
          ))}
        </Segmented>
      </Field>
      {includeAppearance && (
        <>
          <SectionLabel>Appearance · Colors</SectionLabel>
          {includeLabelColors && (
            <div
              className={`grid [min-width:0] grid-cols-[repeat(auto-fit,_minmax(min(100%,_98px),_1fr))]! items-start gap-ui-9${gradientValues(data.labelFill ?? "#FFFFFF") !== null ? " color-row-gradient" : " color-row-solid"}`}
            >
              <Field label="Fill">
                <ColorGradientPicker
                  value={data.labelFill ?? "#FFFFFF"}
                  onChange={(color) => update({ labelFill: color })}
                />
              </Field>
              <Field label="Border">
                <ColorPicker
                  value={data.labelBorder ?? "#C9D9DD"}
                  onChange={(color) => update({ labelBorder: color })}
                />
              </Field>
              <Field label="Text color">
                <ColorPicker value={data.labelColor ?? "#42606b"} onChange={(color) => update({ labelColor: color })} />
              </Field>
            </div>
          )}
          <SectionLabel>Border and stroke</SectionLabel>
          <div className="grid [min-width:0] [grid-template-columns:1fr_1fr] gap-ui-9">
            <Field label="Connector color">
              <ColorPicker value={data.stroke} onChange={(color) => update({ stroke: color })} />
            </Field>
            <Field label="Stroke width">
              <Text
                type="number"
                min=".5"
                max="8"
                step=".5"
                value={data.width}
                onChange={(event) => update({ width: +event.target.value })}
              />
            </Field>
          </div>
          <Field label="Stroke style">
            <Select
              value={data.dashed ? "dashed" : "solid"}
              onChange={(event) => update({ dashed: event.target.value === "dashed" })}
            >
              <option value="solid">Solid</option>
              <option value="dashed">Dashed</option>
            </Select>
          </Field>
          {data.dashed && (
            <div className="grid [min-width:0] [grid-template-columns:1fr_1fr] gap-ui-9">
              <Field label="Dash length">
                <Text type="number" value={data.dash} onChange={(event) => update({ dash: +event.target.value })} />
              </Field>
              <Field label="Gap">
                <Text type="number" value={data.gap} onChange={(event) => update({ gap: +event.target.value })} />
              </Field>
            </div>
          )}
          {includeLabelColors && (
            <Field label="Border width">
              <Text
                type="number"
                min="0"
                max="6"
                step=".5"
                value={data.labelBorderWidth ?? 1}
                onChange={(event) => update({ labelBorderWidth: Math.max(0, +event.target.value) })}
              />
            </Field>
          )}
          <SectionLabel>Padding and radius</SectionLabel>
          <div className="grid [min-width:0] [grid-template-columns:1fr_1fr] gap-ui-9">
            <Field label="Padding">
              <Text
                type="number"
                min="0"
                max="24"
                value={data.labelPadding ?? 3}
                onChange={(event) => update({ labelPadding: Math.max(0, +event.target.value) })}
              />
            </Field>
            <Field label="Radius">
              <Text
                type="number"
                min="0"
                max="24"
                value={data.labelRadius ?? DEFAULT_LABEL_APPEARANCE.labelRadius}
                onChange={(event) => update({ labelRadius: Math.max(0, +event.target.value) })}
              />
            </Field>
          </div>
        </>
      )}
      {includeRouting && <SectionLabel>Line behavior</SectionLabel>}
      {includeRouting && (
        <Segmented label="Connector label direction">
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
        </Segmented>
      )}
      {includeRouting && <SectionLabel>Arrowhead</SectionLabel>}
      {includeRouting && (
        <Segmented label="Connector arrowhead">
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
        </Segmented>
      )}
      {includeRouting && <SectionLabel>Route</SectionLabel>}
      {includeRouting && (
        <Segmented label="Connector route">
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
        </Segmented>
      )}
    </div>
  );
});

export const Layers = memo(function Layers({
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
    const label =
      cleanLabel(node.data.label) ||
      (node.data.kind === "line" ? "Line" : node.data.kind === "freehand" ? "Pencil drawing" : "Untitled");
    return (
      <div className="layer-node relative" key={node.id}>
        <div
          role="treeitem"
          tabIndex={0}
          className={`relative flex [width:100%] items-center gap-ui-7 [border-radius:var(--ui-radius)] [padding:6px_8px_6px_4px] text-left text-ui-10 text-ui-slate-240 hover:[background:var(--color-ui-teal-120)] dark:text-(--text-secondary) dark:hover:bg-(--surface-hover) dark:hover:text-ui-teal-510 [&_small]:ml-auto [&_small]:[flex:0_0_auto] [&_small]:tracking-[0.2px] [&_small]:text-ui-slate-60 [&_small]:[font:8px_'Google_Sans',_monospace] dark:[&_small]:text-(--text-secondary) [&.active]:bg-ui-teal-120 [&.active]:text-ui-teal-880 dark:[&.active]:bg-(--surface-hover) dark:[&.active]:text-ui-teal-510 [.layer-children>.layer-node>&::before]:absolute [.layer-children>.layer-node>&::before]:top-[50%] [.layer-children>.layer-node>&::before]:left-[-8px] [.layer-children>.layer-node>&::before]:w-2 [.layer-children>.layer-node>&::before]:[content:''] [.layer-children>.layer-node>&::before]:[border-top:1px_solid_var(--color-ui-teal-350)] [.layers-float-list>.layer-node>&::before]:absolute [.layers-float-list>.layer-node>&::before]:top-[50%] [.layers-float-list>.layer-node>&::before]:left-[-8px] [.layers-float-list>.layer-node>&::before]:w-2 [.layers-float-list>.layer-node>&::before]:[content:''] [.layers-float-list>.layer-node>&::before]:[border-top:1px_solid_var(--color-ui-teal-350)] hover:text-ui-teal-880${selectedIds.has(node.id) ? " active" : ""}`}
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
              className={`layer-caret inline-flex [height:16px] [width:12px] [flex:0_0_12px] items-center justify-center text-ui-slate-100 [&:empty]:[visibility:hidden] cursor-pointer${isExpanded ? "" : " collapsed"}`}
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
              className="layer-caret inline-flex [height:16px] [width:12px] [flex:0_0_12px] cursor-pointer items-center justify-center text-ui-slate-100 [&:empty]:[visibility:hidden] [.layer-caret&]:cursor-default"
              aria-hidden="true"
            />
          )}
          <span
            className={`layer-kind-icon inline-flex [height:18px] [width:18px] [flex:0_0_18px] items-center justify-center [border-radius:var(--ui-radius)] text-ui-teal-690 [background:var(--color-ui-teal-110)] [&_svg]:block [&.container]:bg-ui-blue-50 [&.container]:text-ui-blue-70 [&.diamond]:bg-ui-amber-20 [&.diamond]:text-ui-amber-70 [&.ellipse]:bg-ui-violet-10 [&.ellipse]:text-ui-violet-20 [&.image]:bg-ui-green-30 [&.image]:text-ui-green-80 [&.line]:bg-ui-teal-80 [&.line]:text-ui-teal-750 [&.rectangle]:bg-ui-blue-40 [&.rectangle]:text-ui-blue-80 [&.text]:bg-ui-rose-30 [&.text]:text-ui-rose-70 ${node.data.kind}`}
          >
            <Icon size={13} strokeWidth={2.1} />
          </span>
          <span className="[min-width:0] flex-1 overflow-hidden [text-overflow:ellipsis] whitespace-nowrap">
            {label}
          </span>
          <small>{node.data.kind === "container" ? "FRAME" : node.data.kind.toUpperCase()}</small>
        </div>
        {children.length > 0 && isExpanded && (
          <div className="layer-children relative ml-4 pl-2 [border-left:1px_solid_var(--color-ui-teal-350)]">
            {children.map(renderLayer)}
          </div>
        )}
      </div>
    );
  };
  return (
    <div
      className="[height:100%] [max-height:none] [width:100%] overflow-hidden [box-shadow:none] [background:transparent] [border:0]"
      role="tree"
      aria-label="Layers"
    >
      <button
        className="relative m-[0_0_8px] flex [width:100%] items-center gap-ui-7 [border-radius:var(--ui-radius)] p-[7px_8px] text-left text-ui-10 tracking-[0.5px] text-[#7c9298] uppercase [border:1px_dashed_#c7d8db] [font:var(--text-ui-10)_'Google_Sans',_monospace] hover:[border-color:#80b8c2] hover:text-ui-teal-880 hover:[background:var(--color-ui-teal-120)] dark:border-(--control-border-hover) dark:text-(--text-secondary) dark:hover:bg-(--surface-hover) dark:hover:text-ui-teal-510 [&_small]:ml-auto [&_small]:[flex:0_0_auto] [&_small]:tracking-[0.2px] [&_small]:text-ui-slate-60 [&_small]:[font:8px_'Google_Sans',_monospace] dark:[&_small]:text-(--text-secondary) [&.active]:bg-ui-teal-120 [&.active]:text-ui-teal-880 dark:[&.active]:bg-(--surface-hover) dark:[&.active]:text-ui-teal-510 [.layer-children>.layer-node>&::before]:absolute [.layer-children>.layer-node>&::before]:top-[50%] [.layer-children>.layer-node>&::before]:left-[-8px] [.layer-children>.layer-node>&::before]:w-2 [.layer-children>.layer-node>&::before]:[content:''] [.layer-children>.layer-node>&::before]:[border-top:1px_solid_var(--color-ui-teal-350)] [.layers-float-list>.layer-node>&::before]:absolute [.layers-float-list>.layer-node>&::before]:top-[50%] [.layers-float-list>.layer-node>&::before]:left-[-8px] [.layers-float-list>.layer-node>&::before]:w-2 [.layers-float-list>.layer-node>&::before]:[content:''] [.layers-float-list>.layer-node>&::before]:[border-top:1px_solid_var(--color-ui-teal-350)]"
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
        <span
          className={`layer-caret inline-flex [height:16px] [width:12px] [flex:0_0_12px] items-center justify-center text-ui-slate-100 [&:empty]:[visibility:hidden] cursor-pointer${roots.length ? "" : " "}`}
        >
          {roots.length ? canvasExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} /> : null}
        </span>
        <span className="layer-kind-icon inline-flex [height:18px] [width:18px] [flex:0_0_18px] items-center justify-center [border-radius:var(--ui-radius)] text-ui-teal-690 [background:var(--color-ui-teal-110)] [&_svg]:block [&.container]:bg-ui-blue-50 [&.container]:text-ui-blue-70 [&.diamond]:bg-ui-amber-20 [&.diamond]:text-ui-amber-70 [&.ellipse]:bg-ui-violet-10 [&.ellipse]:text-ui-violet-20 [&.image]:bg-ui-green-30 [&.image]:text-ui-green-80 [&.line]:bg-ui-teal-80 [&.line]:text-ui-teal-750 [&.rectangle]:bg-ui-blue-40 [&.rectangle]:text-ui-blue-80 [&.text]:bg-ui-rose-30 [&.text]:text-ui-rose-70 [.layer-kind-icon&]:bg-[#f1f5f9] [.layer-kind-icon&]:text-[#64748b]">
          <Group size={13} strokeWidth={2.1} />
        </span>
        <span className="[min-width:0] flex-1 overflow-hidden [text-overflow:ellipsis] whitespace-nowrap">Canvas</span>
        <small>{roots.length}</small>
      </button>
      {canvasExpanded && (
        <div className="layers-float-list relative ml-4 [height:calc(100%_-_43px)] [max-height:none] [scrollbar-width:none] [overflow-y:auto] [padding:3px_0_3px_8px] [border-left:1px_solid_var(--color-ui-teal-350)] [&::-webkit-scrollbar]:hidden">
          {roots.map(renderLayer)}
          {edges.length > 0 && (
            <div className="layer-node relative [margin-top:5px] [padding-top:5px] [border-top:1px_solid_#e3eaeb]">
              <div className="relative flex [width:100%] cursor-default items-center gap-ui-7 [border-radius:var(--ui-radius)] [padding:6px_8px_6px_4px] text-left text-ui-10 text-ui-slate-240 hover:text-ui-slate-240 hover:[background:transparent] dark:text-(--text-secondary) dark:hover:bg-(--surface-hover) dark:hover:text-ui-teal-510 [&_small]:ml-auto [&_small]:[flex:0_0_auto] [&_small]:tracking-[0.2px] [&_small]:text-ui-slate-60 [&_small]:[font:8px_'Google_Sans',_monospace] dark:[&_small]:text-(--text-secondary) [&.active]:bg-ui-teal-120 [&.active]:text-ui-teal-880 dark:[&.active]:bg-(--surface-hover) dark:[&.active]:text-ui-teal-510 [.layer-children>.layer-node>&::before]:absolute [.layer-children>.layer-node>&::before]:top-[50%] [.layer-children>.layer-node>&::before]:left-[-8px] [.layer-children>.layer-node>&::before]:w-2 [.layer-children>.layer-node>&::before]:[content:''] [.layer-children>.layer-node>&::before]:[border-top:1px_solid_var(--color-ui-teal-350)] [.layers-float-list>.layer-node>&::before]:absolute [.layers-float-list>.layer-node>&::before]:top-[50%] [.layers-float-list>.layer-node>&::before]:left-[-8px] [.layers-float-list>.layer-node>&::before]:w-2 [.layers-float-list>.layer-node>&::before]:[content:''] [.layers-float-list>.layer-node>&::before]:[border-top:1px_solid_var(--color-ui-teal-350)]">
                <span className="layer-caret inline-flex [height:16px] [width:12px] [flex:0_0_12px] cursor-pointer items-center justify-center text-ui-slate-100 [&:empty]:[visibility:hidden] [.layer-caret&]:cursor-default" />
                <span className="layer-kind-icon inline-flex [height:18px] [width:18px] [flex:0_0_18px] items-center justify-center [border-radius:var(--ui-radius)] text-ui-teal-690 [background:var(--color-ui-teal-110)] [&_svg]:block [&.container]:bg-ui-blue-50 [&.container]:text-ui-blue-70 [&.diamond]:bg-ui-amber-20 [&.diamond]:text-ui-amber-70 [&.ellipse]:bg-ui-violet-10 [&.ellipse]:text-ui-violet-20 [&.image]:bg-ui-green-30 [&.image]:text-ui-green-80 [&.line]:bg-ui-teal-80 [&.line]:text-ui-teal-750 [&.rectangle]:bg-ui-blue-40 [&.rectangle]:text-ui-blue-80 [&.text]:bg-ui-rose-30 [&.text]:text-ui-rose-70 [.layer-kind-icon&]:bg-ui-amber-10 [.layer-kind-icon&]:text-ui-amber-60">
                  <Waypoints size={13} strokeWidth={2.1} />
                </span>
                <span className="[min-width:0] flex-1 overflow-hidden [text-overflow:ellipsis] whitespace-nowrap">
                  Connectors
                </span>
                <small>{edges.length}</small>
              </div>
              <div className="layer-children relative ml-4 pl-2 [border-left:1px_solid_var(--color-ui-teal-350)]">
                {edges
                  .slice()
                  .reverse()
                  .map((edge) => {
                    const label = cleanLabel(edge.data?.label) || `${nodeName(edge.source)} → ${nodeName(edge.target)}`;
                    return (
                      <button
                        key={edge.id}
                        className={`relative flex [width:100%] items-center gap-ui-7 [border-radius:var(--ui-radius)] [padding:6px_8px_6px_4px] text-left text-ui-10 text-ui-slate-240 hover:text-ui-teal-880 hover:[background:var(--color-ui-teal-120)] dark:text-(--text-secondary) dark:hover:bg-(--surface-hover) dark:hover:text-ui-teal-510 [&_small]:ml-auto [&_small]:[flex:0_0_auto] [&_small]:tracking-[0.2px] [&_small]:text-ui-slate-60 [&_small]:[font:8px_'Google_Sans',_monospace] dark:[&_small]:text-(--text-secondary) [&.active]:bg-ui-teal-120 [&.active]:text-ui-teal-880 dark:[&.active]:bg-(--surface-hover) dark:[&.active]:text-ui-teal-510 [.layer-children>.layer-node>&::before]:absolute [.layer-children>.layer-node>&::before]:top-[50%] [.layer-children>.layer-node>&::before]:left-[-8px] [.layer-children>.layer-node>&::before]:w-2 [.layer-children>.layer-node>&::before]:[content:''] [.layer-children>.layer-node>&::before]:[border-top:1px_solid_var(--color-ui-teal-350)] [.layers-float-list>.layer-node>&::before]:absolute [.layers-float-list>.layer-node>&::before]:top-[50%] [.layers-float-list>.layer-node>&::before]:left-[-8px] [.layers-float-list>.layer-node>&::before]:w-2 [.layers-float-list>.layer-node>&::before]:[content:''] [.layers-float-list>.layer-node>&::before]:[border-top:1px_solid_var(--color-ui-teal-350)] layer-edge-row${selectedIds.has(edge.id) ? " active" : ""}`}
                        type="button"
                        title={label}
                        onClick={(event) => selectRow(event, edge.id)}
                      >
                        <span className="layer-caret inline-flex [height:16px] [width:12px] [flex:0_0_12px] cursor-pointer items-center justify-center text-ui-slate-100 [&:empty]:[visibility:hidden] [.layer-caret&]:cursor-default" />
                        <span className="layer-kind-icon inline-flex [height:18px] [width:18px] [flex:0_0_18px] items-center justify-center [border-radius:var(--ui-radius)] text-ui-teal-690 [background:var(--color-ui-teal-110)] [&_svg]:block [&.container]:bg-ui-blue-50 [&.container]:text-ui-blue-70 [&.diamond]:bg-ui-amber-20 [&.diamond]:text-ui-amber-70 [&.ellipse]:bg-ui-violet-10 [&.ellipse]:text-ui-violet-20 [&.image]:bg-ui-green-30 [&.image]:text-ui-green-80 [&.line]:bg-ui-teal-80 [&.line]:text-ui-teal-750 [&.rectangle]:bg-ui-blue-40 [&.rectangle]:text-ui-blue-80 [&.text]:bg-ui-rose-30 [&.text]:text-ui-rose-70 [.layer-kind-icon&]:bg-ui-amber-10 [.layer-kind-icon&]:text-ui-amber-60">
                          <Waypoints size={13} strokeWidth={2.1} />
                        </span>
                        <span className="[min-width:0] flex-1 overflow-hidden [text-overflow:ellipsis] whitespace-nowrap">
                          {label}
                        </span>
                        <small>CONNECTOR</small>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
          {!roots.length && !edges.length && (
            <div className="[padding:10px_8px_10px_0] text-ui-10 text-ui-slate-80">No layers yet</div>
          )}
        </div>
      )}
    </div>
  );
});
