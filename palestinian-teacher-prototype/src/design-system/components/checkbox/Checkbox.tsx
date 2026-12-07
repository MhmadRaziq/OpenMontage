import { ReactNode } from "react";

export type CheckboxVariant = "default" | "warning" | "disabled";

export interface CheckboxProps {
  children: ReactNode;
  variant?: CheckboxVariant;
  disabled?: boolean;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "data-testid"?: string;
  className?: string;
}

export function Checkbox({
  children,
  disabled,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  "data-testid": testId,
}: CheckboxProps) {
  const inputId = `checkbox-${Math.random().toString(36).slice(2)}`;

  const ariaLabelProp = ariaLabel || undefined;
  const ariaDescribedbyProp = ariaDescribedBy || undefined;
  const testIdProp = testId || undefined;

  return (
    <label className="checkbox-container flex items-center space-x-2">
      <input
        type="checkbox"
        className="checkbox-input rounded-control border-2 w-4 h-4 flex-shrink-0 transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
        disabled={disabled}
        id={inputId}
        aria-label={ariaLabelProp}
        aria-describedby={ariaDescribedbyProp}
        data-testid={testIdProp}
      />
      {children && <span className="checkbox-label">{children}</span>}
    </label>
  );
}
