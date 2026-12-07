import { ReactNode } from "react";

export type PageHeaderVariant = "default" | "compact";

export interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  variant?: PageHeaderVariant;
  breadcrumbs?: string[];
  "aria-label"?: string;
  "data-testid"?: string;
  className?: string;
}

export function PageHeader({
  title,
  description,
  icon,
  breadcrumbs,
  className,
}: PageHeaderProps) {
  const headerClasses = `
    flex flex-col sm:flex-row items-start sm:items-center gap-3 text-[var(--type-page)]
    border-b border-border pb-3 sm:pb-6
  `.split(" ").filter(Boolean).join(" ");

  const titleClasses = `
    text-[var(--type-page)] font-semibold tracking-tighter
    sm:mb-0 sm:mr-2
  `.split(" ").filter(Boolean).join(" ");

  const descriptionClasses = `
    text-[var(--type-meta)] sm:ml-2
  `.split(" ").filter(Boolean).join(" ");

  const iconClass = "mr-2";

  return (
    <header className={`
      ${headerClasses}
      ${className}
    `}>
      {icon && <span className={iconClass}>{icon}</span>}
      <h1 className={titleClasses}>{title}</h1>
      {description && (
        <p className={descriptionClasses}>{description}</p>
      )}
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav className="flex gap-2 text-[var(--type-meta)]">
          {breadcrumbs.map((bc, i) => (
            <span key={i} className={i === breadcrumbs.length - 1 ? "last" : ""}>
              {bc}
            </span>
          ))}
        </nav>
      )}
    </header>
  );
}
