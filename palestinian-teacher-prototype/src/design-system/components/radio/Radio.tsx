import { ReactNode } from "react";

export type RadioVariant = "default" | "error";

export interface RadioProps {
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "data-testid"?: string;
  className?: string;
  children?: ReactNode;
  value?: string | number;
}

export function Radio({
  checked = false,
  onChange,
  disabled = false,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  "data-testid": testId,
  children,
  value,
}: RadioProps) {
  const inputId = `radio-${Math.random().toString(36).slice(2, 9)}`;

  return (
    <label className="flex items-center gap-2 cursor-pointer select-none">
      <input
        type="radio"
        id={inputId}
        name={String(value || "group")}
        checked={checked}
        onChange={(e) => onChange?.(e.target.checked)}
        disabled={disabled}
        className="radio-input rounded-full w-4 h-4 flex-shrink-0 border-2 transition-colors cursor-pointer [disabled]:opacity-55 [disabled]:cursor-not-allowed"
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        data-testid={testId}
      />
      {children && <span className="radio-label">{children}</span>}
    </label>
  );
}
