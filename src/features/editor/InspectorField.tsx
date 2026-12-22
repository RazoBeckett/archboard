import { cloneElement, isValidElement, useId } from "react";
import type { ReactNode } from "react";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  const labelId = useId();
  const control = isValidElement<{ "aria-labelledby"?: string }>(children)
    ? cloneElement(children, { "aria-labelledby": labelId })
    : children;
  return (
    <div className="field grid [min-width:0] gap-1.5 [font-size:10px] [color:#788e95] [&_b]:font-normal [&_b]:text-[#71888f] [&_b]:[font:10px_'Google_Sans',_monospace] dark:[&>span]:text-(--text-secondary) [.color-gradient-stops>&]:min-w-0 [.color-row-gradient>&]:grid-rows-[auto_auto] [.color-row-gradient>&]:[row-gap:8px] [.color-row-gradient>&:first-child]:[grid-column:1_/_-1] [.color-row-gradient>&:first-child]:pb-3 [.color-row-gradient>&:first-child]:[border-bottom:1px_solid_var(--border-subtle)] [.color-row-gradient>&>.color-picker]:[grid-row:2] [.color-row-solid>&:has(.color-gradient-picker)]:[grid-column:1_/_-1] [.line-style-row_&>span]:whitespace-nowrap">
      <span id={labelId}>{label}</span>
      {control}
    </div>
  );
}

export function SectionLabel({ children, subtle = false }: { children: ReactNode; subtle?: boolean }) {
  return (
    <div
      className={
        subtle
          ? "pt-0.5 text-[10px] font-semibold text-[#71888f] dark:text-[#a6babf]"
          : "section-label mt-[5px] flex items-center gap-[9px] pt-[11px] tracking-[0.9px] text-[#58747d] uppercase [font:600_11px_'Google_Sans',_monospace] dark:text-(--text-secondary) [&::after]:hidden"
      }
    >
      {children}
    </div>
  );
}

export function InspectorTabButton({
  children,
  active,
  onClick,
}: {
  children: ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className="rounded-none border-b-2 border-transparent pb-[9px] text-[12px] leading-[18px] font-semibold text-(--text-secondary) capitalize hover:border-[#b9dce1] aria-selected:border-[#1d869b]"
    >
      {children}
    </button>
  );
}
