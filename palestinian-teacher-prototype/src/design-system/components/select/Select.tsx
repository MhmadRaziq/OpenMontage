
export type SelectOption = {
  value: string;
  label: string;
};

export function Select({ options }: { options: SelectOption[] }) {
  return (
    <select>
      {options.map((opt, i) => (
        <option key={i} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}
