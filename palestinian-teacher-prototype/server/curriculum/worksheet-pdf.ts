import { createElement } from "react";
import { ExamPrintDocument } from "../../src/document-engine/exam-print.ts";
import { LessonPlanPrintDocument } from "../../src/document-engine/lesson-plan-print.ts";
import { WorksheetPrintDocument } from "../../src/document-engine/worksheet-print.ts";
import type { Artifact } from "../../src/types.ts";
import { approvedDocumentPrint, renderApprovedDocumentPdf } from "./approved-document-pdf.ts";

export function approvedWorksheetPrint(artifact: Artifact, version: number, fingerprint: string) {
  return approvedDocumentPrint(artifact, "worksheet", version, fingerprint);
}
export function renderWorksheetPdf(artifact: Artifact, view: number) {
  return renderApprovedDocumentPdf(createElement(WorksheetPrintDocument, { artifact, view }));
}
export function approvedLessonPlanPrint(artifact: Artifact, version: number, fingerprint: string) {
  return approvedDocumentPrint(artifact, "lesson_plan", version, fingerprint);
}
export function renderLessonPlanPdf(artifact: Artifact) {
  return renderApprovedDocumentPdf(createElement(LessonPlanPrintDocument, { artifact }));
}
export function approvedExamPrint(artifact: Artifact, version: number, fingerprint: string) {
  return approvedDocumentPrint(artifact, "exam", version, fingerprint);
}
export function renderExamPdf(artifact: Artifact, view: number) {
  return renderApprovedDocumentPdf(createElement(ExamPrintDocument, { artifact, view }));
}
