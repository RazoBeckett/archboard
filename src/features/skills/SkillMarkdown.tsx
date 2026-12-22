import type { ReactNode } from "react";

export function SkillMarkdown({ editor = false, children }: { editor?: boolean; children: ReactNode }) {
  return (
    <div
      className={`max-h-[calc(min(88vh,_960px)_-_76px)] overflow-auto text-ui-14 leading-[1.7] text-[#273f48] max-[600px]:max-h-[calc(92vh_-_76px)] [&_a]:text-ui-teal-840 [&_a]:[text-underline-offset:2px] [&_a]:[text-decoration:underline] [&_blockquote]:m-[0.8em_0] [&_blockquote]:pl-3.5 [&_blockquote]:text-ui-slate-280 [&_blockquote]:[border-left:3px_solid_var(--color-ui-teal-520)] [&_code]:rounded-[4px] [&_code]:bg-ui-teal-160 [&_code]:p-[0.12em_0.35em] [&_code]:[font-size:0.9em] [&_code]:text-[#153f4b] [&_h1]:m-[1.7em_0_0.6em] [&_h1]:[font-size:1.8em] [&_h1]:leading-[1.3] [&_h1]:text-ui-blue-210 [&_h2]:m-[1.7em_0_0.6em] [&_h2]:pb-[0.3em] [&_h2]:[font-size:1.4em] [&_h2]:leading-[1.3] [&_h2]:text-ui-blue-210 [&_h2]:[border-bottom:1px_solid_var(--color-ui-teal-240)] [&_h3]:m-[1.7em_0_0.6em] [&_h3]:[font-size:1.15em] [&_h3]:leading-[1.3] [&_h3]:text-ui-blue-210 [&_h4]:m-[1.7em_0_0.6em] [&_h4]:leading-[1.3] [&_h4]:text-ui-blue-210 [&_ol]:m-[0.8em_0] [&_ol]:pl-[1.6em] [&_p]:m-[0.8em_0] [&_pre]:overflow-auto [&_pre]:rounded-[10px] [&_pre]:bg-ui-teal-70 [&_pre]:p-4 [&_pre]:[border:1px_solid_var(--color-ui-teal-330)] [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_table]:block [&_table]:w-[max-content] [&_table]:max-w-full [&_table]:[border-collapse:collapse] [&_table]:overflow-auto [&_td]:p-[7px_10px] [&_td]:text-left [&_td]:[border:1px_solid_var(--color-ui-teal-330)] [&_th]:bg-ui-teal-70 [&_th]:p-[7px_10px] [&_th]:text-left [&_th]:[border:1px_solid_var(--color-ui-teal-330)] [&_ul]:m-[0.8em_0] [&_ul]:pl-[1.6em] ${editor ? "min-h-[360px] rounded-lg border border-ui-teal-470 p-3 font-normal" : "p-[24px_clamp(20px,_5vw,_48px)_40px]"}`}
      aria-label={editor ? "Rendered Markdown preview" : undefined}
      aria-live={editor ? undefined : "polite"}
    >
      {children}
    </div>
  );
}
