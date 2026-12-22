import { Check, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { z } from "zod";

import { Button } from "../../components/ui/Button";
import { Select } from "../../components/ui/Select";
import { Text } from "../../components/ui/Text";
import { isDomNode } from "../../lib/dom";
import type { GoogleFont } from "../../lib/googleFonts";
import {
  BUILT_IN_FONTS,
  loadGoogleFontCatalog,
  loadGoogleFontStylesheets,
  visibleGoogleFonts,
} from "../../lib/googleFonts";

type FontPickerProps = {
  value: string;
  onChange: (value: string) => void;
  "aria-labelledby"?: string;
};

type FontCategory = "all" | "sans-serif" | "serif" | "monospace" | "display" | "handwriting";

const POPOVER_WIDTH = 360;
const POPOVER_HEIGHT = 540;

function getPopoverPosition(root: HTMLDivElement) {
  const rect = root.getBoundingClientRect();
  const left = Math.max(12, Math.min(window.innerWidth - POPOVER_WIDTH - 12, rect.right - POPOVER_WIDTH));
  const top =
    rect.bottom + POPOVER_HEIGHT + 12 <= window.innerHeight
      ? rect.bottom + 8
      : Math.max(12, rect.top - POPOVER_HEIGHT - 8);
  return { left, top };
}

export function FontPicker({ value, onChange, "aria-labelledby": labelledBy }: FontPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<FontCategory>("all");
  const [fonts, setFonts] = useState<Array<GoogleFont>>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [popoverPosition, setPopoverPosition] = useState({ left: 12, top: 12 });
  const root = useRef<HTMLDivElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const close = (event: MouseEvent) => {
      if (
        !isDomNode(event.target) ||
        (!root.current?.contains(event.target) && !popover.current?.contains(event.target))
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    };
    const reposition = () => {
      if (root.current) {
        setPopoverPosition(getPopoverPosition(root.current));
      }
    };
    document.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open || fonts.length) {
      return;
    }
    let active = true;
    void loadGoogleFontCatalog()
      .then((catalog) => {
        if (active) {
          setFonts(catalog);
        }
      })
      .catch(() => {
        if (active) {
          setLoadError("Google Fonts could not be loaded. Try again.");
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [open, fonts.length]);

  const matchingFonts = useMemo(() => visibleGoogleFonts(fonts, query, category), [category, fonts, query]);
  const matchingBuiltIns = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return BUILT_IN_FONTS.filter(
      (font) =>
        (!normalizedQuery || font.family.toLowerCase().includes(normalizedQuery)) &&
        (category === "all" || font.category === category),
    );
  }, [category, query]);
  const previewFamilies = useMemo(() => matchingFonts.slice(0, 24).map((font) => font.family), [matchingFonts]);
  const selectedGoogleFamily = BUILT_IN_FONTS.some((font) => font.family === value) ? "" : value;

  useEffect(() => {
    loadGoogleFontStylesheets([selectedGoogleFamily]);
  }, [selectedGoogleFamily]);
  useEffect(() => {
    if (open) {
      loadGoogleFontStylesheets(previewFamilies);
    }
  }, [open, previewFamilies]);

  const openPicker = () => {
    if (!root.current) {
      return;
    }
    setPopoverPosition(getPopoverPosition(root.current));
    if (!fonts.length) {
      setLoading(true);
      setLoadError("");
    }
    setOpen(true);
    window.setTimeout(() => searchInput.current?.focus(), 0);
  };

  const selectFont = (family: string, isGoogleFont: boolean) => {
    if (isGoogleFont) {
      loadGoogleFontStylesheets([family]);
    }
    onChange(family);
    setOpen(false);
    setQuery("");
  };

  return (
    <div className="relative [width:100%] [min-width:0]" ref={root}>
      <button
        type="button"
        className="flex min-h-8.5 w-full min-w-0 items-center justify-between gap-2 rounded-(--ui-radius) bg-ui-teal-10 p-[7px_9px] text-left text-ui-blue-140 [border:1px_solid_var(--color-ui-teal-440)] focus-visible:shadow-[0_0_0_3px_rgb(74_157_179_/_14%)] focus-visible:[outline:2px_solid_rgb(74_157_179_/_55%)] focus-visible:[outline-offset:1px] enabled:hover:border-[#7db8c2] enabled:hover:bg-ui-teal-50 enabled:hover:text-[#174f5e] dark:border-(--border-subtle) dark:bg-(--surface-control) dark:text-(--text-primary) dark:enabled:hover:border-(--control-border-hover) dark:enabled:hover:bg-(--surface-hover) dark:enabled:hover:text-ui-teal-510 [&>span]:min-w-0 [&>span]:overflow-hidden [&>span]:text-ellipsis [&>span]:whitespace-nowrap"
        style={{ fontFamily: `"${value}", sans-serif` }}
        onClick={() => (open ? setOpen(false) : openPicker())}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={labelledBy}
      >
        <span>{value}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            ref={popover}
            className="fixed [z-index:260] flex [max-height:min(540px,_calc(100vh_-_24px))] [width:min(360px,_calc(100vw_-_24px))] flex-col overflow-hidden [border-radius:var(--ui-radius)] [box-shadow:0_20px_60px_rgb(15_48_58_/_24%)] [background:#fff] [border:1px_solid_var(--color-ui-teal-440)] dark:border-(--border-subtle) dark:bg-(--surface-panel) dark:text-(--text-primary)"
            style={{ left: popoverPosition.left, top: popoverPosition.top }}
          >
            <div className="flex items-center justify-between gap-3 [padding:14px_15px_10px] text-ui-blue-190 [border-bottom:1px_solid_var(--color-ui-teal-180)] dark:text-(--text-secondary) [&_strong]:text-ui-15 [&_strong]:font-bold">
              <strong>Fonts</strong>
              <Button type="button" variant="quiet" onClick={() => setOpen(false)} aria-label="Close font picker">
                <X size={18} />
              </Button>
            </div>
            <label className="[margin:12px_12px_8px] [box-sizing:border-box] flex [height:42px] [min-height:42px] [flex:0_0_42px] items-center gap-2 [border-radius:var(--ui-radius)] [padding:0_9px] text-ui-slate-190 [background:#fff] [border:1px_solid_var(--color-ui-teal-520)] [transition:border-color_0.15s_ease,_box-shadow_0.15s_ease] focus-within:border-ui-teal-670 focus-within:[box-shadow:0_0_0_3px_rgb(74_157_179_/_16%)] dark:border-(--border-subtle) dark:bg-(--surface-panel) dark:text-(--text-primary) [&_input]:box-border [&_input]:h-full [&_input]:min-h-0 [&_input]:w-full [&_input]:min-w-0 [&_input]:flex-1 [&_input]:[appearance:none] [&_input]:rounded-[0] [&_input]:bg-transparent! [&_input]:p-0 [&_input]:text-ui-13 [&_input]:leading-[1] [&_input]:text-ui-blue-150 [&_input]:[box-shadow:none]! [&_input]:[outline:0]! [&_input]:[border:0]! dark:[&_input]:border-(--border-subtle) dark:[&_input]:bg-(--surface-control) dark:[&_input]:text-(--text-primary) [&_input::placeholder]:text-[#91a3a8] [&_input:focus]:bg-transparent! [&_input:focus]:[box-shadow:none]! [&_input:focus]:[outline:0]! [&_input:focus]:[border:0]!">
              <span className="grid flex-none [place-items:center] text-ui-slate-190 dark:text-(--text-secondary)">
                <Search size={18} aria-hidden="true" />
              </span>
              <Text
                ref={searchInput}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search fonts"
                aria-label="Search fonts"
                autoComplete="off"
              />
              {query && (
                <Button type="button" variant="quiet" onClick={() => setQuery("")} aria-label="Clear font search">
                  <X size={15} />
                </Button>
              )}
            </label>
            <div className="flex items-center justify-between gap-2 [padding:0_12px_10px]">
              <label className="relative flex [min-width:0] items-center text-ui-teal-790 dark:text-(--text-secondary) [&_select]:w-full [&_select]:min-w-37.5 [&_select]:[appearance:none] [&_select]:rounded-(--ui-radius) [&_select]:bg-white [&_select]:p-[7px_27px_7px_9px] [&_select]:text-ui-11 [&_select]:text-ui-teal-790 [&_select]:[border:1px_solid_#d8e6e8] [&_svg]:pointer-events-none [&_svg]:absolute [&_svg]:right-2">
                <span className="sr-only">Font source</span>
                <Select
                  value={category}
                  onChange={(event) =>
                    setCategory(
                      z
                        .enum(["all", "sans-serif", "serif", "monospace", "display", "handwriting"])
                        .parse(event.target.value),
                    )
                  }
                >
                  <option value="all">Google fonts</option>
                  <option value="sans-serif">Sans serif</option>
                  <option value="serif">Serif</option>
                  <option value="monospace">Monospace</option>
                  <option value="display">Display</option>
                  <option value="handwriting">Handwriting</option>
                </Select>
                <ChevronDown size={14} aria-hidden="true" />
              </label>
              <span className="flex-none text-ui-10 text-ui-slate-110 dark:text-(--text-secondary)">
                {fonts.length ? `${fonts.length.toLocaleString()} families` : "Loading catalog"}
              </span>
            </div>
            {loadError && (
              <button
                type="button"
                className="[margin:0_12px_8px] [border-radius:var(--ui-radius)] [padding:8px_9px] text-left text-ui-10 text-ui-rose-90 [background:var(--color-ui-rose-10)] [border:1px_solid_var(--color-ui-rose-60)]"
                onClick={() => setFonts([])}
              >
                {loadError}
              </button>
            )}
            <div
              className="[min-height:120px] [scrollbar-width:thin] [overflow-y:auto] [padding:0_8px_10px]"
              role="listbox"
              aria-label="Font families"
            >
              {matchingBuiltIns.length > 0 && (
                <div className="font-picker-section grid gap-0.5 [.font-picker-section_+_&]:mt-2.5">
                  <span className="flex items-baseline justify-between gap-2 [padding:4px_7px_5px] text-ui-10 font-bold [letter-spacing:0.7px] text-ui-slate-140 uppercase dark:text-(--text-secondary) [&_small]:text-ui-9 [&_small]:font-medium [&_small]:tracking-[0] [&_small]:text-ui-slate-50 [&_small]:[text-transform:none]">
                    Built-in fonts
                  </span>
                  {matchingBuiltIns.map((font) => (
                    <button
                      type="button"
                      role="option"
                      aria-selected={font.family === value}
                      className={`flex min-h-[35px] min-w-0 items-center justify-between gap-3 rounded-(--ui-radius) bg-transparent p-[6px_8px] text-left text-ui-14 font-normal text-ui-blue-150 [border:1px_solid_transparent] hover:border-ui-teal-460 hover:bg-ui-teal-120 hover:text-ui-teal-920 dark:[border-color:transparent] dark:bg-transparent dark:text-(--text-secondary) dark:hover:border-(--control-border-hover) dark:hover:bg-(--surface-hover) dark:hover:text-ui-teal-510 [&.selected]:border-ui-teal-460 [&.selected]:bg-ui-teal-120 [&.selected]:font-semibold [&.selected]:text-ui-teal-920 dark:[&.selected]:border-(--control-border-hover) dark:[&.selected]:bg-(--surface-hover) dark:[&.selected]:text-ui-teal-510 [&>span]:min-w-0 [&>span]:overflow-hidden [&>span]:text-ellipsis [&>span]:whitespace-nowrap ${font.family === value ? "selected" : ""}`}
                      key={font.family}
                      onClick={() => selectFont(font.family, false)}
                      style={{ fontFamily: `"${font.family}", sans-serif` }}
                    >
                      <span>{font.family}</span>
                      {font.family === value && <Check size={16} aria-hidden="true" />}
                    </button>
                  ))}
                </div>
              )}
              {matchingFonts.length > 0 && (
                <div className="font-picker-section grid gap-0.5 [.font-picker-section_+_&]:mt-2.5">
                  <span className="flex items-baseline justify-between gap-2 [padding:4px_7px_5px] text-ui-10 font-bold [letter-spacing:0.7px] text-ui-slate-140 uppercase dark:text-(--text-secondary) [&_small]:text-ui-9 [&_small]:font-medium [&_small]:tracking-[0] [&_small]:text-ui-slate-50 [&_small]:[text-transform:none]">
                    Google fonts{!query && <small>Search to browse all</small>}
                  </span>
                  {matchingFonts.map((font) => (
                    <button
                      type="button"
                      role="option"
                      aria-selected={font.family === value}
                      className={`flex min-h-[35px] min-w-0 items-center justify-between gap-3 rounded-(--ui-radius) bg-transparent p-[6px_8px] text-left text-ui-14 font-normal text-ui-blue-150 [border:1px_solid_transparent] hover:border-ui-teal-460 hover:bg-ui-teal-120 hover:text-ui-teal-920 dark:[border-color:transparent] dark:bg-transparent dark:text-(--text-secondary) dark:hover:border-(--control-border-hover) dark:hover:bg-(--surface-hover) dark:hover:text-ui-teal-510 [&.selected]:border-ui-teal-460 [&.selected]:bg-ui-teal-120 [&.selected]:font-semibold [&.selected]:text-ui-teal-920 dark:[&.selected]:border-(--control-border-hover) dark:[&.selected]:bg-(--surface-hover) dark:[&.selected]:text-ui-teal-510 [&>span]:min-w-0 [&>span]:overflow-hidden [&>span]:text-ellipsis [&>span]:whitespace-nowrap ${font.family === value ? "selected" : ""}`}
                      key={font.family}
                      onMouseEnter={() => loadGoogleFontStylesheets([font.family])}
                      onClick={() => selectFont(font.family, true)}
                      style={{ fontFamily: `"${font.family}", sans-serif` }}
                    >
                      <span>{font.family}</span>
                      {font.family === value && <Check size={16} aria-hidden="true" />}
                    </button>
                  ))}
                </div>
              )}
              {!loading && !matchingBuiltIns.length && !matchingFonts.length && (
                <div className="grid [min-height:150px] [place-items:center] p-5 text-center text-ui-12 text-ui-slate-110 dark:text-(--text-secondary)">
                  No fonts match “{query}”.
                </div>
              )}
              {loading && (
                <div className="grid [min-height:150px] [place-items:center] p-5 text-center text-ui-12 text-ui-slate-110 dark:text-(--text-secondary)">
                  Loading Google Fonts…
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
