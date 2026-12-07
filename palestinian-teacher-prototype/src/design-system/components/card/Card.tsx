import { ReactNode } from "react";

export type CardVariant = "standard" | "selectable" | "summary" | "warning" | "empty";
export type CardState = "selected" | "interactive" | "disabled" | "default";

export interface CardProps {
  variant?: CardVariant;
  state?: CardState;
  "aria-label"?: string;
  "data-testid"?: string;
  children: ReactNode;
  className?: string;
}

export function Card({ variant = "standard", state = "default", "aria-label": ariaLabel, "data-testid": testId, children, className, ...props }: CardProps) {
  const baseClasses = `
    rounded-card
    overflow-hidden
    transition-transform 0.15s ease
    disabled:pointer-events-none disabled:opacity-55
  `.split(" ").filter(Boolean).join(" ");

  const variantClasses = `
    standard:bg-surface border-border
    selectable:selectable-card
    summary:summary-card
    warning:bg-primary-wash border-primary-edge text-primary
    empty:bg-surface-subtle border-border-subtle
  `.split(" ").filter(Boolean).join(" ");

  const stateClasses = `
    selected:selected-state
    interactive:hover:not(:disabled):translate-y-[-1px]
    disabled:pointer-events-none disabled:opacity-55
  `.split(" ").filter(Boolean).join(" ");

  return (
    <div
      className={`
        inline-block
        max-w-full
        ${baseClasses}
        ${variantClasses}
        ${stateClasses}
        ${className}
      `}
      {...props}
    >
      {children}
    </div>
  );
}
