import { ArrowDown, Check, ChevronDown, FileText, Image as ImageIcon, Paperclip, Send, Square, X } from "lucide-react";
import { marked } from "marked";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent, KeyboardEvent, ReactNode } from "react";

import { RichMarkdown } from "../../components/richText";

export type ChatAttachment = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  textContent?: string;
};

export type ChatPart =
  | { type: "text"; text: string }
  | { type: "reasoning"; text: string }
  | {
      type: "tool-call";
      id: string;
      name: string;
      args: unknown;
      result?: Array<ChatPart>;
      status?: "running" | "done" | "error";
    }
  | { type: "image"; data: string; mimeType: string; alt?: string }
  | { type: "file"; name: string; mimeType?: string; size?: number; dataUrl?: string };

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  parts: Array<ChatPart>;
  status?: string;
};

type AssistantChatProps = {
  messages: Array<ChatMessage>;
  busy: boolean;
  input: string;
  attachments: Array<ChatAttachment>;
  error: string;
  onInputChange: (value: string) => void;
  onAttachmentsChange: (attachments: Array<ChatAttachment>) => void;
  onSend: (text: string, attachments: Array<ChatAttachment>) => void;
  onStop: () => void;
};

const tooltipButtonClass =
  "group relative inline-grid size-8 flex-[0_0_32px] cursor-pointer place-items-center rounded-[7px] border border-transparent bg-transparent p-0 text-[#607780] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#78bcc6] enabled:hover:bg-[#edf6f7] enabled:hover:text-brand disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none";

const tooltipClass =
  "pointer-events-none absolute right-0 bottom-[calc(100%+7px)] z-[8] w-max max-w-[220px] translate-y-[3px] rounded-[5px] bg-[#203b45] px-2 py-1.5 text-[10px] leading-[1.3] font-medium text-white opacity-0 shadow-[0_3px_10px_rgb(23_49_61/0.18)] transition-[opacity,transform] duration-[120ms] group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100";

const toolPanelClass = "overflow-hidden rounded-[7px] border border-[#e3ebed] text-[#4d666e]";

const toolSummaryClass =
  "flex min-h-[34px] cursor-pointer list-none items-center gap-2 px-[10px] py-[7px] text-[10px] font-[650] [&::-webkit-details-marker]:hidden";

const toolChevronClass = "ml-auto transition-transform duration-150 group-open:rotate-180";

const markdownClass = [
  "[&>:first-child]:mt-0 [&>:last-child]:mb-0",
  "[&_h1,&_h2,&_h3,&_h4]:mt-[17px] [&_h1,&_h2,&_h3,&_h4]:mb-2 [&_h1,&_h2,&_h3,&_h4]:leading-[1.3] [&_h1,&_h2,&_h3,&_h4]:font-[650] [&_h1,&_h2,&_h3,&_h4]:tracking-[-0.015em] [&_h1,&_h2,&_h3,&_h4]:text-[#203b45]",
  "[&_h1]:text-[17px] [&_h2]:text-[15px] [&_h3,&_h4]:text-[13px]",
  "[&_p]:mb-[11px]",
  "[&_ul,&_ol]:mt-[5px] [&_ul,&_ol]:mb-3 [&_ul,&_ol]:pl-[21px]",
  "[&_li]:my-[3px] [&_li]:pl-0.5 [&_li::marker]:text-[#78aab2]",
  "[&_a]:text-[#126b7c] [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:text-[#0e4e5b]",
  "[&_:not(pre)>code]:rounded-[4px] [&_:not(pre)>code]:border [&_:not(pre)>code]:border-[#f0e4e7] [&_:not(pre)>code]:bg-[#f7f0f2] [&_:not(pre)>code]:px-[5px] [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:font-[family-name:Google_Sans,monospace] [&_:not(pre)>code]:text-[11px] [&_:not(pre)>code]:text-[#8f4556]",
  "[&_blockquote]:my-[10px] [&_blockquote]:border-l-2 [&_blockquote]:border-[#a9d0d6] [&_blockquote]:py-[3px] [&_blockquote]:pr-0 [&_blockquote]:pl-[11px] [&_blockquote]:text-[#637a81]",
  "[&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_table]:border-collapse [&_table]:text-[11px]",
  "[&_th,&_td]:border [&_th,&_td]:border-[#dce7e9] [&_th,&_td]:px-2 [&_th,&_td]:py-1.5 [&_th,&_td]:text-left",
  "[&_th]:bg-[#f4f8f9] [&_th]:text-ink-2",
  "[&_pre]:my-[10px] [&_pre]:mb-3 [&_pre]:max-w-full [&_pre]:overflow-x-auto [&_pre]:rounded-[7px] [&_pre]:bg-[#18323d] [&_pre]:p-3 [&_pre]:font-[family-name:Google_Sans,monospace] [&_pre]:text-[11px] [&_pre]:leading-[1.6] [&_pre]:text-[#dcecef] [&_pre]:[tab-size:2]",
  "[&_pre_code]:whitespace-pre [&_pre_code]:font-[inherit] [&_pre_code]:text-[inherit]",
].join(" ");

function TooltipIconButton({
  label,
  children,
  onClick,
  disabled,
  className = "",
  type = "button",
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  type?: "button" | "submit";
}) {
  const inner = (
    <>
      {children}
      <span className={tooltipClass} role="tooltip">
        {label}
      </span>
    </>
  );
  const shared = {
    className: `${tooltipButtonClass} ${className}`,
    "aria-label": label,
    onClick,
    disabled,
  };
  return type === "submit" ? (
    <button type="submit" {...shared}>
      {inner}
    </button>
  ) : (
    <button type="button" {...shared}>
      {inner}
    </button>
  );
}

function AssistantMarkdown({ text }: { text: string }) {
  const html = useMemo(() => marked.parse(text, { async: false }), [text]);
  return (
    <div className={markdownClass}>
      <RichMarkdown html={html} />
    </div>
  );
}

function AttachmentPreview({ attachment, onRemove }: { attachment: ChatAttachment; onRemove?: () => void }) {
  const isImage = attachment.mimeType.startsWith("image/");
  return (
    <div
      className={`relative flex h-12 shrink-0 items-center gap-2 rounded-[7px] border border-[#e1e9eb] bg-surface-3 px-[7px] py-[5px] ${
        isImage ? "w-[170px] min-w-[170px]" : "w-[150px] min-w-[150px]"
      }`}
    >
      {isImage ? (
        <img
          className="size-9 rounded-[4px] bg-[#edf3f4] object-cover"
          src={attachment.dataUrl}
          alt={attachment.name}
        />
      ) : (
        <span className="grid size-8 flex-[0_0_32px] place-items-center rounded-[5px] bg-[#e8f3f4] text-[#347987]">
          <FileText size={17} />
        </span>
      )}
      <span
        className="grid min-w-0 flex-1 gap-[2px] truncate text-[9px] font-semibold text-[#36545e] [&_small]:text-[9px] [&_small]:font-normal [&_small]:text-[#84969b]"
        title={attachment.name}
      >
        {attachment.name}
        <small>{formatBytes(attachment.size)}</small>
      </span>
      {onRemove && (
        <TooltipIconButton
          className="size-[22px]! flex-[0_0_22px]!"
          label={`Remove ${attachment.name}`}
          onClick={onRemove}
        >
          <X size={14} />
        </TooltipIconButton>
      )}
    </div>
  );
}

function formatBytes(bytes = 0) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function PartImage({ data, mimeType, alt = "Diagram attachment" }: { data: string; mimeType: string; alt?: string }) {
  const src = data.startsWith("data:") ? data : `data:${mimeType};base64,${data}`;
  return (
    <a
      className="relative mt-1 mb-[10px] block w-[min(100%,300px)] overflow-hidden rounded-[7px] border border-[#dce7e9] bg-[#f4f8f9]"
      href={src}
      target="_blank"
      rel="noreferrer"
      aria-label={`Open ${alt}`}
    >
      <img className="m-auto block max-h-[240px] max-w-full object-contain" src={src} alt={alt} loading="lazy" />
      <span className="flex items-center gap-[5px] border-t border-[#e6edef] bg-[#f8fafb] px-2 py-1.5 text-[9px] text-[#60777e]">
        <ImageIcon size={13} /> Open image
      </span>
    </a>
  );
}

function ToolCallCard({ part }: { part: Extract<ChatPart, { type: "tool-call" }> }) {
  const title = toolLabel(part.name);
  const status = part.status ?? "done";
  return (
    <details className={`group bg-white ${toolPanelClass}`} open={status === "running" || status === "error"}>
      <summary className={`text-[#42606a] ${toolSummaryClass}`}>
        <span
          className={`size-[7px] rounded-full ${
            status === "running"
              ? "animate-assistant-pulse bg-[#c8953c]"
              : status === "error"
                ? "bg-[#c24e4e]"
                : "bg-[#4b9b71]"
          }`}
        />
        <span>{status === "running" ? `${title}…` : status === "error" ? `${title} failed` : title}</span>
        <ChevronDown className={toolChevronClass} size={14} />
      </summary>
      <div className="grid gap-[7px] border-t border-[#e8eef0] p-2">
        {part.args !== undefined && (
          <pre className="m-0 max-h-[140px] overflow-auto rounded-[4px] bg-[#f6f9fa] p-2 font-[Google_Sans,monospace] text-[10px] leading-[1.5] whitespace-pre-wrap text-[#526b73]">
            {JSON.stringify(part.args, null, 2)}
          </pre>
        )}
        {part.result?.map((result) =>
          result.type === "text" ? (
            <div
              className={`max-h-[160px] overflow-auto text-[10px] leading-[1.5] whitespace-pre-wrap ${
                status === "error" ? "text-[#a33a3a]" : "text-[#5b737a]"
              }`}
              key={partKey(result)}
            >
              {result.text}
            </div>
          ) : result.type === "image" ? (
            <PartImage key={partKey(result)} data={result.data} mimeType={result.mimeType} alt="Diagram export" />
          ) : null,
        )}
        {!part.result?.length && status === "running" && <span className="text-[10px] text-[#809297]">Working…</span>}
      </div>
    </details>
  );
}

function partKey(part: ChatPart): string {
  switch (part.type) {
    case "text":
      return `text-${part.text.slice(0, 64)}`;
    case "reasoning":
      return `reasoning-${part.text.slice(0, 64)}`;
    case "tool-call":
      return `tool-${part.id}`;
    case "image":
      return `image-${part.data.slice(0, 64)}`;
    case "file":
      return `file-${part.name}`;
  }
}

type ChatDropEvent = {
  preventDefault: () => void;
  dataTransfer: DataTransfer;
};

const toolLabels = {
  read_diagram: "Read diagram",
  edit_diagram: "Edited diagram",
  look_diagram: "Viewed diagram",
} as const;

function toolLabel(name: string) {
  switch (name) {
    case "read_diagram":
    case "edit_diagram":
    case "look_diagram":
      return toolLabels[name];
    default:
      return `Used ${name.replaceAll("_", " ") || "diagram tool"}`;
  }
}

function MessageParts({ parts, className = "" }: { parts: Array<ChatPart>; className?: string }) {
  type ToolCall = Extract<ChatPart, { type: "tool-call" }>;
  const groups: Array<{ type: "part"; part: ChatPart } | { type: "tools"; parts: [ToolCall, ...Array<ToolCall>] }> = [];
  for (const part of parts) {
    if (part.type === "tool-call") {
      const last = groups.at(-1);
      if (last?.type === "tools") {
        last.parts.push(part);
      } else {
        groups.push({ type: "tools", parts: [part] });
      }
    } else {
      groups.push({ type: "part", part });
    }
  }
  return (
    <div className={`text-xs leading-[1.65] wrap-anywhere ${className}`}>
      {groups.map((group) => {
        if (group.type === "tools") {
          return (
            <details className={`group mb-3 bg-[#f8fafb] ${toolPanelClass}`} key={`tools-${group.parts[0].id}`}>
              <summary className={`bg-[#f6f9fa] text-[#49636c] ${toolSummaryClass}`}>
                <span className="grid size-[19px] place-items-center rounded-full bg-[#e7f3ed] text-[#397b60]">
                  <Check size={12} />
                </span>
                {group.parts.length === 1 ? "Used 1 tool" : `Used ${group.parts.length} tools`}
                <ChevronDown className={toolChevronClass} size={14} />
              </summary>
              <div className="grid gap-[6px] px-[7px] pt-0 pb-[7px]">
                {group.parts.map((part) => (
                  <ToolCallCard key={part.id} part={part} />
                ))}
              </div>
            </details>
          );
        }
        const { part } = group;
        if (part.type === "text") {
          return <AssistantMarkdown key={partKey(part)} text={part.text} />;
        }
        if (part.type === "reasoning") {
          return (
            <details className={`group mb-[10px] bg-[#f8fafb] ${toolPanelClass}`} key={partKey(part)}>
              <summary className={toolSummaryClass}>
                <span className="text-[14px] text-[#758e94]">✳</span>Reasoning
                <ChevronDown className={toolChevronClass} size={14} />
              </summary>
              <div className="border-t border-[#e5edef] px-[11px] py-[9px] text-[11px] text-muted-3">
                <AssistantMarkdown text={part.text} />
              </div>
            </details>
          );
        }
        if (part.type === "image") {
          return (
            <PartImage
              key={partKey(part)}
              data={part.data}
              mimeType={part.mimeType}
              {...(part.alt === undefined ? {} : { alt: part.alt })}
            />
          );
        }
        if (part.type === "file") {
          const fileClass =
            "flex min-w-0 items-center gap-[9px] rounded-control border border-[#dce7e9] bg-white px-[10px] py-2 text-[10px] text-[#47616a] no-underline [&>span]:grid [&>span]:min-w-0 [&>span]:gap-[2px] [&>span]:[overflow-wrap:anywhere] [&_small]:text-[9px] [&_small]:text-[#839398]";
          return part.dataUrl ? (
            <a
              className={`${fileClass} hover:border-[#a8d0d6]`}
              href={part.dataUrl}
              download={part.name}
              key={partKey(part)}
            >
              <FileText size={15} />
              <span>
                {part.name}
                <small>
                  {part.mimeType ?? "File"}
                  {part.size ? ` · ${formatBytes(part.size)}` : ""} · Download
                </small>
              </span>
            </a>
          ) : (
            <div className={fileClass} key={partKey(part)}>
              <FileText size={15} />
              <span>
                {part.name}
                <small>
                  {part.mimeType ?? "File"}
                  {part.size ? ` · ${formatBytes(part.size)}` : ""}
                </small>
              </span>
            </div>
          );
        }
        return null;
      })}
    </div>
  );
}

function onComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }
}

const starterPrompts = [
  "Explain this architecture",
  "Find duplicate or disconnected shapes",
  "Check spacing and alignment",
];
const followUpPrompts = ["Check the diagram for overlaps", "Explain the main flow", "Review the connections"];

const promptButtonClass =
  "inline-flex min-h-[34px] cursor-pointer items-center gap-2 rounded-full border border-[#dce7e9] bg-white px-[10px] py-[7px] text-left text-[10px] text-[#35545e] transition-[background-color,border-color,color] duration-150 hover:border-[#a8d0d6] hover:bg-[#f2f9fa] hover:text-[#145e6d] motion-reduce:transition-none";

export function AssistantChat({
  messages,
  busy,
  input,
  attachments,
  error,
  onInputChange,
  onAttachmentsChange,
  onSend,
  onStop,
}: AssistantChatProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [attachmentError, setAttachmentError] = useState("");
  const wasAtBottom = useRef(true);
  const latestAssistantIndex = messages.map((message) => message.role).lastIndexOf("assistant");
  const hasLatestAssistant = latestAssistantIndex === messages.length - 1 && !busy;

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }
    if (wasAtBottom.current) {
      viewport.scrollTo({ top: viewport.scrollHeight, behavior: "smooth" });
    }
  }, []);

  const handleFiles = useCallback(
    async (files: FileList | Array<File>) => {
      const next: Array<ChatAttachment> = [];
      const rejected: Array<string> = [];
      for (const file of Array.from(files)) {
        const isImage = file.type.startsWith("image/");
        const isText =
          file.type.startsWith("text/") ||
          /\.(txt|md|markdown|json|csv|xml|yaml|yml|log|ts|tsx|js|jsx|css|html|sql)$/i.test(file.name);
        if (!isImage && !isText) {
          rejected.push(`${file.name}: unsupported file type`);
          continue;
        }
        const sizeLimit = isText ? 1024 * 1024 : 8 * 1024 * 1024;
        if (file.size > sizeLimit) {
          rejected.push(`${file.name}: over the ${isText ? "1 MB text" : "8 MB image"} limit`);
          continue;
        }
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(file);
        }).catch(() => "");
        if (!dataUrl) {
          continue;
        }
        const textContent = isText ? await file.text() : undefined;
        const attachment: ChatAttachment = {
          id: crypto.randomUUID(),
          name: file.name,
          mimeType: file.type || (isText ? "text/plain" : "application/octet-stream"),
          size: file.size,
          dataUrl,
        };
        if (textContent !== undefined) {
          attachment.textContent = textContent;
        }
        next.push(attachment);
      }
      if (next.length) {
        onAttachmentsChange([...attachments, ...next]);
      }
      setAttachmentError(rejected.join(". "));
    },
    [attachments, onAttachmentsChange],
  );

  const onFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.currentTarget.files) {
      void handleFiles(event.currentTarget.files);
    }
    event.currentTarget.value = "";
  };
  const onDrop = useCallback(
    (event: ChatDropEvent) => {
      event.preventDefault();
      setDragActive(false);
      void handleFiles(event.dataTransfer.files);
    },
    [handleFiles],
  );
  const onDropRef = useRef(onDrop);
  useEffect(() => {
    onDropRef.current = onDrop;
  }, [onDrop]);
  useEffect(() => {
    const onDragEnter = (event: globalThis.DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) {
        return;
      }
      event.preventDefault();
      setDragActive(true);
    };
    const onDragOver = (event: globalThis.DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) {
        event.preventDefault();
      }
    };
    const onDropDocument = (event: globalThis.DragEvent) => {
      const dataTransfer = event.dataTransfer;
      if (!dataTransfer?.types.includes("Files")) {
        return;
      }
      onDropRef.current({ preventDefault: () => event.preventDefault(), dataTransfer });
    };
    document.addEventListener("dragenter", onDragEnter);
    document.addEventListener("dragover", onDragOver);
    document.addEventListener("drop", onDropDocument);
    return () => {
      document.removeEventListener("dragenter", onDragEnter);
      document.removeEventListener("dragover", onDragOver);
      document.removeEventListener("drop", onDropDocument);
    };
  }, []);
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (busy || (!input.trim() && attachments.length === 0)) {
      return;
    }
    onSend(input, attachments);
  };

  const suggestions = messages.length === 0 ? starterPrompts : followUpPrompts;
  return (
    <div className={`relative flex min-h-0 flex-1 flex-col ${dragActive ? "bg-[#f5fbfc]" : "bg-white"}`}>
      <div
        className="relative min-h-0 flex-1 overflow-auto overscroll-contain scroll-smooth px-[18px] pt-[22px] pb-[18px] motion-reduce:scroll-auto"
        ref={viewportRef}
        onScroll={(event) => {
          const viewport = event.currentTarget;
          const distanceToBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
          wasAtBottom.current = distanceToBottom < 100;
          setShowScrollButton(distanceToBottom > 160);
        }}
        aria-live="polite"
      >
        {messages.length === 0 && (
          <div className="flex min-h-full flex-col items-center justify-center px-1 pt-4 pb-[34px] text-center">
            <span className="grid size-[42px] place-items-center rounded-[13px] border border-[#d6ebed] bg-[#eaf5f6] text-brand">
              <ImageIcon size={18} />
            </span>
            <h2 className="mt-4 mb-1.5 text-lg font-[650] tracking-[-0.025em] text-[#203b45]">
              What are you designing?
            </h2>
            <p className="m-0 max-w-[270px] text-xs leading-[1.55] text-[#72858b]">
              Explore your architecture, refine the layout, or ask for a diagram edit.
            </p>
            <div className="mt-5 flex w-full flex-wrap justify-center gap-2">
              {suggestions.map((prompt) => (
                <button className={promptButtonClass} type="button" key={prompt} onClick={() => onSend(prompt, [])}>
                  {prompt}
                  <span className="text-xs text-[#82a3aa]">↗</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((message) => (
          <article key={message.id} className="m-0 mb-5 max-w-full">
            <div
              className={`m-0 mb-1.5 flex items-center gap-[7px] text-[10px] font-bold tracking-[0.035em] ${
                message.role === "assistant" ? "text-brand" : "text-[#74888e]"
              }`}
            >
              <span>{message.role === "user" ? "You" : "Archboard assistant"}</span>
            </div>
            <MessageParts
              parts={message.parts}
              className={
                message.role === "user"
                  ? "inline-flex max-w-[94%] flex-col items-start gap-[7px] rounded-[4px_12px_12px_12px] border border-[#e1f0f1] bg-brand-soft px-3 py-[10px] text-[#25434d]"
                  : "text-ink-2"
              }
            />
            {message.status && (
              <small className="mt-1.5 block text-[10px] leading-[1.5] text-[#8a6767]">{message.status}</small>
            )}
          </article>
        ))}
        {busy && (
          <div className="my-1 mb-[14px] flex items-center gap-2 text-[11px] text-[#60777e]" role="status">
            <span className="size-[7px] animate-assistant-pulse rounded-full bg-[#3e91a0] motion-reduce:animate-none" />
            Thinking through your diagram…{" "}
            <button
              className="ml-auto cursor-pointer rounded-[5px] border border-[#dce7e9] bg-white px-[9px] py-[5px] text-[10px] text-[#60777e] hover:border-[#a8d0d6] hover:text-brand"
              type="button"
              onClick={onStop}
            >
              Stop
            </button>
          </div>
        )}
        {hasLatestAssistant && (
          <section
            className="mt-[-2px] mb-[15px] flex w-full flex-wrap justify-start gap-2"
            aria-label="Suggested follow-up prompts"
          >
            {followUpPrompts.map((prompt) => (
              <button className={promptButtonClass} type="button" key={prompt} onClick={() => onSend(prompt, [])}>
                {prompt}
              </button>
            ))}
          </section>
        )}
        {error && (
          <p className="m-0 bg-[#fff3f1] px-4 py-2 text-xs text-[#a32828]" role="alert">
            {error}
          </p>
        )}
      </div>
      {showScrollButton && (
        <TooltipIconButton
          className="absolute right-4 bottom-[116px] z-2 shadow-[0_2px_9px_rgb(23_49_61/0.14)]"
          label="Scroll to latest message"
          onClick={() => viewportRef.current?.scrollTo({ top: viewportRef.current.scrollHeight, behavior: "smooth" })}
        >
          <ArrowDown size={16} />
        </TooltipIconButton>
      )}
      {dragActive && (
        <div className="pointer-events-none absolute inset-2 z-4 grid place-items-center rounded-[10px] border-2 border-dashed border-[#79b8c2] bg-[rgb(234_245_246/0.94)] text-[13px] font-[650] text-brand">
          Drop images or text files to attach
        </div>
      )}
      <form
        className="grid flex-[0_0_auto] gap-2 border-t border-[#e8eef0] bg-white px-[13px] pt-[10px] pb-2"
        onSubmit={onSubmit}
      >
        {attachments.length > 0 && (
          <section className="flex gap-[7px] overflow-x-auto px-px pt-0 pb-[2px]" aria-label="Attachments">
            {attachments.map((attachment) => (
              <AttachmentPreview
                key={attachment.id}
                attachment={attachment}
                onRemove={() => onAttachmentsChange(attachments.filter((item) => item.id !== attachment.id))}
              />
            ))}
          </section>
        )}
        {attachmentError && (
          <p className="mx-[2px] my-0 text-[10px] leading-[1.4] text-[#a33a3a]" role="alert">
            {attachmentError}
          </p>
        )}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-[5px] rounded-[10px] border border-[#d4e0e3] bg-white p-[7px] transition-[border-color,box-shadow] duration-150 focus-within:border-[#70b4bf] focus-within:shadow-[0_0_0_3px_rgb(23_107_125/0.09)]">
          <textarea
            className="max-h-[140px] min-h-[38px] w-full resize-y border-0 bg-transparent px-[9px] py-2 text-xs leading-[1.5] text-[#243e48] outline-0 placeholder:text-[#94a4a8] focus:outline-0"
            aria-label="Message"
            placeholder="Message the assistant…"
            value={input}
            onChange={(event) => onInputChange(event.target.value)}
            onKeyDown={onComposerKeyDown}
            rows={1}
          />
          <div className="flex items-center gap-[5px] pb-px">
            <TooltipIconButton
              label="Attach image or text file"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
            >
              <Paperclip size={17} />
            </TooltipIconButton>
            <input
              ref={fileRef}
              className="hidden"
              type="file"
              accept="image/*,.txt,.md,.markdown,.json,.csv,.xml,.yaml,.yml,.log,.ts,.tsx,.js,.jsx,.css,.html,.sql"
              multiple
              onChange={onFileInput}
            />
            {busy ? (
              <TooltipIconButton
                className="border-[#b84b4b]! bg-[#b84b4b]! text-white! hover:enabled:bg-[#9e3737]! hover:enabled:text-white!"
                label="Stop response"
                onClick={onStop}
              >
                <Square size={13} fill="currentColor" />
              </TooltipIconButton>
            ) : (
              <TooltipIconButton
                type="submit"
                className="border-brand! bg-brand! text-white! hover:enabled:bg-[#125766]! hover:enabled:text-white! disabled:border-[#a8b9bd]! disabled:bg-[#a8b9bd]! disabled:text-[#f4f7f7]!"
                label="Send message"
                onClick={() => {}}
                disabled={!input.trim() && attachments.length === 0}
              >
                <Send size={16} />
              </TooltipIconButton>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
