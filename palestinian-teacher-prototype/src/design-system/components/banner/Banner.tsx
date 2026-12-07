import { ReactNode } from "react";

export type BannerVariant = "info" | "success" | "warning" | "error" | "trial";

export interface BannerProps {
  variant?: BannerVariant;
  icon?: ReactNode;
  title?: string;
  message?: string;
  action?: ReactNode;
  "aria-label"?: string;
  "data-testid"?: string;
  className?: string;
}

export function Banner({
  variant = "info",
  icon,
  title,
  message,
  action,
  "aria-label": ariaLabel,
  "data-testid": testId,
}: BannerProps) {
  const variantStyles: Record<BannerVariant, string> = {
    info: "bg-[var(--color-surface-subtle)] border border-border text-text-primary",
    success: "bg-green-100 text-green-800 border border-green-200",
    warning: "bg-yellow-100 text-yellow-800 border border-yellow-200",
    error: "bg-red-100 text-red-800 border border-red-200",
    trial: "bg-[var(--color-primary-wash)] border border-[var(--color-primary-edge)] text-[var(--color-primary)]",
  };

  const variantClass = variantStyles[variant as BannerVariant];

  const fullClass = `${variantClass} transition-colors rounded-banner`;


  return (
    <div
      className={fullClass}
      aria-label={ariaLabel || undefined}
      data-testid={testId || undefined}
    >
      <div className="flex items-start gap-2">
        {icon && <span className="banner-icon flex-shrink-0">{icon}</span>}
        <div className="flex-1 min-w-0">
          {title && <p className="banner-title font-semibold">{title}</p>}
          <p className="banner-message">{message}</p>
        </div>
        {action && <div className="banner-action">{action}</div>}
      </div>
    </div>
  );
}
