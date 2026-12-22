import type { ReactNode } from "react";
export function ProviderField({ children }: { children: ReactNode }) {
  return (
    <label className="[.assistant-custom-api-fields_&]:grid [.assistant-custom-api-fields_&]:min-w-0 [.assistant-custom-api-fields_&]:gap-1.5 [.assistant-custom-api-fields_&]:text-ui-10 [.assistant-custom-api-fields_&]:[font-weight:650] [.assistant-custom-api-fields_&]:text-(--text-secondary)">
      {children}
    </label>
  );
}
export function ConfigurationIcon({ children }: { children: ReactNode }) {
  return <span className="assistant-config-icon grid h-5.5 w-5.5 place-items-center [&>svg]:block">{children}</span>;
}
