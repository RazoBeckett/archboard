import type { ReactNode } from "react";

type HeadingProps = { id?: string; children: ReactNode; size?: "default" | "section" | "compact" };

export function Heading({ id, children, size = "default" }: HeadingProps) {
  return (
    <h2
      id={id}
      className={`m-0 text-(--text-primary) ${size === "section" ? "text-lg leading-6 font-bold tracking-[-0.6px]" : size === "compact" ? "text-xs leading-[18px] font-[650] tracking-normal" : "text-[18px] leading-normal tracking-[-0.6px]"}`}
    >
      {children}
    </h2>
  );
}
