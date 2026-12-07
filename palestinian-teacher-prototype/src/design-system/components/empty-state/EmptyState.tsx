import { ReactNode } from "react";

export type EmptyStateVariant = "recent" | "saved" | "search" | "custom";

export interface EmptyStateProps {
  variant?: EmptyStateVariant;
  icon?: ReactNode;
  title: string;
  description?: string;
  cta?: ReactNode;
  "aria-label"?: string;
  "data-testid"?: string;
  className?: string;
}

export function EmptyState({
  variant = "recent",
  icon,
  title,
  description,
  cta,
  "aria-label": ariaLabel,
  "data-testid": testId,
  className,
}: EmptyStateProps) {
  const variantClasses = {
    recent: "empty-recent",
    saved: "empty-saved",
    search: "empty-search",
    custom: "empty-custom",
  };


  return (
    <div className={`empty-state ${variantClasses[variant] || "empty-recent"} ${className}`} aria-label={ariaLabel || undefined} data-testid={testId || undefined}>
      {icon && <span className="empty-state-icon flex justify-center mb-3">{icon}</span>}
      <h2 className="empty-state-title text-[var(--type-body)] text-center dir-rtl">{title}</h2>
      {description && <p className="empty-state-description text-[var(--type-meta)] text-muted-foreground text-center dir-rtl mt-1">{description}</p>}
      {cta && <div className="empty-state-cta mt-4 flex justify-center">{cta}</div>}
    </div>
  );
}
