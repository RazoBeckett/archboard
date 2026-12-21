import { Save } from "lucide-react";
import { marked } from "marked";
import { useRef, useState } from "react";

import { RichMarkdown } from "../../components/richText";
import { Button } from "../../components/ui/Button";
import { Segmented } from "../../components/ui/Segmented";
import { Text } from "../../components/ui/Text";
import type { SkillDraft } from "./skills.model";

type SkillEditorPanelProps = {
  draft: SkillDraft;
  isBusy: boolean;
  isHosted: boolean;
  savedFileCount: number;
  onChange: (draft: SkillDraft) => void;
  onClose: () => void;
  onSave: () => void;
};

export function SkillEditorPanel({
  draft,
  isBusy,
  isHosted,
  savedFileCount,
  onChange,
  onClose,
  onSave,
}: SkillEditorPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState("");
  const [markdownMode, setMarkdownMode] = useState<"text" | "md">("text");
  const renderedMarkdown = marked.parse(draft.content, { async: false });

  const uploadMarkdown = async (file: File | undefined) => {
    if (!file) {
      return;
    }
    if (!file.name.toLocaleLowerCase().endsWith(".md")) {
      setFileError("Choose a Markdown (.md) file.");
      return;
    }
    try {
      const content = await file.text();
      onChange({ ...draft, content });
      setFileError("");
    } catch {
      setFileError("Could not read that file. Please try another Markdown file.");
    }
  };

  return (
    <section
      className="mt-8 rounded-2xl border border-[#cfe0e3] bg-white p-5 shadow-sm sm:p-7"
      aria-label="Skill editor"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold">Skill editor</h2>
          <p className="mt-1 text-sm text-[#526a72]">Write Markdown and save versions as drafts.</p>
        </div>
        <Button type="button" variant="quiet" onClick={onClose}>
          Close
        </Button>
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold">
          Skill name
          <Text
            variant="outlined"
            maxLength={100}
            value={draft.name}
            onChange={(event) => onChange({ ...draft, name: event.target.value })}
          />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          Version
          <Text
            variant="outlined"
            maxLength={32}
            value={draft.version}
            onChange={(event) => onChange({ ...draft, version: event.target.value })}
          />
        </label>
      </div>
      <label className="mt-4 grid gap-1 text-sm font-semibold">
        Description
        <Text
          variant="outlined"
          maxLength={500}
          value={draft.description}
          onChange={(event) => onChange({ ...draft, description: event.target.value })}
        />
      </label>
      <div className="mt-4 grid gap-1 text-sm font-semibold">
        <div className="flex flex-wrap items-center gap-3">
          <span>Skill Markdown</span>
          <Button variant="link" type="button" onClick={() => fileInputRef.current?.click()}>
            <span>(Upload File)</span>
          </Button>
          <div className="ml-auto w-[112px]">
            <Segmented label="Markdown editor mode">
              <button
                type="button"
                aria-pressed={markdownMode === "text"}
                className={markdownMode === "text" ? "active" : ""}
                onClick={() => setMarkdownMode("text")}
              >
                Text
              </button>
              <button
                type="button"
                aria-pressed={markdownMode === "md"}
                className={markdownMode === "md" ? "active" : ""}
                onClick={() => setMarkdownMode("md")}
              >
                MD
              </button>
            </Segmented>
          </div>
          <input
            ref={fileInputRef}
            className="sr-only"
            type="file"
            accept=".md,text/markdown,text/plain"
            onChange={(event) => {
              void uploadMarkdown(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </div>
        {fileError && (
          <span className="text-xs font-normal text-red-700" role="alert">
            {fileError}
          </span>
        )}
        {markdownMode === "text" ? (
          <textarea
            className="min-h-[360px] rounded-lg border border-[#cbd9dc] p-3 font-mono text-sm leading-6 font-normal"
            value={draft.content}
            onChange={(event) => onChange({ ...draft, content: event.target.value })}
          />
        ) : (
          <div
            className="max-h-[calc(min(88vh,_960px)_-_76px)] min-h-[360px] overflow-auto rounded-lg border border-[#cbd9dc] p-3 text-[14px] leading-[1.7] font-normal text-[#273f48] max-[600px]:max-h-[calc(92vh_-_76px)] [&_a]:text-[#176b7d] [&_a]:[text-underline-offset:2px] [&_a]:[text-decoration:underline] [&_blockquote]:m-[0.8em_0] [&_blockquote]:pl-3.5 [&_blockquote]:text-[#526a72] [&_blockquote]:[border-left:3px_solid_#b9dce1] [&_code]:rounded-[4px] [&_code]:bg-[#edf3f4] [&_code]:p-[0.12em_0.35em] [&_code]:[font-size:0.9em] [&_code]:text-[#153f4b] [&_h1]:m-[1.7em_0_0.6em] [&_h1]:[font-size:1.8em] [&_h1]:leading-[1.3] [&_h1]:text-[#173746] [&_h2]:m-[1.7em_0_0.6em] [&_h2]:pb-[0.3em] [&_h2]:[font-size:1.4em] [&_h2]:leading-[1.3] [&_h2]:text-[#173746] [&_h2]:[border-bottom:1px_solid_#e3ebed] [&_h3]:m-[1.7em_0_0.6em] [&_h3]:[font-size:1.15em] [&_h3]:leading-[1.3] [&_h3]:text-[#173746] [&_h4]:m-[1.7em_0_0.6em] [&_h4]:leading-[1.3] [&_h4]:text-[#173746] [&_ol]:m-[0.8em_0] [&_ol]:pl-[1.6em] [&_p]:m-[0.8em_0] [&_pre]:overflow-auto [&_pre]:rounded-[10px] [&_pre]:bg-[#f5f8f8] [&_pre]:p-4 [&_pre]:[border:1px_solid_#dce5e7] [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_table]:block [&_table]:w-[max-content] [&_table]:max-w-full [&_table]:[border-collapse:collapse] [&_table]:overflow-auto [&_td]:p-[7px_10px] [&_td]:text-left [&_td]:[border:1px_solid_#dce5e7] [&_th]:bg-[#f5f8f8] [&_th]:p-[7px_10px] [&_th]:text-left [&_th]:[border:1px_solid_#dce5e7] [&_ul]:m-[0.8em_0] [&_ul]:pl-[1.6em]"
            aria-label="Rendered Markdown preview"
          >
            <RichMarkdown html={renderedMarkdown} />
          </div>
        )}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" type="button" disabled={isBusy} onClick={onSave}>
          <Save size={16} aria-hidden="true" /> Save draft
        </Button>
        <span className="self-center text-xs text-[#71878e]">
          {isHosted
            ? `Hosted account: ${savedFileCount} of 2 skill files used; versions are unlimited.`
            : "Local drafts are saved on this device with no skill count limit."}
        </span>
      </div>
    </section>
  );
}
