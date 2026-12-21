import type { Ref, TextareaHTMLAttributes } from "react";

type TextareaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className"> & {
  ref?: Ref<HTMLTextAreaElement>;
};

export function Textarea({ ref, ...props }: TextareaProps) {
  return (
    <textarea
      {...props}
      ref={ref}
      className={`w-full resize-y rounded-(--ui-radius) border border-(--control-border) bg-(--surface-control) px-[9px] py-2 text-[11px] leading-[1.5] text-(--control-text) focus:border-(--control-border-hover) focus:shadow-(--control-focus-ring) focus-visible:[outline:2px_solid_var(--control-border-hover)] focus-visible:[outline-offset:1px]`}
    />
  );
}
