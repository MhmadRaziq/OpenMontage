import { ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "tertiary" | "danger" | "quiet-danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps {
  children: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
  onClick?: () => void;
  "aria-label"?: string;
  "data-testid"?: string;
  className?: string;
}

export function Button({
  children,
  variant = "primary",
  size = "md",
  iconLeft,
  iconRight,
  onClick,
  "aria-label": ariaLabel,
  "data-testid": testId,
}: ButtonProps) {
  const sizeClasses: Record<ButtonSize, string> = {
    sm: "inline-flex items-center justify-center rounded-control transition-colors px-3 py-1 text-[var(--type-meta)]",
    md: "inline-flex items-center justify-center rounded-control transition-colors px-4 py-2 text-[var(--type-body)]",
    lg: "inline-flex items-center justify-center rounded-control transition-colors px-5 py-3 text-[var(--type-lg)]",
  };

  const variantClasses: Record<ButtonVariant, string> = {
    primary: "bg-[var(--color-primary)] text-[var(--color-on-primary)] border border-[var(--color-primary)]",
    secondary: "bg-[var(--color-surface-subtle)] text-[var(--color-text-primary)] border border-[var(--color-border)]",
    tertiary: "bg-transparent text-[var(--color-primary-edge)] border border-[var(--color-primary-edge)]",
    danger: "bg-[var(--color-action-red)] text-[var(--color-on-danger)] border border-[var(--color-action-red)]",
    "quiet-danger": "bg-[var(--color-action-red-wash)] text-[var(--color-action-red)] border border-[var(--color-action-red)]",
  };

  const sizeClass = sizeClasses[size];
  const variantClass = variantClasses[variant];

  const fullClass = `${sizeClass} ${variantClass}`.trim();

  return (
    <button
      type="button"
      className={fullClass}
      aria-label={ariaLabel || undefined}
      data-testid={testId || undefined}
      onClick={onClick}
    >
      {iconLeft && <span className="icon-left mr-2">{iconLeft}</span>}
      {children}
      {iconRight && <span className="icon-right ml-2">{iconRight}</span>}
    </button>
  );
}
