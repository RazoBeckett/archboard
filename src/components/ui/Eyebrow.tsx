import type { ReactNode } from "react";

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <span className="mb-1 block tracking-[1.4px] text-ui-slate-250 uppercase [font:var(--text-ui-10)_'Google_Sans',_monospace] dark:text-(--text-secondary)">
      {children}
    </span>
  );
}
