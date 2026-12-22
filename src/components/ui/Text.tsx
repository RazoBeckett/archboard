import { Input as InputPrimitive } from "@base-ui/react/input";
import type { InputHTMLAttributes, Ref } from "react";

const variants = {
  default: "px-ui-9 py-2 text-ui-11",
  outlined: "px-3 py-2 text-sm font-normal",
  suffix: "py-2 pr-[21px] pl-2 text-center text-ui-11",
  spacious: "px-ui-11 py-2.5 text-ui-13 leading-normal",
  compact: "px-1.5 py-ui-5 text-right text-ui-11 leading-[14px]",
};
type TextProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className"> & {
  ref?: Ref<HTMLInputElement>;
  variant?: keyof typeof variants;
};

export function Text({ ref, variant = "default", ...props }: TextProps) {
  return (
    <InputPrimitive
      {...props}
      ref={ref}
      className={`w-full min-w-0 rounded-(--ui-radius) border border-(--control-border) bg-(--surface-control) text-(--control-text) focus:border-(--control-border-hover) focus:shadow-(--control-focus-ring) focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--control-border-hover) ${variants[variant]}`}
    />
  );
}
