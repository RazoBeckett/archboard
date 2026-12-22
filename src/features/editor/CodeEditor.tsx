import { Gutter, History, html, Indentation, json, none, RyuseiCode } from "@ryusei/code";
import { useEffect, useRef } from "react";

import { useLatestValue } from "../../components/useLatestValue";
import { isHtmlElement } from "../../lib/dom";

type CodeEditorProps = {
  value: string;
  onChange: (value: string) => void;
  onReady?: (editor: CodeEditorHandle) => void;
  readOnly?: boolean;
  className?: string;
  ariaLabel: string;
  language?: "json" | "html" | "none";
  variant?: "diagram" | "content";
};

export type CodeEditorPosition = [line: number, column: number];

export type CodeEditorHandle = {
  focus: () => void;
  getValue: () => string;
  revealRange: (start: CodeEditorPosition, end: CodeEditorPosition) => void;
};

type GutterExtension = { update: () => void };

function isGutterExtension(value: unknown): value is GutterExtension {
  return typeof value === "object" && value !== null && "update" in value && typeof value.update === "function";
}

const LINE_HEIGHT = 1.6;

RyuseiCode.register([json(), html(), none()]);
RyuseiCode.compose({ Gutter, History, Indentation });

const variantClasses = {
  diagram: "p-[14px_16px] text-ui-13 whitespace-pre",
  content: "p-[18px_22px] text-ui-14 whitespace-pre-wrap [overflow-wrap:anywhere]",
};

const editorClasses =
  "relative box-border overflow-hidden bg-(--code-background) font-mono text-(--code-text) [tab-size:2] outline-0";

export function CodeEditor({
  value,
  onChange,
  onReady,
  readOnly = false,
  className,
  ariaLabel,
  language = "json",
  variant = "diagram",
}: CodeEditorProps) {
  const targetRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<RyuseiCode | null>(null);
  const editableRef = useRef<HTMLElement | null>(null);
  const syncGutterRef = useRef<(() => void) | null>(null);
  const onChangeRef = useRef(onChange);
  const onReadyRef = useRef(onReady);
  const valueRef = useRef(value);
  const readOnlyRef = useRef(readOnly);
  useLatestValue(onChangeRef, onChange);
  useLatestValue(onReadyRef, onReady);
  useLatestValue(valueRef, value);
  useLatestValue(readOnlyRef, readOnly);

  useEffect(() => {
    const target = targetRef.current;
    if (!target) {
      return;
    }
    const editor = new RyuseiCode({
      language,
      readOnly: readOnlyRef.current,
      i18n: { inputLabel: ariaLabel },
      lineHeight: LINE_HEIGHT,
      tabSize: 2,
      width: "100%",
      height: "100%",
      minHeight: "0px",
      maxHeight: "none",
    });
    editor.apply(target, valueRef.current);
    const root = target.nextElementSibling;
    if (!isHtmlElement(root)) {
      editor.destroy();
      return;
    }
    const scroller = root.querySelector<HTMLDivElement>(".ryuseicode__scroller");
    const editable = root.querySelector<HTMLElement>(".ryuseicode__lines");
    const editorElement = root.querySelector<HTMLElement>(".ryuseicode__editor");
    if (!scroller || !editable || !editorElement) {
      editor.destroy();
      return;
    }
    editableRef.current = editable;
    editable.setAttribute("aria-readonly", String(readOnlyRef.current));
    let gutterFrame = 0;
    const syncGutter = () => {
      if (gutterFrame) {
        cancelAnimationFrame(gutterFrame);
      }
      gutterFrame = requestAnimationFrame(() => {
        gutterFrame = 0;
        // The code chunk can render before Ryusei's virtualized gutter catches up.
        const gutter: unknown = editor.Editor.require("Gutter");
        if (isGutterExtension(gutter)) {
          gutter.update();
        }
      });
    };
    syncGutterRef.current = syncGutter;
    editor.on("changed.archboard", () => {
      onChangeRef.current(editor.toString());
      syncGutter();
    });
    scroller.addEventListener("scroll", syncGutter, { passive: true });
    editorRef.current = editor;
    syncGutter();
    onReadyRef.current?.({
      focus: () => editor.focus(),
      getValue: () => editor.toString(),
      revealRange: (start, end) => {
        if (editorRef.current !== editor || !root.isConnected) {
          return;
        }
        editor.setRange(start, end);
        editor.focus();
        const styles = getComputedStyle(editorElement);
        const lineHeight = Number.parseFloat(styles.lineHeight) || 20;
        const paddingTop = Number.parseFloat(styles.paddingTop) || 0;
        const top = paddingTop + start[0] * lineHeight;
        scroller.scrollTop = Math.max(0, top - scroller.clientHeight / 2 + lineHeight / 2);
        syncGutterRef.current?.();
      },
    });
    return () => {
      scroller.removeEventListener("scroll", syncGutter);
      if (gutterFrame) {
        cancelAnimationFrame(gutterFrame);
      }
      syncGutterRef.current = null;
      editableRef.current = null;
      editorRef.current = null;
      editor.destroy();
    };
  }, [language, ariaLabel]);

  useEffect(() => {
    const editor = editorRef.current;
    if (editor && editor.toString() !== value) {
      editor.value = value;
      syncGutterRef.current?.();
    }
  }, [value]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }
    editor.Editor.readOnly = readOnly;
    editableRef.current?.setAttribute("aria-readonly", String(readOnly));
  }, [readOnly]);

  return (
    <div
      data-code-editor={variant}
      className={[editorClasses, variantClasses[variant], className].filter(Boolean).join(" ")}
    >
      <div ref={targetRef} />
    </div>
  );
}
