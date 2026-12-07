import { ReactNode } from "react";

export type FormFieldVariant = "default" | "error" | "success";

export interface FormFieldProps {
  label: string;
  fieldId: string;
  children: ReactNode;
  variant?: FormFieldVariant;
  required?: boolean;
  "aria-describedby"?: string;
  "aria-label"?: string;
  "data-testid"?: string;
  className?: string;
}

export function FormField({
  label,
  fieldId,
  children,
  variant = "default",
  required,
  "aria-describedby": ariaDescribedBy,
  "aria-label": ariaLabel,
  "data-testid": testId,
  className,
}: FormFieldProps) {
  const variantClasses: Record<FormFieldVariant, string> = {
    default: "space-y-1",
    error: "space-y-1 border-red-600 focus-within:border-red-600",
    success: "space-y-1 border-green-500 focus-within:border-green-500",
  };

  const fullClass = `${variantClasses[variant as keyof Record<FormFieldVariant, string>] || variantClasses.default} ${className || ""}`.trim();

  return (
    <div className={fullClass} aria-label={ariaLabel || undefined} aria-describedby={ariaDescribedBy || undefined} data-testid={testId || undefined}>
      <label htmlFor={fieldId} className={`
        block mb-0.5 text-[var(--type-label)] font-medium
        color: var(--color-text-primary)
        cursor-text
      `}>
        {label}{required && <span className="text-[var(--color-danger)]" aria-hidden="true">*</span>}
      </label>
      <div className="flex items-baseline">{children}</div>
    </div>
  );
}
