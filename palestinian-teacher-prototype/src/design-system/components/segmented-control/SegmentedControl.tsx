
export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

export function SegmentedControl({ options }: { options: SelectOption[] }) {
  return (
    <div>
      {options.map((opt) => (
        <button key={opt.value} type="button" value={opt.value}>
          {opt.label}
        </button>
      ))}
    </div>
  );
}
