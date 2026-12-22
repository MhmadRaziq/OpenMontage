import type { AssessmentQuestion } from "./types.ts";

export type UnifiedQuestionFormat =
  | "mcq"
  | "true_false"
  | "short_answer"
  | "long_answer"
  | "practical_scenario"
  | "algorithm"
  | "flowchart"
  | "written";

export type QuestionFormatInput = {
  type?: string;
  kind?: string;
  questionType?: string;
  prompt?: string;
  answerSpaceHint?: string;
  comparison?: unknown;
};

export type UnifiedAnswerSpace = {
  format: UnifiedQuestionFormat;
  lines: number;
  labelAr: string;
  drawingArea?: boolean;
};

const letterLabels = ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح"] as const;

export function questionFormatOf(question: QuestionFormatInput): UnifiedQuestionFormat {
  const kind = (question.kind ?? question.type ?? "").toLowerCase();
  const type = (question.questionType === "practical_scenario" ? question.questionType :
    kind === "mcq" || kind === "true_false" || kind === "comparison" || kind === "calculation" || kind === "image"
      ? kind
      : question.questionType ?? kind ?? question.type ?? "").toLowerCase();
  const text = `${type} ${question.prompt ?? ""} ${question.answerSpaceHint ?? ""}`;
  if (type === "mcq") return "mcq";
  if (type === "true_false") return "true_false";
  if (type === "practical_scenario") return "practical_scenario";
  if (/flowchart|مخطط\s*(?:سير|انسياب)|ارسم.{0,20}(?:مخطط|انسياب)/iu.test(text)) return "flowchart";
  if (/algorithm|خوارزمية|الخوارزمية|اكتب.{0,20}خطوات\s*الحل/iu.test(text)) return "algorithm";
  if (/long_answer|essay|explanation|writing|performance_task|calculation|problem|ناقش|اشرح بالتفصيل|فسّر|علّل|قارن/iu.test(text)) return "long_answer";
  if (/short_answer|short|definition|fill_blank|procedure|experiment/iu.test(type)) return "short_answer";
  return "written";
}

export function unifiedAnswerSpace(question: QuestionFormatInput): UnifiedAnswerSpace {
  const format = questionFormatOf(question);
  const hint = question.answerSpaceHint ?? "";
  if (format === "mcq" || format === "true_false") return { format, lines: 0, labelAr: "" };
  if (/جدول|مقارنة/iu.test(hint) || question.kind === "comparison" || question.comparison) {
    return { format: "long_answer", lines: 2, labelAr: "المقارنة:" };
  }
  if (format === "flowchart") return { format, lines: 0, labelAr: "مخطط سير العمليات:", drawingArea: true };
  if (format === "algorithm") return { format, lines: 5, labelAr: "الخوارزمية:" };
  if (format === "practical_scenario") return /Kotlin|كوتلن|برنامج كامل/iu.test(hint)
    ? { format, lines: 14, labelAr: "اكتب البرنامج واختبره:" }
    : { format, lines: 3, labelAr: "حل المسألة:" };
  if (/رسم|تسمية|صورة/iu.test(hint) || question.kind === "image") {
    return { format: "flowchart", lines: 0, labelAr: "التسمية:", drawingArea: true };
  }
  if (/خطوات|عمل|حساب/iu.test(hint) || question.kind === "calculation") {
    return { format: "long_answer", lines: 4, labelAr: "العمل:" };
  }
  if (format === "long_answer") return { format, lines: 5, labelAr: "" };
  if (question.kind === "fill_blank" || /ما المقصود|عرّف/iu.test(question.prompt ?? "")) {
    return { format: "short_answer", lines: 1, labelAr: "" };
  }
  return { format: "short_answer", lines: 2, labelAr: "" };
}

export function questionChoiceLabel(index: number): string {
  return letterLabels[index] ?? String(index + 1);
}

export function questionNeedsSingleOptionColumn(options: readonly string[]): boolean {
  return options.some(option => option.trim().length > 48);
}

export function answerSpaceForQuestion(question: AssessmentQuestion): UnifiedAnswerSpace {
  return unifiedAnswerSpace(question);
}
