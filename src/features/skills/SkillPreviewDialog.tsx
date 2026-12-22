import { X } from "lucide-react";
import { marked } from "marked";
import { useEffect, useMemo, useRef, useState } from "react";

import { RichMarkdown } from "../../components/richText";
import { Button } from "../../components/ui/Button";
import { Heading } from "../../components/ui/Heading";
import type { SkillDownload } from "./skills.constants";
import type { SkillVersion } from "./skills.model";

type SkillContent = { status: "loading" } | { status: "ready"; markdown: string } | { status: "error" };

function removeFrontMatter(markdown: string) {
  return markdown.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "").trimStart();
}

type PreviewSkill = SkillDownload | SkillVersion;

function isSavedSkill(skill: PreviewSkill): skill is SkillVersion {
  return "content" in skill;
}

export function SkillPreviewDialog({ skill, onClose }: { skill: PreviewSkill; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [content, setContent] = useState<SkillContent>({ status: "loading" });
  const previewMarkdown = isSavedSkill(skill)
    ? removeFrontMatter(skill.content)
    : content.status === "ready"
      ? content.markdown
      : null;
  const renderedMarkdown = useMemo(
    () => (previewMarkdown === null ? "" : marked.parse(previewMarkdown, { async: false })),
    [previewMarkdown],
  );

  useEffect(() => {
    const element = dialog.current;
    if (!element || element.open) {
      return;
    }
    element.showModal();
    return () => {
      if (element.open) {
        element.close();
      }
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    if (isSavedSkill(skill)) {
      return () => controller.abort();
    }
    void fetch(skill.href, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Skill preview request failed (${response.status}).`);
        }
        return response.text();
      })
      .then((markdown) => setContent({ status: "ready", markdown: removeFrontMatter(markdown) }))
      .catch(() => {
        if (!controller.signal.aborted) {
          setContent({ status: "error" });
        }
      });
    return () => controller.abort();
  }, [skill]);

  return (
    <dialog
      ref={dialog}
      className="m-auto max-h-[min(88vh,_960px)] w-[min(920px,_calc(100vw_-_32px))] max-w-[none] overflow-hidden rounded-[18px] bg-white p-0 text-[#173746] shadow-[0_24px_80px_rgb(11_39_49_/_24%)] [border:1px_solid_#dce5e7] max-[600px]:max-h-[92vh] max-[600px]:w-[calc(100vw_-_20px)] max-[600px]:rounded-[14px] [&::backdrop]:[backdrop-filter:blur(3px)] [&::backdrop]:[background:rgb(10_28_38_/_56%)]"
      aria-labelledby="skill-preview-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          dialog.current?.close();
        }
      }}
    >
      <header className="sticky top-0 z-[1] flex items-center justify-between gap-4 bg-white p-[18px_22px] [border-bottom:1px_solid_#dce5e7] [&_h2]:m-0 [&_h2]:text-[16px] [&_h2]:[font-weight:750] [&_p]:m-[4px_0_0] [&_p]:text-[12px] [&_p]:text-[#71878e]">
        <div>
          <Heading id="skill-preview-title">
            {"name" in skill ? skill.name : "Diagram generation"} · {skill.version}
          </Heading>
          <p>{"status" in skill ? skill.status : skill.publishedAt ? "Published skill" : "Saved skill"}</p>
        </div>
        <Button variant="secondary" iconOnly type="button" aria-label="Close skill preview" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </Button>
      </header>
      <div
        className="max-h-[calc(min(88vh,_960px)_-_76px)] overflow-auto p-[24px_clamp(20px,_5vw,_48px)_40px] text-[14px] leading-[1.7] text-[#273f48] max-[600px]:max-h-[calc(92vh_-_76px)] [&_a]:text-[#176b7d] [&_a]:[text-underline-offset:2px] [&_a]:[text-decoration:underline] [&_blockquote]:m-[0.8em_0] [&_blockquote]:pl-3.5 [&_blockquote]:text-[#526a72] [&_blockquote]:[border-left:3px_solid_#b9dce1] [&_code]:rounded-[4px] [&_code]:bg-[#edf3f4] [&_code]:p-[0.12em_0.35em] [&_code]:[font-size:0.9em] [&_code]:text-[#153f4b] [&_h1]:m-[1.7em_0_0.6em] [&_h1]:[font-size:1.8em] [&_h1]:leading-[1.3] [&_h1]:text-[#173746] [&_h2]:m-[1.7em_0_0.6em] [&_h2]:pb-[0.3em] [&_h2]:[font-size:1.4em] [&_h2]:leading-[1.3] [&_h2]:text-[#173746] [&_h2]:[border-bottom:1px_solid_#e3ebed] [&_h3]:m-[1.7em_0_0.6em] [&_h3]:[font-size:1.15em] [&_h3]:leading-[1.3] [&_h3]:text-[#173746] [&_h4]:m-[1.7em_0_0.6em] [&_h4]:leading-[1.3] [&_h4]:text-[#173746] [&_ol]:m-[0.8em_0] [&_ol]:pl-[1.6em] [&_p]:m-[0.8em_0] [&_pre]:overflow-auto [&_pre]:rounded-[10px] [&_pre]:bg-[#f5f8f8] [&_pre]:p-4 [&_pre]:[border:1px_solid_#dce5e7] [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_table]:block [&_table]:w-[max-content] [&_table]:max-w-full [&_table]:[border-collapse:collapse] [&_table]:overflow-auto [&_td]:p-[7px_10px] [&_td]:text-left [&_td]:[border:1px_solid_#dce5e7] [&_th]:bg-[#f5f8f8] [&_th]:p-[7px_10px] [&_th]:text-left [&_th]:[border:1px_solid_#dce5e7] [&_ul]:m-[0.8em_0] [&_ul]:pl-[1.6em]"
        aria-live="polite"
      >
        {previewMarkdown === null && content.status === "loading" && <p role="status">Loading skill…</p>}
        {previewMarkdown === null && content.status === "error" && (
          <p role="alert">This skill preview could not be loaded.</p>
        )}
        {previewMarkdown !== null && <RichMarkdown html={renderedMarkdown} />}
      </div>
    </dialog>
  );
}
