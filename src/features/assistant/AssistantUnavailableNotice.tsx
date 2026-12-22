import { ArrowUpRight, Sparkles } from "lucide-react";

import { Heading } from "../../components/ui/Heading";
import { ARCHBOARD_GITHUB_URL, ASSISTANT_DISABLED_MESSAGE } from "./assistant.constants";

export function AssistantUnavailableNotice() {
  return (
    <section
      className="grid min-h-full [flex:1_1_auto] place-items-center p-[clamp(18px,_4vw,_36px)]"
      role="status"
      aria-label="Assistant unavailable in hosted demo"
    >
      <div className="grid w-[min(100%,_440px)] [justify-items:center] gap-3.5 rounded-[20px] bg-(--surface-control) p-[clamp(22px,_5vw,_32px)] text-center text-(--text-primary) shadow-[0_16px_36px_rgb(23_49_61_/_8%)] [border:1px_solid_var(--border-subtle)] [&_h2]:m-0 [&_h2]:max-w-85 [&_h2]:text-[21px] [&_h2]:leading-[1.2] [&_h2]:[font-weight:650] [&_h2]:tracking-[-0.025em] [&_h2]:text-(--text-primary) [&_p]:m-0 [&_p]:max-w-87.5 [&_p]:text-[12px] [&_p]:leading-[1.6] [&_p]:text-(--text-secondary)">
        <span
          className="grid h-14 w-14 place-items-center rounded-[18px] bg-(--surface-hover) text-(--button-hover-color) shadow-[0_6px_16px_rgb(23_49_61_/_8%)] [border:1px_solid_var(--border-subtle)]"
          aria-hidden="true"
        >
          <Sparkles size={24} strokeWidth={1.8} />
        </span>
        <span className="rounded-full bg-(--surface-hover) p-[5px_9px] text-[9px] leading-[1] font-bold tracking-[0.09em] text-(--button-hover-color) [border:1px_solid_var(--border-subtle)]">
          LOCAL WORKSPACE FEATURE
        </span>
        <Heading>Build with an AI assistant</Heading>
        <p>{ASSISTANT_DISABLED_MESSAGE}</p>
        <a
          className="mt-0.5 inline-flex min-h-10 items-center justify-center gap-2 rounded-(--ui-radius) bg-(--button-primary-background) p-[0_15px] text-[12px] [font-weight:650] text-white shadow-[0_5px_14px_rgb(23_107_125_/_16%)] [border:1px_solid_var(--button-primary-background)] [text-decoration:none] [transition:var(--control-transition),_transform_0.15s_ease] hover:[transform:translateY(-1px)] hover:border-(--button-primary-hover-background) hover:bg-(--button-primary-hover-background) hover:text-white hover:shadow-[0_7px_18px_rgb(23_107_125_/_20%)] focus-visible:[outline:2px_solid_var(--control-border-hover)] focus-visible:[outline-offset:3px] active:[transform:translateY(0)] [&_svg]:[flex:0_0_auto]"
          href={ARCHBOARD_GITHUB_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span>Open Archboard on GitHub</span>
          <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
