import { Button as ButtonPrimitive } from "@base-ui/react/button";
import type { ButtonHTMLAttributes } from "react";

const variants = {
  menu: "border-transparent bg-transparent text-(--text-primary) enabled:hover:bg-(--surface-hover) enabled:hover:text-(--button-hover-color)",
  pill: "border-(--border-subtle) bg-(--surface-panel) text-(--control-text) enabled:hover:bg-(--surface-hover)",
  secondary:
    "border-(--border-subtle) bg-(--surface-panel) text-(--text-primary) enabled:hover:border-(--control-border-hover) enabled:hover:bg-(--surface-hover)",
  primary:
    "border-(--button-primary-background) bg-(--button-primary-background) text-white enabled:hover:border-(--button-primary-hover-background) enabled:hover:bg-(--button-primary-hover-background)",
  destructive:
    "border-(--button-danger-background) bg-(--button-danger-background) text-white enabled:hover:border-(--button-danger-hover-background) enabled:hover:bg-(--button-danger-hover-background)",
  tinted:
    "border-[#d7eaed] bg-[#eaf6f7] text-[#176b7d] enabled:hover:bg-[#dff1f3] dark:border-(--control-border) dark:bg-(--surface-control) dark:text-(--button-hover-color)",
  quiet:
    "border-transparent bg-transparent text-(--text-secondary) enabled:hover:bg-(--surface-hover) enabled:hover:text-(--button-hover-color)",
  link: "border-transparent bg-transparent text-(--button-hover-color) underline underline-offset-2",
};
const sizes = {
  compact: "min-h-[30px] px-[9px] py-1.5 text-[10px]",
  default: "min-h-[34px] px-[11px] py-[7px] text-xs",
  medium: "min-h-[38px] px-[11px] text-xs",
  large: "min-h-[42px] px-4 py-2.5 text-sm",
};
const icons = { compact: "size-[30px]", default: "size-[34px]", medium: "size-[38px]", large: "size-[42px]" };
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
      className={`inline-flex items-center ${variant === "menu" ? "justify-start text-left" : "justify-center"} gap-[7px] ${variant === "pill" ? "rounded-full" : "rounded-(--ui-radius)"} border font-semibold [transition:var(--control-transition)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4a9db3] enabled:active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55 ${variants[variant]} ${iconOnly ? icons[size] : sizes[size]}`}
    />
  );
}
