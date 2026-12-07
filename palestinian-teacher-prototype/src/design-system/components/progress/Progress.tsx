
export type ProgressVariant = "linear" | "stages";

export interface ProgressLinearProps {
  value: number;
  label?: string;
  showValue?: boolean;
  size?: "sm" | "md";
  variant?: "default" | "warning" | "error" | "success";
  "data-testid"?: string;
  className?: string;
}

export interface ProgressStagesProps {
  stages: Array<{ id: string; label: string; completed: boolean }>;
  size?: "sm" | "md";
  "data-testid"?: string;
  className?: string;
}

export function ProgressLinear({
  value,
  label,
  showValue = true,
  size = "md",
  variant = "default",
  "data-testid": testId,
  className,
}: ProgressLinearProps) {
  const percentage = Math.max(0, Math.min(100, value));
  const sizeClass = size === "sm" ? "progress-track-sm" : "";

  return (
    <div className={`progress ${className || ""}`} data-testid={testId}>
      <div className={`progress-track ${sizeClass}`}>
        <div
          className={`progress-fill size-${size} variant-${variant} dir-[rtl] [dir=rtl]:right:0 [dir=ltr]:left:0`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={value}
          style={{ width: `${percentage}%` }}
        />
      </div>
      {label && (
        <p className="progress-label text-[var(--type-meta)] dir-rtl">
          {label}: {showValue ? `${percentage}%` : ""}
        </p>
      )}
    </div>
  );
}

export function ProgressStages({
  stages,
  size = "md",
  "data-testid": testId,
}: ProgressStagesProps) {
  return (
    <div className="progress-stages" data-testid={testId}>
      {stages.map((stage) => (
        <div
          key={stage.id}
          className={`progress-stage size-${size} ${
            stage.completed ? "progress-stage-completed" : "progress-stage-pending"
          }`}
        >
          <span className="progress-stage-label text-[var(--type-meta)] dir-rtl">{stage.label}</span>
          <span
            className="progress-stage-indicator absolute right-0 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full stage-completed:bg-primary stage-pending:bg-border-subtle"
            aria-hidden="true"
          />
        </div>
      ))}
    </div>
  );
}
