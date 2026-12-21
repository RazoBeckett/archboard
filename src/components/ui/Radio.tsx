import type { InputHTMLAttributes } from "react";

type RadioProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className">;

export function Radio(props: RadioProps) {
  return <input {...props} type="radio" className={`[accent-color:var(--button-primary-background)]`} />;
}
