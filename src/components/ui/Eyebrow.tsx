import type { ReactNode } from "react";

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <span className="mb-1 block tracking-[1.4px] text-[#5f737a] uppercase [font:10px_'Google_Sans',_monospace] dark:text-(--text-secondary)">
      {children}
    </span>
  );
}
