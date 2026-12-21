import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { Check } from "lucide-react";

// Toolcraft's source controls use Base UI primitives; see https://github.com/pixel-point/toolcraft.

type CheckboxProps = Omit<CheckboxPrimitive.Root.Props, "onChange" | "className"> & {
  onChange?: (checked: boolean) => void;
};

export function Checkbox({ onChange, ...props }: CheckboxProps) {
  return (
    <CheckboxPrimitive.Root
      {...props}
      onCheckedChange={onChange}
      className={`inline-flex h-4 w-4 flex-none cursor-pointer items-center justify-center rounded-(--ui-radius) bg-(--surface-control) p-0 text-white [border:1px_solid_var(--control-border)] [transition:var(--control-transition)] focus-visible:[outline:2px_solid_var(--control-border-hover)] focus-visible:[outline-offset:2px] data-checked:border-(--button-primary-background) data-checked:bg-(--button-primary-background) data-disabled:cursor-not-allowed data-disabled:[opacity:0.55]`}
    >
      <CheckboxPrimitive.Indicator className="grid place-items-center leading-[1]">
        <Check size={12} aria-hidden="true" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
