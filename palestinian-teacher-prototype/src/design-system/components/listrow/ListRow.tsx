import { ReactNode } from "react";

export type ListRowVariant = "default" | "compact";

export interface ListRowProps {
  icon?: ReactNode;
  title: string;
  meta?: string;
  status?: string;
  trailingAction?: ReactNode;
  variant?: ListRowVariant;
  "aria-label"?: string;
  "data-testid"?: string;
  className?: string;
}

export function ListRow({
  icon,
  title,
  meta,
  status,
  trailingAction,
  "aria-label": ariaLabel,
  "data-testid": testId,
}: ListRowProps) {
  const baseClasses = `
    flex items-center py-2 px-3 text-[var(--type-meta)]
    dir-rtl
  `.split(" ").filter(Boolean).join(" ");

  const titleClasses = `
    font-medium truncate
  `.split(" ").filter(Boolean).join(" ");

  const metaClasses = `
    text-[var(--type-meta)] opacity-60
  `.split(" ").filter(Boolean).join(" ");

  const statusClasses = `
    text-[var(--type-meta)] ml-2
  `.split(" ").filter(Boolean).join(" ");

  const iconClasses = `
    flex-shrink-0 w-4 h-4
  `.split(" ").filter(Boolean).join(" ");


  return (
    <div className={baseClasses} aria-label={ariaLabel || undefined} data-testid={testId || undefined}>
      {icon && <span className={iconClasses}>{icon}</span>}
      <div className="flex-1 min-w-0">
        <span className={titleClasses} dir="rtl">{title}</span>
        {meta && <span className={metaClasses} dir="rtl">{meta}</span>}
      </div>
      {status && <span className={statusClasses} dir="rtl">{status}</span>}
      {trailingAction && (
        <button>{trailingAction}</button>
      )}
    </div>
  );
}
