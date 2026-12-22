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

const editorThemeClasses =
  "[--code-background:var(--color-ui-teal-20)] [--code-text:#244650] [--code-gutter-background:#eef5f6] [--code-gutter-border:#d2e0e2] [--code-gutter-active:#e4f2f3] [--code-gutter-number:#789097] [--code-gutter-active-number:var(--code-text)] [--code-caret:var(--color-ui-teal-840)] [--code-selection:#c8e9ed] [--code-marker-selection:#c8e2e6] [--code-keyword:var(--code-caret)] [--code-attribute:#287d91] [--code-string:#607d2a] [--code-number:#a34e59] [--code-comment:var(--code-gutter-number)] dark:[--code-background:var(--color-ui-slate-310)] dark:[--code-text:#d6e6e9] dark:[--code-gutter-background:#202a2e] dark:[--code-gutter-border:#33474c] dark:[--code-gutter-active:#263439] dark:[--code-gutter-number:#90a8ad] dark:[--code-gutter-active-number:var(--code-text)] dark:[--code-caret:#74c0ca] dark:[--code-selection:#35535a] dark:[--code-marker-selection:var(--code-selection)] dark:[--code-keyword:#75c7dc] dark:[--code-attribute:#8bb9ef] dark:[--code-string:#c4d979] dark:[--code-number:#f28c94] dark:[--code-comment:var(--code-gutter-number)]";

const editorClasses = String.raw`[&_.ryuseicode]:text-(--code-text) [&_.ryuseicode]:text-[length:inherit] [&_.ryuseicode.is-readonly_.ryuseicode\_\_editor]:cursor-default [&_.ryuseicode\_\_view]:bg-(--code-background) [&_.ryuseicode\_\_gutter]:bg-(--code-gutter-background) [&_.ryuseicode\_\_gutter]:border-r-(--code-gutter-border) [&_.ryuseicode\_\_gutter\_\_row.is-active]:bg-(--code-gutter-active) [&_.ryuseicode\_\_gutter\_\_number]:text-(--code-gutter-number) [&_.ryuseicode\_\_gutter\_\_row.is-active_.ryuseicode\_\_gutter\_\_number]:text-(--code-gutter-active-number) [&_.ryuseicode\_\_caret]:border-l-(--code-caret) [&_.ryuseicode_::selection]:bg-(--code-selection) [&_.ryuseicode\_\_markers--selection_.ryuseicode\_\_marker]:bg-(--code-marker-selection) [&_:is(.rc\_\_keyword,.rc\_\_tag)]:text-(--code-keyword) [&_:is(.rc\_\_attr,.rc\_\_prop,.rc\_\_variable,.rc\_\_operator)]:text-(--code-attribute) [&_:is(.rc\_\_string,.rc\_\_value,.rc\_\_regexp)]:text-(--code-string) [&_:is(.rc\_\_number,.rc\_\_boolean,.rc\_\_constant)]:text-(--code-number) [&_:is(.rc\_\_comment,.rc\_\_cdata,.rc\_\_prolog)]:text-(--code-comment) relative box-border overflow-hidden bg-(--code-background) font-mono text-(--code-text) [tab-size:2] outline-0`;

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
    <div className={[editorThemeClasses, editorClasses, variantClasses[variant], className].filter(Boolean).join(" ")}>
      <div ref={targetRef} />
    </div>
  );
}
