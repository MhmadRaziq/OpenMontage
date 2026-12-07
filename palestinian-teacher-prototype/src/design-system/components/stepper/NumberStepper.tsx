import { Icon } from "../../../icons";

export type StepperVariant = "default" | "compact";

export interface NumberStepperProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  "aria-label"?: string;
  "data-testid"?: string;
  className?: string;
}

export function NumberStepper({
  label,
  value,
  onChange,
  min = 1,
  max = 20,
  disabled = false,
  "aria-label": ariaLabel,
  "data-testid": testId,
  className,
}: NumberStepperProps) {
  const handleMinus = () => {
    if (disabled) return;
    onChange(Math.max(min, value - 1));
  };
  const handlePlus = () => {
    if (disabled) return;
    onChange(Math.min(max, value + 1));
  };

  const attrs = {
    "aria-label": ariaLabel,
    "data-testid": testId,
    className,
  };

  return (
    <div {...attrs}>
      <span className="sr-only">{label}</span>

      <div className="number-stepper-buttons flex">
        <button
          type="button"
          aria-label={`إنقاص ${label}`}
          onClick={handleMinus}
          disabled={disabled || value <= min}
        >
          <Icon name="minus" />
        </button>

        <input
          type="number"
          aria-label={label}
          value={value}
          min={min}
          max={max}
          onChange={(e) => onChange(+e.target.value)}
          disabled={disabled}
        />

        <button
          type="button"
          aria-label={`زيادة ${label}`}
          onClick={handlePlus}
          disabled={disabled || value >= max}
        >
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}
