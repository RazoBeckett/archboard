import { Button as ButtonPrimitive } from "@base-ui/react/button";
import type { ButtonHTMLAttributes } from "react";

const variants = {
  ghost:
    "bg-transparent text-(--text-primary) enabled:hover:bg-(--surface-hover) enabled:hover:text-(--button-hover-color)",
  raised:
    "border-(--border-subtle) bg-(--surface-panel) text-(--button-hover-color) shadow-[0_5px_16px_rgb(24_47_54_/_12%)] enabled:hover:shadow-[0_7px_19px_rgb(24_47_54_/_16%)] enabled:hover:bg-(--surface-hover)",
  accent:
    "border-[#b9dce1] bg-[#edf7f8] text-[#176b7d] enabled:hover:bg-[#dff1f3] dark:border-[#4b6c73] dark:bg-[#2a4147] dark:text-[#b6e5eb] dark:enabled:hover:bg-[#34525a]",
  subtle: "border-[#cfe0e3] bg-[#f3f7f7] text-[#176b7d] enabled:hover:bg-[#edf7f8]",
  menu: "border-transparent bg-transparent text-(--text-primary) enabled:hover:bg-(--surface-hover) enabled:hover:text-(--button-hover-color)",
  pill: "border-(--border-subtle) bg-(--surface-panel) text-(--control-text) enabled:hover:bg-(--surface-hover)",
  secondary:
    "border-(--border-subtle) bg-(--surface-panel) text-(--text-primary) enabled:hover:border-(--control-border-hover) enabled:hover:bg-(--surface-hover)",
  primary:
    "border-(--button-primary-background) bg-(--button-primary-background) text-white enabled:hover:border-(--button-primary-hover-background) enabled:hover:bg-(--button-primary-hover-background)",
  destructive:
    "border-(--button-danger-background) bg-(--button-danger-background) text-white enabled:hover:border-(--button-danger-hover-background) enabled:hover:bg-(--button-danger-hover-background)",
  tinted: "border-[#d7eaed] bg-[#eaf6f7] text-[#176b7d] enabled:hover:bg-[#dff1f3]",
  quiet:
    "border-transparent bg-transparent text-(--text-secondary) enabled:hover:bg-(--surface-hover) enabled:hover:text-(--button-hover-color)",
  text: "bg-transparent px-0.5 text-xs text-[#176b7d] hover:underline dark:text-[#b6e5eb]",
  link: "border-transparent bg-transparent text-(--button-hover-color) underline underline-offset-2",
};
const sizes = {
  small: "min-h-8 px-2.5 text-xs",
  regular: "min-h-9 px-3 text-xs",
  compact: "min-h-[30px] px-[9px] py-1.5 text-[10px]",
  default: "min-h-[34px] px-[11px] py-[7px] text-xs",
  medium: "min-h-[38px] px-[13px] text-xs",
  spacious: "min-h-11 px-4 text-xs",
  large: "min-h-[42px] px-4 py-2.5 text-sm",
};
const icons = {
  small: "size-8",
  regular: "size-9",
  compact: "size-[30px]",
  default: "size-[34px]",
  medium: "size-[38px]",
  large: "size-[42px]",
  spacious: "size-11",
};
type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  iconOnly?: boolean;
};

export function Button({
  variant = "secondary",
  size = "default",
  iconOnly = false,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      {...props}
      type={type}
      className={`inline-flex items-center ${variant === "menu" ? "justify-start text-left" : "justify-center"} gap-[7px] ${variant === "pill" ? "rounded-full" : "rounded-(--ui-radius)"} ${variant === "ghost" || variant === "text" ? "border-0" : "border"} font-semibold [transition:var(--control-transition)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4a9db3] enabled:active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55 ${variants[variant]} ${iconOnly ? icons[size] + " text-xs" : variant === "text" ? "" : sizes[size]}`}
    />
  );
}
