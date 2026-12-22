/**
 * Canonical document-type contract.
 *
 * Every document type the product can show must be described here exactly
 * once. A visible card either resolves to a generation route or carries a
 * typed disabled reason. There is no third state and no generic
 * `unsupported_document_type` fallback: unknown input is an explicit
 * `DOCUMENT_TYPE_UNKNOWN` failure.
 */
export const documentTypeContractVersion = "document-type-v1" as const;

/** The three product-level tasks. Persisted `type` keeps this vocabulary. */
export const canonicalDocumentTypes = ["worksheet", "exam", "lesson_plan"] as const;
export type CanonicalDocumentType = (typeof canonicalDocumentTypes)[number];

/** Concrete school assessment subtypes. */
export const assessmentDocumentTypes = ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam", "midterm_exam"] as const;
export type AssessmentDocumentType = (typeof assessmentDocumentTypes)[number];

/** Concrete document ids a request may name (bare `exam` is not concrete). */
export const concreteDocumentTypes = ["worksheet", "lesson_plan", ...assessmentDocumentTypes] as const;
export type ConcreteDocumentType = (typeof concreteDocumentTypes)[number];

export const generationRouteIds = [
  "WORKSHEET_GROUNDED",
  "ASSESSMENT_GROUNDED",
  "LESSON_PLAN_GROUNDED",
  "DISABLED",
] as const;
export type GenerationRouteId = (typeof generationRouteIds)[number];

export type DisabledReason =
  | "ASSESSMENT_TYPE_REQUIRED"
  | "NOT_IMPLEMENTED_MIDTERM_EXAM"
  | "UNSUPPORTED_DOCUMENT_TYPE"
  | "LESSON_PLAN_PIPELINE_UNAVAILABLE";

export type DocumentTypeCapability = {
  /** Raw id accepted from the UI or API. */
  readonly id: string;
  readonly canonical: CanonicalDocumentType;
  readonly assessmentType?: AssessmentDocumentType;
  readonly route: GenerationRouteId;
  readonly enabled: boolean;
  readonly disabledReason?: DisabledReason;
};

const worksheet: DocumentTypeCapability = {
  id: "worksheet", canonical: "worksheet", route: "WORKSHEET_GROUNDED", enabled: true,
};
const lessonPlan: DocumentTypeCapability = {
  id: "lesson_plan", canonical: "lesson_plan", route: "DISABLED", enabled: false, disabledReason: "LESSON_PLAN_PIPELINE_UNAVAILABLE",
};
const bareExam: DocumentTypeCapability = {
  id: "exam", canonical: "exam", route: "DISABLED", enabled: false, disabledReason: "ASSESSMENT_TYPE_REQUIRED",
};
const assessment = (assessmentType: AssessmentDocumentType): DocumentTypeCapability => ({
  id: assessmentType, canonical: "exam", assessmentType, route: "ASSESSMENT_GROUNDED", enabled: true,
});
const midterm: DocumentTypeCapability = {
  id: "midterm_exam", canonical: "exam", assessmentType: "monthly_exam", route: "DISABLED", enabled: false,
  disabledReason: "NOT_IMPLEMENTED_MIDTERM_EXAM",
};

export const documentTypeRegistry: Readonly<Record<string, DocumentTypeCapability>> = Object.freeze({
  worksheet, lesson_plan: lessonPlan, exam: bareExam,
  daily_exam: assessment("daily_exam"),
  monthly_exam: assessment("monthly_exam"),
  daily_exam_2: assessment("daily_exam_2"),
  final_exam: assessment("final_exam"),
  midterm_exam: midterm,
});

export function documentTypeCapability(id: string): DocumentTypeCapability | undefined {
  return Object.hasOwn(documentTypeRegistry, id) ? documentTypeRegistry[id] : undefined;
}

/**
 * Resolves the capability a request names. `task` is only used to reject an
 * unmapped bare `exam`; it never silently implies a document type. Callers
 * must pass the explicit document id (when present) and the request task.
 */
export function resolveDocumentType(input: { task?: unknown; documentType?: unknown }):
  | { ok: true; capability: DocumentTypeCapability }
  | { ok: false; code: "DOCUMENT_TYPE_REQUIRED" | "DOCUMENT_TYPE_UNKNOWN" | DisabledReason; disabled?: DocumentTypeCapability } {
  const named = input.documentType;
  if (named !== undefined) {
    const capability = typeof named === "string" ? documentTypeCapability(named) : undefined;
    if (!capability) return { ok: false, code: "DOCUMENT_TYPE_UNKNOWN" };
    if (!capability.enabled) {
      const reason = capability.disabledReason ?? "UNSUPPORTED_DOCUMENT_TYPE";
      return { ok: false, code: reason, disabled: capability };
    }
    return { ok: true, capability };
  }
  if (input.task === "worksheet") return { ok: true, capability: worksheet };
  if (input.task === "lesson_plan") return { ok: true, capability: lessonPlan };
  if (input.task === "exam") return { ok: false, code: "ASSESSMENT_TYPE_REQUIRED", disabled: bareExam };
  return { ok: false, code: "DOCUMENT_TYPE_REQUIRED" };
}

/** Everything the UI may render: enabled routes plus typed disabled cards. */
export function visibleDocumentTypeCards(): readonly DocumentTypeCapability[] {
  return ["worksheet", "exam", ...assessmentDocumentTypes, "lesson_plan"]
    .map((id) => documentTypeCapability(id))
    .filter((entry): entry is DocumentTypeCapability => !!entry);
}

export type DocumentTypeResolution =
  | { readonly ok: true; readonly capability: DocumentTypeCapability }
  | { readonly ok: false; readonly code: string; readonly disabled?: DocumentTypeCapability };

/**
 * Bridges the legacy `GenerationError` boundary. The legacy code maps the
 * lower-cased code to an HTTP status; the typed code is preserved.
 */
export function documentTypeErrorCode(code: string): string {
  switch (code) {
    case "ASSESSMENT_TYPE_REQUIRED": return "document_type_required";
    case "NOT_IMPLEMENTED_MIDTERM_EXAM": return "document_type_not_implemented";
    case "UNSUPPORTED_DOCUMENT_TYPE": return "document_type_not_implemented";
    case "DOCUMENT_TYPE_UNKNOWN": return "document_type_unknown";
    default: return "document_type_required";
  }
}
