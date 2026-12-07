
export type InputVariant = "default" | "error";

export interface InputProps {
  id: string;
  label?: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "data-testid"?: string;
  className?: string;
}

export function Input({
  id,
  label,
  type = "text",
  value,
  onChange,
  disabled,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  "data-testid": testId,
}: InputProps) {
  const inputClass = `
    block w-full rounded-control border border-border bg-[var(--color-surface)] text-[var(--color-text-primary)] 
    transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-edge)]
    ${disabled ? "disabled:pointer-events-none disabled:opacity-55" : ""}
  `.split(" ").filter(Boolean).join(" ");

  const ariaLabelProp = ariaLabel || undefined;
  const ariaDescribedbyProp = ariaDescribedBy || undefined;
  const testIdProp = testId || undefined;

  return (
    <div>
      {label && <label className="text-[var(--type-meta)] mb-1 block">{label}</label>}
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
        aria-label={ariaLabelProp}
        aria-describedby={ariaDescribedbyProp}
        data-testid={testIdProp}
      />
    </div>
  );
}
