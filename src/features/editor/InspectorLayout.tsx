import type { ReactNode } from "react";
export function EditorError({ children }: { children: ReactNode }) {
  return (
    <p className="m-0 rounded-(--ui-radius) bg-ui-rose-40 p-[8px_9px] text-ui-rose-110 [border:1px_solid_var(--color-ui-rose-50)] [font:var(--text-ui-10)_/_1.4_'Google_Sans',_monospace]">
      {children}
    </p>
  );
}
export function EditorHint({ children }: { children: ReactNode }) {
  return (
    <p className="helper [margin:-5px_0_0] text-ui-10 [line-height:1.55] text-ui-slate-90 dark:text-(--text-secondary) [.import-dialog>&]:m-[14px_0] [.live-share-panel>&]:m-[0_0_13px] [.share-panel>&]:m-[5px_0_0]">
      {children}
    </p>
  );
}
export function InspectorColumns({ children }: { children: ReactNode }) {
  return <div className="grid [min-width:0] [grid-template-columns:1fr_1fr] gap-ui-9">{children}</div>;
}
export function InspectorContent({ children }: { children: ReactNode }) {
  return (
    <div className="inspector-content grid [min-width:0] [scrollbar-width:none] gap-3.5 [overflow-x:hidden] [overflow-y:auto] pb-2.5 [&::-webkit-scrollbar]:hidden [&>*]:min-w-0 [.inspector-scroll_&]:overflow-visible [.inspector-scroll_&]:pb-0">
      {children}
    </div>
  );
}
