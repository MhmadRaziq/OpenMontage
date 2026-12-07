
export type SkeletonVariant = "text" | "row" | "card";

export interface SkeletonProps {
  variant?: SkeletonVariant;
  className?: string;
  animation?: "pulse" | "wave";
  "data-testid"?: string;
}

export function Skeleton({
  variant = "text",
  className,
  "data-testid": testId,
}: SkeletonProps) {
  const baseClass = `skeleton skeleton-${variant} ${className || ""}`.trim();

  return (
    <div className={baseClass} data-testid={testId}>
      {variant === "text" && <span className="skeleton-text h-4 w-full" />}
      {variant === "row" && (
        <div className="skeleton-row">
          <span className="skeleton-cell h-4 w-24" />
          <span className="skeleton-cell h-4 w-48" />
          <span className="skeleton-cell h-4 w-full" />
        </div>
      )}
      {variant === "card" && (
        <div className="skeleton-card">
          <span className="skeleton-header h-6 w-full" />
          <span className="skeleton-body h-4 w-full" />
        </div>
      )}
    </div>
  );
}
