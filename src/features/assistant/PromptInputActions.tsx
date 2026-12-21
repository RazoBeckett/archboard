import type { ReactNode } from "react";

import { Button } from "../../components/ui/Button";

export function PromptInputActions({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-[5px] pb-px">{children}</div>;
}

type PromptInputActionProps = {
  label: string;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  variant?: "primary" | "quiet" | "destructive";
  type?: "button" | "submit";
};

export function PromptInputAction({
  label,
  children,
  onClick,
  disabled,
  variant = "quiet",
  type = "button",
}: PromptInputActionProps) {
  return (
    <span className="group relative inline-grid flex-none">
      <Button
        iconOnly
        size="compact"
        variant={variant}
        type={type}
        aria-label={label}
        onClick={onClick}
        disabled={disabled}
      >
        {children}
      </Button>
      <span
        role="tooltip"
        className="pointer-events-none absolute right-0 bottom-[calc(100%_+_7px)] z-8 w-max max-w-55 translate-y-[3px] rounded-(--ui-radius) bg-[#203b45] px-2 py-1.5 text-[10px] leading-[1.3] font-medium text-white opacity-0 shadow-[0_3px_10px_rgb(23_49_61_/_18%)] transition group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100"
      >
        {label}
      </span>
    </span>
  );
}
