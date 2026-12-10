import { Check, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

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

const FONT_CATEGORIES = new Set(["all", "sans-serif", "serif", "monospace", "display", "handwriting"]);

function isFontCategory(value: string): value is FontCategory {
  return FONT_CATEGORIES.has(value);
}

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
  const [catalog, setCatalog] = useState<{ fonts: Array<GoogleFont>; loading: boolean; error: string }>({
    fonts: [],
    loading: true,
    error: "",
  });
  const { fonts, loading, error: loadError } = catalog;
  const [popoverPosition, setPopoverPosition] = useState({ left: 12, top: 12 });
  const root = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const close = (event: MouseEvent) => {
      if (!root.current || !event.composedPath().includes(root.current)) {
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
      .then((loaded) => {
        if (active) {
          setCatalog({ fonts: loaded, loading: false, error: "" });
        }
      })
      .catch(() => {
        if (active) {
          setCatalog({ fonts: [], loading: false, error: "Google Fonts could not be loaded. Try again." });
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
    <div className="relative w-full min-w-0" ref={root}>
      <button
        type="button"
        className="flex min-h-[34px] w-full min-w-0 items-center justify-between gap-2 rounded-control border border-[#cbdde0] bg-surface-2 px-[9px] py-[7px] text-left text-ink-3 hover:border-brand-muted hover:bg-[#f3fafb] hover:text-[#174f5e] focus-visible:shadow-[0_0_0_3px_rgb(74_157_179/0.14)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[rgb(74_157_179/0.55)] [&>span]:min-w-0 [&>span]:truncate"
        style={{ fontFamily: `"${value}", sans-serif` }}
        onClick={() => (open ? setOpen(false) : openPicker())}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={labelledBy}
      >
        <span>{value}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div
          className="fixed z-260 flex max-h-[min(540px,calc(100vh-24px))] w-[min(360px,calc(100vw-24px))] flex-col overflow-hidden rounded-lg border border-[#cbdde0] bg-white shadow-[0_20px_60px_rgb(15_48_58/0.24)]"
          style={{ left: popoverPosition.left, top: popoverPosition.top }}
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#edf2f3] px-[15px] pt-3.5 pb-2.5 text-[#1d3f4c] [&_strong]:text-[15px] [&_strong]:font-bold">
            <strong>Fonts</strong>
            <button
              type="button"
              className="grid size-7 min-h-0 place-items-center rounded-[5px] border border-transparent bg-transparent p-0 text-[#71878e] hover:border-[#c4e1e4] hover:bg-brand-soft hover:text-brand"
              onClick={() => setOpen(false)}
              aria-label="Close font picker"
            >
              <X size={18} />
            </button>
          </div>
          <label className="mx-3 mt-3 mb-2 flex h-[42px] min-h-[42px] flex-[0_0_42px] items-center gap-2 rounded-control border border-[#b9dce1] bg-white px-[9px] text-[#6d858c] transition-[border-color,box-shadow] duration-150 focus-within:border-[#4a9db3] focus-within:shadow-[0_0_0_3px_rgb(74_157_179/0.16)]">
            <span className="grid flex-none place-items-center text-[#6d858c]">
              <Search size={18} aria-hidden="true" />
            </span>
            <input
              className="size-full min-h-0 min-w-0 flex-1 appearance-none rounded-none border-0 bg-transparent p-0 text-[13px] leading-none text-[#2e4c57] shadow-none outline-0 placeholder:text-[#91a3a8]"
              ref={searchInput}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search fonts"
              aria-label="Search fonts"
              autoComplete="off"
            />
            {query && (
              <button
                type="button"
                className="grid size-6 min-h-0 flex-none place-items-center rounded-full border-0 bg-transparent p-0 text-[#81969c] hover:bg-[#e8f6f7] hover:text-brand"
                onClick={() => setQuery("")}
                aria-label="Clear font search"
              >
                <X size={15} />
              </button>
            )}
          </label>
          <div className="flex items-center justify-between gap-2 px-3 pb-2.5">
            <label className="relative flex min-w-0 items-center text-[#3d606b] [&_select]:w-full [&_select]:min-w-[150px] [&_select]:appearance-none [&_select]:rounded-[5px] [&_select]:border [&_select]:border-[#d8e6e8] [&_select]:bg-white [&_select]:py-[7px] [&_select]:pr-[27px] [&_select]:pl-[9px] [&_select]:text-[11px] [&_select]:text-[#3d606b] [&_svg]:pointer-events-none [&_svg]:absolute [&_svg]:right-2">
              <span className="sr-only">Font source</span>
              <select
                value={category}
                onChange={(event) => {
                  if (isFontCategory(event.target.value)) {
                    setCategory(event.target.value);
                  }
                }}
              >
                <option value="all">Google fonts</option>
                <option value="sans-serif">Sans serif</option>
                <option value="serif">Serif</option>
                <option value="monospace">Monospace</option>
                <option value="display">Display</option>
                <option value="handwriting">Handwriting</option>
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
            <span className="flex-none text-[10px] text-[#8b9da2]">
              {fonts.length ? `${fonts.length.toLocaleString()} families` : "Loading catalog"}
            </span>
          </div>
          {loadError && (
            <button
              type="button"
              className="mx-3 mb-2 rounded-[4px] border border-danger-line bg-[#fff4f4] px-[9px] py-2 text-left text-[10px] text-[#9d5555]"
              onClick={() => setCatalog((current) => ({ ...current, fonts: [] }))}
            >
              {loadError}
            </button>
          )}
          <div
            className="min-h-[120px] scrollbar-thin overflow-y-auto px-2 pb-2.5"
            role="listbox"
            aria-label="Font families"
          >
            {matchingBuiltIns.length > 0 && (
              <div className="grid gap-0.5 not-first:mt-2.5">
                <span className="flex items-baseline justify-between gap-2 px-[7px] pt-1 pb-[5px] text-[10px] font-bold tracking-[0.7px] text-[#728a91] uppercase [&_small]:text-[9px] [&_small]:font-medium [&_small]:tracking-normal [&_small]:text-[#a3b0b3] [&_small]:normal-case">
                  Built-in fonts
                </span>
                {matchingBuiltIns.map((font) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected={font.family === value}
                    className={`flex min-h-[35px] min-w-0 items-center justify-between gap-3 rounded-[5px] border border-transparent bg-transparent px-2 py-1.5 text-left text-[14px] font-normal text-[#2e4c57] hover:border-[#c4e1e4] hover:bg-brand-soft hover:text-[#125f72] aria-selected:border-[#c4e1e4] aria-selected:bg-brand-soft aria-selected:font-semibold aria-selected:text-[#125f72] [&>span]:min-w-0 [&>span]:truncate`}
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
              <div className="grid gap-0.5 not-first:mt-2.5">
                <span className="flex items-baseline justify-between gap-2 px-[7px] pt-1 pb-[5px] text-[10px] font-bold tracking-[0.7px] text-[#728a91] uppercase [&_small]:text-[9px] [&_small]:font-medium [&_small]:tracking-normal [&_small]:text-[#a3b0b3] [&_small]:normal-case">
                  Google fonts{!query && <small>Search to browse all</small>}
                </span>
                {matchingFonts.map((font) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected={font.family === value}
                    className={`flex min-h-[35px] min-w-0 items-center justify-between gap-3 rounded-[5px] border border-transparent bg-transparent px-2 py-1.5 text-left text-[14px] font-normal text-[#2e4c57] hover:border-[#c4e1e4] hover:bg-brand-soft hover:text-[#125f72] aria-selected:border-[#c4e1e4] aria-selected:bg-brand-soft aria-selected:font-semibold aria-selected:text-[#125f72] [&>span]:min-w-0 [&>span]:truncate`}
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
              <div className="grid min-h-[150px] place-items-center p-5 text-center text-[12px] text-[#8b9da2]">
                No fonts match “{query}”.
              </div>
            )}
            {loading && (
              <div className="grid min-h-[150px] place-items-center p-5 text-center text-[12px] text-[#8b9da2]">
                Loading Google Fonts…
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
