import type { LiveDocumentType } from "./generation-contract.ts";
import { assessmentDocumentTypes, documentTypeCapability } from "./document-types.ts";

/** All exam subtypes the teacher-facing selector knows about. */
export const examDocumentTypes = assessmentDocumentTypes;
export type ExamDocumentType = (typeof examDocumentTypes)[number];

/** School subtypes accepted by the live generation contract; midterm remains unsupported. */
export type SupportedExamDocumentType = Extract<ExamDocumentType, LiveDocumentType>;
/** Retained monthly shortcut for existing deep links and monthly planners. */
export const supportedExamDocumentType = "monthly_exam" as const satisfies SupportedExamDocumentType;

const examLabels: Record<ExamDocumentType, string> = {
  daily_exam: "يومي 1",
  monthly_exam: "اختبار شهري",
  daily_exam_2: "يومي 2",
  midterm_exam: "اختبار نصفي",
  final_exam: "اختبار نهائي",
};

/**
 * UI options come from the canonical registry. A card is enabled only when the
 * registry routes it; otherwise it carries the typed disabled reason.
 */
export const examTypeOptions = examDocumentTypes.map((value) => {
  const capability = documentTypeCapability(value);
  return {
    value,
    labelAr: examLabels[value],
    enabled: capability?.enabled === true,
    ...(capability?.disabledReason ? { disabledReason: capability.disabledReason } : {}),
  };
}) as readonly {
  readonly value: ExamDocumentType;
  readonly labelAr: string;
  readonly enabled: boolean;
  readonly disabledReason?: string;
}[];

export function examTypeLabel(value: LiveDocumentType | ExamDocumentType | undefined): string | undefined {
  if (!value) return undefined;
  // LiveDocumentType includes worksheet, exam subtypes
  // ExamDocumentType includes midterm_exam which is not in LiveDocumentType
  // We need to handle both
  const allLabels: Record<string, string> = {
    ...examLabels,
    worksheet: "ورقة عمل",
    lesson_plan: "خطة درس",
  };
  return allLabels[value];
}

export function isSupportedExamDocumentType(value: unknown): value is SupportedExamDocumentType {
  return documentTypeCapability(typeof value === "string" ? value : "")?.enabled === true &&
    (assessmentDocumentTypes as readonly unknown[]).includes(value);
}

export function isExamDocumentType(value: unknown): value is ExamDocumentType {
  return typeof value === "string" && (examDocumentTypes as readonly string[]).includes(value);
}
