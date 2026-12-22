import { Slider as SliderPrimitive } from "@base-ui/react/slider";
import type { InputHTMLAttributes } from "react";

// Toolcraft's source controls use Base UI primitives; see https://github.com/pixel-point/toolcraft.

type SliderChangeEvent = { target: { value: string } };

type SliderProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "className" | "type" | "min" | "max" | "step" | "value" | "defaultValue" | "onChange"
> & {
  min?: string | number;
  max?: string | number;
  step?: string | number;
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (event: SliderChangeEvent) => void;
};

export function Slider({
  min = 0,
  max = 100,
  step = 1,
  value,
  defaultValue,
  onChange,

  disabled,
  name,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: SliderProps) {
  const minimum = Number(min);
  const maximum = Number(max);
  const increment = Number(step);

  return (
    <SliderPrimitive.Root<number>
      {...(value === undefined ? {} : { value: Number(value) })}
      {...(defaultValue === undefined ? {} : { defaultValue: Number(defaultValue) })}
      min={minimum}
      max={maximum}
      step={increment}
      thumbAlignment="edge"
      disabled={disabled}
      name={name}
      id={id}
      onValueChange={(nextValue) => {
        onChange?.({ target: { value: String(nextValue) } });
      }}
      className={`ui-slider flex min-h-4.5 cursor-pointer touch-none items-center [accent-color:var(--button-primary-background)] focus-visible:[outline:2px_solid_var(--control-border-hover)] focus-visible:[outline-offset:1px] data-disabled:cursor-not-allowed data-disabled:[opacity:0.55]`}
    >
      <SliderPrimitive.Control
        className="relative flex h-4.5 w-full items-center"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
      >
        <SliderPrimitive.Track className="relative h-1 w-full overflow-hidden rounded-full bg-ui-teal-320">
          <SliderPrimitive.Indicator className="absolute h-full rounded-[inherit] bg-(--button-primary-background)" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb className="ui-slider-thumb h-3 w-3 rounded-full bg-white shadow-[0_1px_3px_rgb(25_51_59_/_20%)] [border:2px_solid_var(--button-primary-background)] focus-visible:[outline:2px_solid_var(--control-border-hover)] focus-visible:[outline-offset:2px]" />
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
}
