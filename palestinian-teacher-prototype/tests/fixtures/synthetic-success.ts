import type { Grounding } from "../../server/curriculum/visual-pilot.ts";
import { defaultConfig } from "../../src/lib/generation.ts";

export const syntheticConfig = { ...defaultConfig("worksheet", "synthetic-lesson"),
  rows: defaultConfig("worksheet", "synthetic-lesson").rows.map((row) => ({ ...row, enabled: row.type === "short", count: 1 })) };
export function syntheticGrounding(): Grounding {
  const pages = Array.from({ length: 7 }, (_, i) => i + 8);
  const lesson = { id: "synthetic-lesson", unitId: "synthetic-unit", titleAr: "درس تجريبي", startPdfPage: 8, endPdfPage: 14,
    startPrintedPage: 4, endPrintedPage: 10, pages: pages.map((page) => ({ page })), approval: { visualDependency: false } };
  const selection = { gradeId: "synthetic-grade", subjectId: "synthetic-science", semesterId: "1", unitId: "synthetic-unit", lessonId: "synthetic-lesson" };
  return { provenance: { requestId: "placeholder", assignmentId: "synthetic-assignment", bookEditionId: "synthetic-edition", pdfSha256: "synthetic-sha", unitId: "synthetic-unit", lessonIds: [lesson.id], physicalPages: pages, groundingMode: "VISUAL_ONLY", sourceTextHash: "synthetic", rightsStatus: "fixture", pages: pages.map((physicalPage) => ({ physicalPage, textSource: "NONE" })) },
    context: { task: "worksheet", input: { task: "worksheet", selection, config: syntheticConfig }, config: syntheticConfig,
      anchor: { grade: { id: "synthetic-grade", label: "صف تجريبي" }, subject: { id: "synthetic-science", label: "علوم تجريبية" }, semester: { number: 1, label: "الفصل الأول" }, lesson: { id: lesson.id }, bookEditionId: "synthetic-edition" },
      lessons: [lesson], units: [{ id: "synthetic-unit", titleAr: "وحدة تجريبية" }] },
    lessons: [{ id: lesson.id, title: lesson.titleAr, pages }],
    pages: pages.map((physicalPage) => ({ physicalPage, printedPage: physicalPage - 4, text: "المادة التجريبية", textSource: "HUMAN_REVIEWED", bookEditionId: "synthetic-edition", pdfSha256: "synthetic-sha" })) } as unknown as Grounding;
}
export function syntheticPack() {
  return { concepts: [{ id: "c1", label: "مفهوم تجريبي", explanation: "وصف تجريبي", sourcePages: [8] }], facts: [], definitions: [], relationships: [], scientificNotation: [], tables: [], figures: [], learningObjectivesSuggested: [], questionOpportunities: [] };
}
export function syntheticWorksheet() {
  return { title: "ورقة تجريبية", instructions: "أجب عن السؤال", insufficientSource: false, lowConfidence: false, groundingSuspect: false,
    questions: [{ type: "short", lessonId: "synthetic-lesson", prompt: "ما المفهوم التجريبي؟", expression: null, options: [], answer: "مفهوم تجريبي", marks: 2, rubric: "علامتان للإجابة", sourcePages: [8], requiresVisualContext: false, sourceEvidence: ["synthetic-lesson:concept:c1"], answerEvidence: ["synthetic-lesson:concept:c1"] }] };
}
