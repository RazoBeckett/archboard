import { Select as SelectPrimitive } from "@base-ui/react/select";
import { Children, isValidElement, useMemo } from "react";
import type { ReactNode } from "react";

// Toolcraft's source controls use Base UI primitives; see https://github.com/pixel-point/toolcraft.

type SelectChangeEvent = { target: { value: string } };

type SelectProps = {
  children: ReactNode;
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (event: SelectChangeEvent) => void;

  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  title?: string | undefined;
  "aria-label"?: string;
  "aria-labelledby"?: string;
};

type OptionProps = { value?: string | number; disabled?: boolean; children?: ReactNode };

export function Select({
  children,
  value,
  defaultValue,
  onChange,

  disabled,
  required,
  name,
  id,
  title,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: SelectProps) {
  const options = useMemo(
    () =>
      Children.toArray(children).flatMap((child) => {
        if (!isValidElement<OptionProps>(child) || child.type !== "option") {
          return [];
        }

        const optionLabel = child.props.children;
        const optionValue =
          child.props.value === undefined
            ? typeof optionLabel === "string" || typeof optionLabel === "number"
              ? String(optionLabel)
              : undefined
            : String(child.props.value);
        if (optionValue === undefined) {
          return [];
        }
        return [{ value: optionValue, label: optionLabel, disabled: child.props.disabled }];
      }),
    [children],
  );
  const items = useMemo(
    () => options.map(({ value: optionValue, label }) => ({ value: optionValue, label })),
    [options],
  );

  return (
    <SelectPrimitive.Root
      items={items}
      {...(value === undefined ? {} : { value: String(value) })}
      {...(defaultValue === undefined ? {} : { defaultValue: String(defaultValue) })}
      onValueChange={(nextValue) => {
        if (nextValue !== null) {
          onChange?.({ target: { value: nextValue } });
        }
      }}
      disabled={disabled}
      required={required}
      name={name}
      id={id}
    >
      <SelectPrimitive.Trigger
        className={`box-border flex min-h-8 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-(--ui-radius) border-(--control-border) bg-(--surface-control) p-[7px_9px] text-left [font-family:inherit] text-[11px] leading-[1.35] font-medium text-(--control-text) [border:1px_solid_var(--control-border)] focus-visible:[outline:2px_solid_var(--control-border-hover)] focus-visible:[outline-offset:1px] enabled:hover:border-(--control-border-hover) disabled:cursor-not-allowed disabled:[opacity:0.55] [&[aria-expanded='true']]:border-(--control-border-hover)`}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        title={title}
      >
        <SelectPrimitive.Value />
        <SelectPrimitive.Icon aria-hidden="true">▾</SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Positioner sideOffset={4} className="z-[1000]">
          <SelectPrimitive.Popup className="box-border max-h-[min(280px,_var(--available-height))] w-[var(--anchor-width)] max-w-[min(var(--available-width),_280px)] min-w-[var(--anchor-width)] overflow-auto rounded-(--ui-radius) bg-(--control-popover-background) p-1 [font-family:inherit] text-[11px] leading-[1.35] text-(--control-popover-text) shadow-[0_6px_18px_rgb(31_62_70_/_12%)] [border:1px_solid_var(--control-popover-border)]">
            <SelectPrimitive.List>
              {options.map(({ value: optionValue, label, disabled }) => (
                <SelectPrimitive.Item
                  key={optionValue}
                  value={optionValue}
                  disabled={disabled}
                  className="flex min-h-7.5 cursor-pointer items-center overflow-hidden rounded-(--ui-radius) p-[6px_8px] text-ellipsis whitespace-nowrap outline-none data-disabled:cursor-not-allowed data-disabled:[opacity:0.5] data-highlighted:bg-(--surface-hover) data-highlighted:text-(--button-hover-color)"
                >
                  <SelectPrimitive.ItemText>{label}</SelectPrimitive.ItemText>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.List>
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
