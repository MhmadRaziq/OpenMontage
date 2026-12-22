import { createElement as h } from "react";
import type { Artifact } from "../types.ts";
import { studentPayload, questionTotal } from "../lib/generation.ts";
import { adaptArtifactToAssessmentDocument } from "./adapter.ts";
import { renderAssessmentDocument } from "./renderer.ts";
import { legacyPrintQuestion } from "./worksheet-print.ts";

/** Server-safe print document for exams. Shared by the inline viewer, browser print and direct PDF. */
export function ExamPrintDocument({ artifact, view, draft = false }: {
  artifact: Artifact;
  view: number;
  draft?: boolean;
}) {
  const schoolAssessment = artifact.generationMeta?.schoolAssessment;
  const assessmentDocumentType = schoolAssessment
    ? (schoolAssessment.documentType === "final_exam" ? "formal_exam" : "monthly_exam")
    : artifact.generationMeta?.assessmentEngine?.documentType ?? "monthly_exam";
  const teacherView = view === 1 ? " print-document--answer-key" : view === 2 ? " print-document--marking-scheme" : "";
  if (assessmentDocumentType === "formal_exam" || assessmentDocumentType === "worksheet" || assessmentDocumentType === "monthly_exam") {
    const document = adaptArtifactToAssessmentDocument(artifact, {
      template: assessmentDocumentType,
      profile: { schoolName: artifact.documentHeader?.schoolName ?? artifact.schoolName, directorateName: artifact.documentHeader?.directorate },
    });
    if (schoolAssessment) {
      document.header.examTypeLabel = schoolAssessment.label;
      document.header.title = `اختبار ${schoolAssessment.label}`;
    }
    const html = renderAssessmentDocument(document, view === 0 ? "STUDENT" : "TEACHER", {
      schoolName: artifact.documentHeader?.schoolName ?? artifact.schoolName,
      directorateName: artifact.documentHeader?.directorate,
    }, { draft });
    return h("article", { className: `print-document assessment-print-document${teacherView}`, dangerouslySetInnerHTML: { __html: html } });
  }
  const student = studentPayload(artifact);
  return h("article", { className: `print-document${teacherView}` },
    h("div", { className: "print-school-identity" },
      h("p", null, "اسم المدرسة: ", student.schoolName || "________________"),
    ),
    h("h1", null, student.title),
    h("p", null, student.scope.gradeLabel, " · ", student.scope.subjectLabel, " · ", student.scope.semesterLabel),
    h("div", { className: "print-student-row" },
      h("span", null, "اسم الطالب: ____________________"),
      h("span", null, "التاريخ: ________________"),
    ),
    h("p", null, view === 0 ? "نسخة الطالب" : view === 1 ? "نموذج الإجابة — نسخة المعلم" : "سلم التصحيح — نسخة المعلم"),
    h("p", null, "المدة: ", student.duration, " دقيقة · العلامة: ", questionTotal(artifact.questions)),
    h("p", null, student.instructions),
    artifact.questions.map((question, index) => legacyPrintQuestion(question, index, view)),
    view > 0 && h("footer", null, "المصدر: الكتاب المدرسي"),
  );
}
