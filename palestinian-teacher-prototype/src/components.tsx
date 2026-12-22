import { useEffect, useRef } from "react";
import { Icon } from "./icons";
import type { ReactNode } from "react";
import type { Artifact } from "./types";
import "./document-engine/assessment.css";
import "./document-engine/question-formatting.css";
import { LessonPlanPrintDocument } from "./document-engine/lesson-plan-print.ts";
import { ExamPrintDocument } from "./document-engine/exam-print.ts";
import { WorksheetPrintDocument } from "./document-engine/worksheet-print.ts";

export { Icon } from "./icons";
export function WorkspaceSearch({ label, placeholder = label, value, change, showLabel = false }: {
  label: string;
  placeholder?: string;
  value: string;
  change: (value: string) => void;
  showLabel?: boolean;
}) {
  return (
    <label className="workspace-search">
      <span className={showLabel ? undefined : "sr-only"}>{label}</span>
      <span className="workspace-search-field">
        <Icon name="search" />
        <input type="search" value={value} placeholder={placeholder} onChange={(event) => change(event.target.value)} />
      </span>
    </label>
  );
}

export function NumberStepper({ label, field, value, setValue, disabled }: {
  label: string;
  field: string;
  value: number;
  setValue: (value: number) => void;
  disabled: boolean;
}) {
  const set = (next: number) => setValue(Math.max(1, Math.min(20, Math.round(next))));
  return (
    <div className="stepper-field">
      <span>{label}</span>
      <div className="number-stepper">
        <button type="button" aria-label={`إنقاص ${field}`} onClick={() => set(value - 1)} disabled={disabled || value <= 1}>
          <Icon name="minus" />
        </button>
        <input type="number" inputMode="numeric" aria-label={field} value={value} min="1" max="20" disabled={disabled}
          onChange={(event) => set(+event.target.value)} />
        <button type="button" aria-label={`زيادة ${field}`} onClick={() => set(value + 1)} disabled={disabled || value >= 20}>
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}

export function Toast({ message, dismiss }: { message: string; dismiss: () => void }) {
  const isError = message.startsWith("تعذر");
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(dismiss, 2600);
    return () => clearTimeout(timer);
  }, [message, dismiss]);
  return <div role="status" aria-label={message} className={`toast-slot ${message ? "has-toast" : ""} ${isError ? "" : "toast-success"}`}>
    {message && <><Icon name={isError ? "info" : "check"} /> {message}</>}
  </div>;
}

export function Modal({
  children,
  close,
  className,
  closeLabel = "العودة إلى عملي",
}: {
  children: ReactNode;
  close: () => void;
  className?: string;
  closeLabel?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const dialog = ref.current!;
    dialog.showModal();
    return () => {
      dialog.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={className ? `workspace-dialog ${className}` : "workspace-dialog"}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-labelledby="dialog-title"
    >
      {children}
      <button className={className ? undefined : "primary"} onClick={close}>
        {closeLabel}
      </button>
    </dialog>
  );
}
export function PrintDocument({
  artifact,
  view,
  draft=false,
}: {
  artifact: Artifact;
  view: number;
  draft?:boolean;
}) {
  if (artifact.type === "lesson_plan") return <LessonPlanPrintDocument artifact={artifact} />;
  if(view===3)return <div className="print-document-bundle">
    <PrintDocument artifact={artifact} view={0} draft={draft}/><div className="quick-answer-page"><PrintDocument artifact={artifact} view={1} draft={draft}/></div>
  </div>;
  if (artifact.type === "worksheet") return <WorksheetPrintDocument artifact={artifact} view={view} draft={draft} />;
  return <ExamPrintDocument artifact={artifact} view={view} draft={draft} />;
}
