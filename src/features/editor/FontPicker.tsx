import { Check, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { BUILT_IN_FONTS, loadGoogleFontCatalog, loadGoogleFontStylesheets, visibleGoogleFonts } from "./googleFonts";
import type { GoogleFont } from "./googleFonts";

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
    <div className="font-picker" ref={root}>
      <button
        type="button"
        className="font-picker-trigger"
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
        <div className="font-picker-popover" style={{ left: popoverPosition.left, top: popoverPosition.top }}>
          <div className="font-picker-head">
            <strong>Fonts</strong>
            <button
              type="button"
              className="font-picker-close"
              onClick={() => setOpen(false)}
              aria-label="Close font picker"
            >
              <X size={18} />
            </button>
          </div>
          <label className="font-picker-search">
            <span className="font-picker-search-icon">
              <Search size={18} aria-hidden="true" />
            </span>
            <input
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
                className="font-picker-search-clear"
                onClick={() => setQuery("")}
                aria-label="Clear font search"
              >
                <X size={15} />
              </button>
            )}
          </label>
          <div className="font-picker-filter-row">
            <label className="font-picker-category">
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
            <span className="font-picker-count">
              {fonts.length ? `${fonts.length.toLocaleString()} families` : "Loading catalog"}
            </span>
          </div>
          {loadError && (
            <button
              type="button"
              className="font-picker-error"
              onClick={() => setCatalog((current) => ({ ...current, fonts: [] }))}
            >
              {loadError}
            </button>
          )}
          <div className="font-picker-list" role="listbox" aria-label="Font families">
            {matchingBuiltIns.length > 0 && (
              <div className="font-picker-section">
                <span className="font-picker-section-label">Built-in fonts</span>
                {matchingBuiltIns.map((font) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected={font.family === value}
                    className={`font-picker-option ${font.family === value ? "selected" : ""}`}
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
              <div className="font-picker-section">
                <span className="font-picker-section-label">
                  Google fonts{!query && <small>Search to browse all</small>}
                </span>
                {matchingFonts.map((font) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected={font.family === value}
                    className={`font-picker-option ${font.family === value ? "selected" : ""}`}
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
              <div className="font-picker-empty">No fonts match “{query}”.</div>
            )}
            {loading && <div className="font-picker-empty">Loading Google Fonts…</div>}
          </div>
        </div>
      )}
    </div>
  );
}
