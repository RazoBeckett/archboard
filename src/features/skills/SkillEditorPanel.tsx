import { Effect } from "effect";
import { Save } from "lucide-react";
import { marked } from "marked";
import { useRef, useState } from "react";

import { RichMarkdown } from "../../components/richText";
import { Button } from "../../components/ui/Button";
import { Segmented } from "../../components/ui/Segmented";
import { Text } from "../../components/ui/Text";
import { SkillMarkdown } from "./SkillMarkdown";
import { SkillError } from "./skills-api";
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

  const uploadMarkdown = (file: File | undefined) => {
    if (!file) {
      return;
    }
    if (!file.name.toLocaleLowerCase().endsWith(".md")) {
      setFileError("Choose a Markdown (.md) file.");
      return;
    }
    const read = Effect.gen(function* () {
      const content = yield* Effect.tryPromise({
        try: () => file.text(),
        catch: (cause) =>
          new SkillError({ message: "Could not read that file. Please try another Markdown file.", cause }),
      }).pipe(Effect.withSpan("skills.readMarkdown"));
      onChange({ ...draft, content });
      setFileError("");
    });
    Effect.runFork(read.pipe(Effect.catch((error) => Effect.sync(() => setFileError(error.message)))));
  };

  return (
    <section
      className="mt-8 rounded-2xl border border-ui-teal-420 bg-white p-5 shadow-sm sm:p-7"
      aria-label="Skill editor"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold">Skill editor</h2>
          <p className="mt-1 text-sm text-ui-slate-280">Write Markdown and save versions as drafts.</p>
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
            className="min-h-[360px] rounded-lg border border-ui-teal-470 p-3 font-mono text-sm leading-6 font-normal"
            value={draft.content}
            onChange={(event) => onChange({ ...draft, content: event.target.value })}
          />
        ) : (
          <SkillMarkdown editor>
            <RichMarkdown html={renderedMarkdown} />
          </SkillMarkdown>
        )}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" type="button" disabled={isBusy} onClick={onSave}>
          <Save size={16} aria-hidden="true" /> Save draft
        </Button>
        <span className="self-center text-xs text-ui-slate-160">
          {isHosted
            ? `Hosted account: ${savedFileCount} of 2 skill files used; versions are unlimited.`
            : "Local drafts are saved on this device with no skill count limit."}
        </span>
      </div>
    </section>
  );
}
