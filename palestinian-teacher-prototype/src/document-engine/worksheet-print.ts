import { createElement as h } from "react";
import type { Artifact, Question } from "../types.ts";
import { adaptArtifactToAssessmentDocument } from "./adapter.ts";
import { arabicDigits, marksPhrase } from "./marks.ts";
import { questionChoiceLabel, questionFormatOf, questionNeedsSingleOptionColumn, unifiedAnswerSpace } from "./question-formatting.ts";
import { renderAssessmentDocument } from "./renderer.ts";
import { inlineText } from "./inline-text.ts";

export function legacyPrintQuestion(question: Question, index: number, view: number) {
  const formatInput = { type: question.type, prompt: question.prompt };
  const format = questionFormatOf(formatInput);
  const options = format === "true_false" && !question.options.length ? ["صحيح", "خطأ"] : question.options;
  const space = unifiedAnswerSpace(formatInput);
  const optionClasses = [
    "print-options unified-question-options",
    format === "true_false" && "unified-question-options--boolean",
    questionNeedsSingleOptionColumn(options) && "unified-question-options--single-column",
  ].filter(Boolean).join(" ");
  const answerLines = space.drawingArea ? null : Array.from({ length: space.lines }, (_, line) =>
    space.format === "algorithm"
      ? h("span", { className: "unified-algorithm-line", key: line }, h("bdi", null, arabicDigits(line + 1), "."))
      : h("span", { className: "unified-answer-line", key: line }),
  );
  const studentOptions = options.length ? h("div", { className: optionClasses },
    options.map((option, position) => h("div", { className: "print-option unified-question-option", key: position },
      format === "mcq" && h("span", { className: "print-option-prefix unified-option-label" }, questionChoiceLabel(position)),
      h("span", { className: "print-option-circle unified-option-marker", "aria-hidden": true }, "◯"),
      h("bdi", { className: "print-option-text unified-option-text", dir: "auto", "data-edit-field": `option:${position}`, dangerouslySetInnerHTML: { __html: inlineText(option) } }),
    )),
  ) : null;
  const studentAnswerSpace = space.lines || space.drawingArea ? h("div", {
    className: `print-answer-space unified-answer-space unified-answer-space--${space.format}`, "aria-hidden": true,
  }, space.labelAr && h("span", { className: "unified-answer-label" }, space.labelAr), answerLines) : null;

  return h("section", {
    className: `print-question unified-question unified-question--${format}`, key: question.id,
    "data-question-id": question.id, "data-question-format": format,
  },
    h("div", { className: "print-question-heading unified-question-heading" },
      h("strong", null, "السؤال ", arabicDigits(index + 1)),
      h("small", { className: "unified-question-marks" }, `(${marksPhrase(question.marks)})`),
    ),
    h("p", { className: "print-question-prompt unified-question-prompt" },
      h("span", { "data-edit-field": "prompt", dangerouslySetInnerHTML: { __html: inlineText(question.prompt) } }),
      question.expression && " ",
      question.expression && h("bdi", { dir: "ltr" }, question.expression),
    ),
    view === 0 ? studentOptions : null,
    view === 0 ? studentAnswerSpace : h("p", { className: "print-teacher-answer" },
      h("span", { "data-edit-field": view === 1 ? "answer" : "rubric", dangerouslySetInnerHTML: { __html: inlineText(view === 1 ? question.answer : question.rubric) } }),
    ),
  );
}

/** Shared worksheet body for the inline editor, browser print and downloadable PDF. */
export function WorksheetPrintDocument({ artifact, view, draft = false }: {
  artifact: Artifact;
  view: number;
  draft?: boolean;
}) {
  const teacherView = view === 1 ? " print-document--answer-key" : view === 2 ? " print-document--marking-scheme" : "";
  if (artifact.generationMeta?.assessmentEngine?.documentType === "worksheet") {
    const profile = {
      schoolName: artifact.documentHeader?.schoolName ?? artifact.schoolName,
      directorateName: artifact.documentHeader?.directorate,
    };
    const document = adaptArtifactToAssessmentDocument(artifact, { template: "worksheet", profile });
    const html = renderAssessmentDocument(document, view === 0 ? "STUDENT" : "TEACHER", profile, { draft });
    return h("article", {
      className: `print-document assessment-print-document${teacherView}`,
      dangerouslySetInnerHTML: { __html: html },
    });
  }
  const { scope } = artifact;
  return h("article", { className: `print-document${teacherView}` },
    h("div", { className: "print-school-identity" }, h("p", null, "اسم المدرسة: ", artifact.schoolName || "________________")),
    h("h1", null, artifact.title),
    h("p", null, scope.gradeLabel, " · ", scope.subjectLabel, " · ", scope.semesterLabel),
    h("p", null, "الوحدة: ", scope.unitLabels.join("، "), " · الدرس: ", scope.lessonLabels.join("، ")),
    h("div", { className: "print-student-row" },
      h("span", null, "اسم الطالب: ____________________"),
      h("span", null, "التاريخ: ________________"),
    ),
    h("p", null, ["نسخة الطالب", "نموذج الإجابة — نسخة المعلم", "سلم التصحيح — نسخة المعلم"][view]),
    h("p", null, artifact.instructions),
    artifact.questions.map((question, index) => legacyPrintQuestion(question, index, view)),
    view > 0 && h("footer", null, "المصدر: الكتاب المدرسي"),
  );
}
