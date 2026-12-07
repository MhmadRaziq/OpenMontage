import type { AssessmentQuestion } from "./types.ts";
import { unifiedAnswerSpace, type UnifiedQuestionFormat } from "./question-formatting.ts";

export const answerSpaceVersion = "unified-question-formatting-v1" as const;

export type AnswerSpaceStyle =
  | "options"
  | "short_line"
  | "two_lines"
  | "long_lines"
  | "working"
  | "algorithm"
  | "comparison_table"
  | "diagram_area"
  | "flowchart_area";

export type AnswerSpacePlan = {
  style: AnswerSpaceStyle;
  format: UnifiedQuestionFormat;
  lines: number;
  labelAr: string;
  drawingArea?: boolean;
};

export function answerSpaceForQuestion(question: AssessmentQuestion): AnswerSpacePlan {
  const shared = unifiedAnswerSpace(question);
  if (shared.format === "mcq" || shared.format === "true_false") return { ...shared, style: "options" };
  if (question.kind === "comparison" || question.comparison || /جدول|مقارنة/iu.test(question.answerSpaceHint ?? "")) {
    return { ...shared, style: "comparison_table" };
  }
  if (shared.format === "flowchart" && shared.drawingArea) return { ...shared, style: "flowchart_area" };
  if (shared.format === "algorithm") return { ...shared, style: "algorithm" };
  if (question.kind === "image" || /رسم|تسمية|صورة/iu.test(question.answerSpaceHint ?? "")) {
    return { ...shared, style: "diagram_area", drawingArea: true };
  }
  if (question.kind === "calculation" || /خطوات|عمل|حساب/iu.test(question.answerSpaceHint ?? "")) {
    return { ...shared, style: "working" };
  }
  if (shared.format === "long_answer") return { ...shared, style: "long_lines" };
  if (shared.lines === 1) return { ...shared, style: "short_line" };
  return { ...shared, style: "two_lines" };
}
