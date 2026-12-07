import type { LiveDocumentType } from "./generation-contract.ts";

/** All exam subtypes the teacher-facing selector knows about. */
export const examDocumentTypes = ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam", "midterm_exam"] as const;
export type ExamDocumentType = (typeof examDocumentTypes)[number];

/** School subtypes accepted by the live generation contract; midterm remains unsupported. */
export type SupportedExamDocumentType = Extract<ExamDocumentType, LiveDocumentType>;
/** Retained monthly shortcut for existing deep links and monthly planners. */
export const supportedExamDocumentType = "monthly_exam" as const satisfies SupportedExamDocumentType;

export const examTypeOptions = [
  { value: "daily_exam", labelAr: "يومي 1", enabled: true },
  { value: "monthly_exam", labelAr: "اختبار شهري", enabled: true },
  { value: "daily_exam_2", labelAr: "يومي 2", enabled: true },
  { value: "midterm_exam", labelAr: "اختبار نصفي", enabled: false },
  { value: "final_exam", labelAr: "اختبار نهائي", enabled: true },
] as const satisfies readonly {
  readonly value: ExamDocumentType;
  readonly labelAr: string;
  readonly enabled: boolean;
}[];

export function isSupportedExamDocumentType(value: unknown): value is SupportedExamDocumentType {
  return examTypeOptions.some(option=>option.enabled&&option.value===value);
}

/** Teacher-facing Arabic label; internal values are never rendered. */
export function examTypeLabel(value: ExamDocumentType | LiveDocumentType | undefined): string | undefined {
  return examTypeOptions.find((option) => option.value === value)?.labelAr;
}
