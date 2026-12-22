import type { HTMLAttributes } from "react";

type ChatContainerScrollAnchorProps = HTMLAttributes<HTMLDivElement>;

export function ChatContainerScrollAnchor({ className = "", ...props }: ChatContainerScrollAnchorProps) {
  return (
    <div
      {...props}
      className={`h-[1px] w-full [flex:0_0_1px] [scroll-margin-top:16px] assistant-chat-scroll-anchor${className ? ` ${className}` : ""}`}
      aria-hidden="true"
    />
  );
}
