import { useEffect, useRef } from "react";
import { Icon } from "./icons";
import type { ReactNode } from "react";
import type { Artifact } from "./types";
import { arabicDigits, marksPhrase } from "./document-engine/marks.ts";
import { questionChoiceLabel, questionFormatOf, questionNeedsSingleOptionColumn, unifiedAnswerSpace } from "./document-engine/question-formatting.ts";
import { questionTotal, studentPayload } from "./lib/generation";
import "./document-engine/assessment.css";
import "./document-engine/question-formatting.css";
import { adaptArtifactToAssessmentDocument } from "./document-engine/adapter.ts";
import { renderAssessmentDocument } from "./document-engine/renderer.ts";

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
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(dismiss, 2600);
    return () => clearTimeout(timer);
  }, [message, dismiss]);
  return <div role="status" className={`toast-slot ${message ? "has-toast" : ""}`}>
    {message && <><Icon name={message.startsWith("تعذر") ? "info" : "check"} /> {message}</>}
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
  if(view===3&&artifact.type!=='lesson_plan')return <div className="print-document-bundle">
    <PrintDocument artifact={artifact} view={0} draft={draft}/><div className="quick-answer-page"><PrintDocument artifact={artifact} view={1} draft={draft}/></div>
  </div>;
  const schoolAssessment=artifact.generationMeta?.schoolAssessment;
  const assessmentDocumentType = schoolAssessment?(schoolAssessment.documentType==='final_exam'?'formal_exam':'monthly_exam'):artifact.generationMeta?.assessmentEngine?.documentType??(artifact.type==='exam'?'monthly_exam':undefined);
  if (assessmentDocumentType === "formal_exam" || assessmentDocumentType === "worksheet" || assessmentDocumentType === "monthly_exam") {
    const document = adaptArtifactToAssessmentDocument(artifact, {
      template: assessmentDocumentType,
      profile: { schoolName: artifact.documentHeader?.schoolName??artifact.schoolName,directorateName:artifact.documentHeader?.directorate },
    });
    if(schoolAssessment)document.header.examTypeLabel=schoolAssessment.label;
    const html = renderAssessmentDocument(document, view === 0 ? "STUDENT" : "TEACHER", {
      schoolName: artifact.documentHeader?.schoolName??artifact.schoolName,
      directorateName:artifact.documentHeader?.directorate,
    },{draft});
    return <article className="print-document assessment-print-document" dangerouslySetInnerHTML={{ __html: html }} />;
  }
  const student = studentPayload(artifact);
  return (
    <article className="print-document">
      <div className="print-school-identity">
        <p>اسم المدرسة: {student.schoolName || "________________"}</p>
      </div>
      <h1>{student.title}</h1>
      <p>
        {student.scope.gradeLabel} · {student.scope.subjectLabel} ·{" "}
        {student.scope.semesterLabel}
      </p>
      <p>الوحدة: {student.scope.unitLabels.join("، ")} · الدرس: {student.scope.lessonLabels.join("، ")}</p>
      {artifact.type !== "lesson_plan" && (
        <div className="print-student-row">
          <span>اسم الطالب: ____________________</span>
          <span>التاريخ: ________________</span>
        </div>
      )}
      <p>
        {artifact.type === "lesson_plan"
          ? "خطة الحصة — نسخة المعلم"
          : view === 0
            ? "نسخة الطالب"
            : view === 1
              ? "نموذج الإجابة — نسخة المعلم"
              : "سلم التصحيح — نسخة المعلم"}
      </p>
      {artifact.type === "exam" && (
        <p>
          المدة: {student.duration} دقيقة · العلامة:{" "}
          {questionTotal(artifact.questions)}
        </p>
      )}
      <p>{student.instructions}</p>
      {artifact.type === "lesson_plan"
        ? artifact.sections.map((section) => (
            <section key={section.id} data-plan-section-id={section.id}>
              <h3>
                <span data-edit-field="title">{section.title}</span>
                {section.minutes ? ` — ${section.minutes} دقائق` : ""}
              </h3>
              <p data-edit-field="text">{section.text}</p>
            </section>
          ))
        : student.questions.map((q, i) => {
              const format=questionFormatOf({type:q.type,prompt:q.prompt});
              const options = format === "true_false" && !q.options.length ? ["صحيح", "خطأ"] : q.options;
              const space=unifiedAnswerSpace({type:q.type,prompt:q.prompt});
              return <section className={`print-question unified-question unified-question--${format}`} key={q.id} data-question-id={q.id} data-question-format={format}>
                <div className="print-question-heading unified-question-heading">
                  <strong>السؤال {arabicDigits(i + 1)}</strong>
                  <small className="unified-question-marks">({marksPhrase(q.marks)})</small>
                </div>
                <p className="print-question-prompt unified-question-prompt">
                  <span data-edit-field="prompt">{q.prompt}</span>{q.expression && <> <bdi dir="ltr">{q.expression}</bdi></>}
                </p>
                {view === 0 ? <>
                  {!!options.length && <div className={`print-options unified-question-options${format==="true_false"?" unified-question-options--boolean":""}${questionNeedsSingleOptionColumn(options)?" unified-question-options--single-column":""}`}>
                    {options.map((option, index) => <div className="print-option unified-question-option" key={index}>
                      {format === "mcq" && <span className="print-option-prefix unified-option-label">{questionChoiceLabel(index)}</span>}
                      <span className="print-option-circle unified-option-marker" aria-hidden="true">◯</span>
                      <bdi className="print-option-text unified-option-text" dir="auto"
                        data-edit-field={`option:${index}`}>{option}</bdi>
                    </div>)}
                  </div>}
                  {space.lines>0||space.drawingArea ? <div className={`print-answer-space unified-answer-space unified-answer-space--${space.format}`} aria-hidden="true">
                    {space.labelAr&&<span className="unified-answer-label">{space.labelAr}</span>}
                    {space.drawingArea?null:space.format==="algorithm"?Array.from({length:space.lines},(_,line)=><span className="unified-algorithm-line" key={line}><bdi>{arabicDigits(line+1)}.</bdi></span>):Array.from({length:space.lines},(_,line)=><span className="unified-answer-line" key={line}/>)}</div>:null}
                </> : <p className="print-teacher-answer">
                  <span data-edit-field={view===1?"answer":"rubric"}>{view === 1 ? artifact.questions[i].answer : artifact.questions[i].rubric}</span>
                </p>}
              </section>;
          })}
      {view > 0 && <footer>المصدر: الكتاب المدرسي</footer>}
    </article>
  );
}
