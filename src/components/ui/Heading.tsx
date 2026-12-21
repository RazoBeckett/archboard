import type { ReactNode } from "react";

type HeadingProps = { id?: string; children: ReactNode; size?: "default" | "large" };

export function Heading({ id, children, size = "default" }: HeadingProps) {
  return (
    <h2
      id={id}
      className={`m-0 tracking-[-0.6px] text-(--text-primary) ${size === "large" ? "text-2xl font-bold" : "text-lg"}`}
    >
      {children}
    </h2>
  );
}
