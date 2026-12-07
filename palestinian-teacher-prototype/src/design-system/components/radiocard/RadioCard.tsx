import { ReactNode } from "react";

export type RadioCardVariant = "default" | "selected" | "disabled";

export interface RadioCardProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  badge?: ReactNode;
  variant?: RadioCardVariant;
  "aria-label"?: string;
  "data-testid"?: string;
  className?: string;
  onSelect?: () => void;
}

export function RadioCard({
  title,
  description,
  icon,
  badge,
  variant = "default",
  "aria-label": ariaLabel,
  "data-testid": testId,
  className,
  onSelect,
}: RadioCardProps) {
  const variantClass =
    variant === "selected"
      ? "radio-card-selected"
      : variant === "disabled"
        ? "radio-card-disabled"
        : "";

  const baseClasses = "radio-card inline-flex flex-col rounded-card border-border";

  const classes =
    variantClass
      ? `${baseClasses} ${variantClass} ${className || ""}`
      : `${baseClasses} ${className || ""}`;

  return (
    <div className={classes} aria-label={ariaLabel} data-testid={testId}>
      {icon && <span>{icon}</span>}
      <span>{title}</span>
      {description && <p>{description}</p>}
      {badge && <span>{badge}</span>}
      {onSelect && <button onClick={onSelect}>اختيار</button>}
    </div>
  );
}
