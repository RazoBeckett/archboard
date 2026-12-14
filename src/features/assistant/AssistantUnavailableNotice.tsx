import { ArrowUpRight, Sparkles } from "lucide-react";

import { ARCHBOARD_GITHUB_URL, ASSISTANT_DISABLED_MESSAGE } from "./assistant.constants";

export function AssistantUnavailableNotice() {
  return (
    <section className="assistant-unavailable" role="status" aria-label="Assistant unavailable in hosted demo">
      <div className="assistant-unavailable-card">
        <span className="assistant-unavailable-icon" aria-hidden="true">
          <Sparkles size={24} strokeWidth={1.8} />
        </span>
        <span className="assistant-unavailable-eyebrow">LOCAL WORKSPACE FEATURE</span>
        <h2>Build with an AI assistant</h2>
        <p>{ASSISTANT_DISABLED_MESSAGE}</p>
        <a
          className="assistant-unavailable-action"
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
