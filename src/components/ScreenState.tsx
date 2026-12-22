import type { ReactNode } from "react";
export function ScreenMessage({ children }: { children: ReactNode }) {
  return (
    <div className="grid [height:100vh] [width:100%] [place-items:center] text-center text-ui-16 text-ui-teal-710 [background:var(--color-ui-slate-10)] dark:bg-(--surface-page) dark:text-(--text-primary) [&_span]:block">
      {children}
    </div>
  );
}
export function ScreenStatus({ children }: { children: ReactNode }) {
  return (
    <div className="grid h-[100vh] w-[100vw] place-items-center text-ui-slate-230 [font:var(--text-ui-14)_'Google_Sans',_sans-serif] dark:bg-(--surface-page) dark:text-(--text-primary) dark:[&_code]:border-(--border-subtle) dark:[&_code]:bg-(--surface-control) dark:[&_code]:text-ui-teal-510">
      {children}
    </div>
  );
}
