import type { ReactNode } from "react";

export function Segmented({
  children,
  label,
  size = "default",
}: {
  children: ReactNode;
  label: string;
  size?: "default" | "icon" | "compact";
}) {
  return (
    <div
      className={`segmented flex items-stretch gap-2 overflow-visible dark:bg-transparent [&_button]:min-w-0 [&_button]:flex-1 [&_button]:rounded-(--ui-radius) [&_button]:bg-(--surface-panel) [&_button]:p-[7px_4px] [&_button]:text-[10px] [&_button]:text-(--text-secondary) [&_button]:[border:1px_solid_var(--control-border)] dark:[&_button]:border-(--border-subtle) dark:[&_button]:bg-(--surface-panel) dark:[&_button]:text-(--text-secondary) [&_button.active]:border-[#a7d1d7] [&_button.active]:bg-[#eaf6f7] [&_button.active]:font-bold [&_button.active]:text-[#17677a] dark:[&_button.active]:border-(--control-border-hover) dark:[&_button.active]:bg-(--surface-hover) dark:[&_button.active]:text-(--text-primary) ${size === "icon" ? "[&_button]:grid [&_button]:h-[29px] [&_button]:w-[33px] [&_button]:place-items-center" : size === "compact" ? "[&_button]:whitespace-nowrap" : ""}`}
      role="group"
      aria-label={label}
    >
      {children}
    </div>
  );
}
