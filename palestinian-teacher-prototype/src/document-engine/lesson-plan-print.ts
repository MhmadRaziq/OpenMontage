import { createElement as h } from "react";
import type { Artifact } from "../types.ts";
import { inlineText } from "./inline-text.ts";

export function LessonPlanPrintDocument({ artifact }: { artifact: Artifact }) {
  const { scope } = artifact;
  return h("article", { className: "print-document print-document--lesson-plan" },
    h("div", { className: "print-school-identity" }, h("p", null, "اسم المدرسة: ", artifact.schoolName || "________________")),
    h("h1", null, artifact.title),
    h("p", null, scope.gradeLabel, " · ", scope.subjectLabel, " · ", scope.semesterLabel),
    h("p", null, "الوحدة: ", scope.unitLabels.join("، "), " · الدرس: ", scope.lessonLabels.join("، ")),
    h("p", null, `خطة الحصة — نسخة المعلم · ${artifact.duration} دقيقة`),
    h("p", { dangerouslySetInnerHTML: { __html: inlineText(artifact.instructions) } }),
    artifact.sections.map((section, index) => h("section", { key: section.id, "data-plan-section-id": section.id },
      h("h3", null,
        h("span", { className: "print-plan-section-number", "aria-hidden": true }, `${index + 1}.`), " ",
        h("span", { "data-edit-field": "title", dangerouslySetInnerHTML: { __html: inlineText(section.title) } }),
        section.minutes ? ` — ${section.minutes} دقائق` : "",
      ),
      h("p", { "data-edit-field": "text", dangerouslySetInnerHTML: { __html: inlineText(section.text) } }),
    )),
  );
}
