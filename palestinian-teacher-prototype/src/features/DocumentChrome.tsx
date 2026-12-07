const versionNames = ["نسخة الطالب", "نموذج الإجابة", "سلم التصحيح"];

export function DocumentVersions({ view, onChange }: { view: number; onChange?: (next: number) => void }) {
  if (!onChange) return (
    <div className="mockup-tabs">
      {versionNames.map((label, index) => <span key={label} data-selected={index === view}>{label}</span>)}
    </div>
  );
  return (
    <div className="tabs document-tabs" role="tablist" aria-label="نسخ المستند">
      {versionNames.map((label, index) => (
        <button
          role="tab"
          aria-selected={index === view}
          tabIndex={index === view ? 0 : -1}
          className={index === view ? "selected" : ""}
          key={label}
          onClick={() => onChange(index)}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            const next = (index + (event.key === "ArrowLeft" ? 1 : 2)) % versionNames.length;
            onChange(next);
            (event.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function PaperMetadata({ schoolName }: { schoolName?: string }) {
  return (
    <div className="paper-heading">
      <small>{schoolName || "اسم المدرسة: ____________________"}</small>
      <span>التاريخ: ______________</span>
    </div>
  );
}
