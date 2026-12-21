import { LockKeyhole } from "lucide-react";

import { Button } from "../../components/ui/Button";

type TrialFeaturePromptProps = {
  feature: string;
  onSignIn: () => void;
};

export function TrialFeaturePrompt({ feature, onSignIn }: TrialFeaturePromptProps) {
  return (
    <section
      className="mt-4.5 grid grid-cols-[auto_minmax(0,_1fr)] items-center gap-[9px_11px] rounded-(--ui-radius) bg-(--surface-control) p-[15px] text-(--text-primary) [border:1px_solid_var(--border-subtle)] max-[700px]:grid-cols-[34px_minmax(0,_1fr)] max-[700px]:gap-2.5 max-[700px]:p-3 [&>button]:[grid-column:2] [&>button]:[justify-self:start] max-[700px]:[&>button]:[grid-column:1_/_-1] max-[700px]:[&>button]:w-full max-[700px]:[&>button]:[justify-self:stretch]"
      aria-label={`${feature} requires an account`}
    >
      <span
        className="grid h-8.5 w-8.5 place-items-center rounded-(--ui-radius) bg-(--surface-hover) text-(--button-hover-color)"
        aria-hidden="true"
      >
        <LockKeyhole size={18} />
      </span>
      <div className="max-[700px]:min-w-0 [&_p]:m-[4px_0_0] [&_p]:text-[10px] [&_p]:leading-[1.5] [&_p]:text-(--text-secondary) max-[700px]:[&_p]:[overflow-wrap:anywhere] [&_strong]:text-[12px] [&_strong]:[font-weight:650] max-[700px]:[&_strong]:[overflow-wrap:anywhere]">
        <strong>Sign in or sign up to use {feature}</strong>
        <p>This feature needs an account and an online connection.</p>
      </div>
      <Button variant="primary" type="button" onClick={onSignIn}>
        Sign in or sign up
      </Button>
    </section>
  );
}
