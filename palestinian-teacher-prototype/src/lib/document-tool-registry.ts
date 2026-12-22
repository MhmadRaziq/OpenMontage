/**
 * Canonical document-tool registry — describes every user-visible creation tool.
 *
 * This registry is the capability source used by UI + API + tests. It does not
 * create generation paths itself; it declares what tools exist, what document
 * types and assessment subtypes they accept, which grade bands and subject
 * archetypes they support, what scope they require, and which validation
 * policy and renderer apply.
 *
 * No live path should reconstruct document meaning from `task` alone — every
 * capability must be looked up through this registry.
 */
import type { CanonicalDocumentType, AssessmentDocumentType, GenerationRouteId } from "./document-types";
import type { GradeBandId } from "../assessment-style/types";

export const documentToolRegistryVersion = "document-tool-registry-v1" as const;

/** Scope of source material required for generation. */
export type SourceScope =
  | "single_lesson"   // one lesson from one unit
  | "single_unit"     // all lessons of one unit
  | "multi_unit"      // lessons across multiple units
  | "whole_subject";  // all lessons of one subject

/** Validation policy variant applied to generated output. */
export type ValidationPolicy =
  | "worksheet_v1"
  | "exam_v1"
  | "lesson_plan_v1"
  | "practical_training_v1";

/** Renderer variant applied to student/teacher/PDF output. */
export type RendererVariant =
  | "worksheet_renderer"
  | "exam_renderer"
  | "lesson_plan_renderer"
  | "practical_training_renderer";

/** Teacher-review requirements per tool. */
export type TeacherReviewRequirement =
  | "human_review_required"   // human must review before FINAL
  | "review_optional";        // review advised but not required

/** Print/PDF capability per tool. */
export type PrintCapability =
  | "a4_print"                // A4 print supported
  | "print_with_answers"      // teacher version includes answers
  | "print_no_answers";       // student version only

export interface DocumentToolCapability {
  /** Canonical tool id used by UI + API + tests. */
  readonly id: string;
  /** Human-readable label in Arabic. */
  readonly labelAr: string;
  /** Canonical document type this tool produces. */
  readonly documentType: CanonicalDocumentType;
  /** Allowed assessment subtype (only meaningful for exams). */
  readonly assessmentType?: AssessmentDocumentType;
  /** Canonical generation route this tool uses. */
  readonly route: GenerationRouteId;
  /** Grade bands this tool supports. */
  readonly gradeBands: readonly GradeBandId[];
  /** Subject archetypes this tool supports. */
  readonly subjectArchetypes: readonly string[];
  /** Required source scope for generation. */
  readonly sourceScope: SourceScope;
  /** Whether single-lesson selection is supported. */
  readonly singleLesson: boolean;
  /** Whether multi-lesson selection is supported. */
  readonly multiLesson: boolean;
  /** Whether single-unit selection is supported. */
  readonly singleUnit: boolean;
  /** Whether multi-unit selection is supported. */
  readonly multiUnit: boolean;
  /** Marks policy description. */
  readonly marksPolicy: string;
  /** Output schema id for this tool. */
  readonly outputSchema: string;
  /** Validation policy applied to generated output. */
  readonly validationPolicy: ValidationPolicy;
  /** Renderer variant for student/teacher/PDF output. */
  readonly renderer: RendererVariant;
  /** Teacher-review requirement. */
  readonly teacherReview: TeacherReviewRequirement;
  /** Print/PDF capability. */
  readonly printCapability: PrintCapability;
  /** Whether this tool is currently enabled in production. */
  readonly enabled: boolean;
  /** Typed disabled reason when disabled. */
  readonly disabledReason?: string;
}

/** Canonical document-tool registry — single source of truth. */
export const documentToolRegistry: Readonly<Record<string, DocumentToolCapability>> = Object.freeze({
  /** Worksheet — universal canonical tool for all subjects/grades. */
  worksheet: {
    id: "worksheet",
    labelAr: "ورقة عمل",
    documentType: "worksheet",
    assessmentType: undefined,
    route: "WORKSHEET_GROUNDED",
    gradeBands: ["grades-1-4", "grades-5-7", "grades-8-10", "grades-11-12"],
    subjectArchetypes: [
      "EARLY_PRIMARY", "LANGUAGE_ARABIC", "LANGUAGE_ENGLISH", "MATHEMATICS",
      "SCIENCE", "HUMANITIES_SOCIAL", "ISLAMIC_STUDIES", "COMPUTER_TECHNOLOGY",
      "VOCATIONAL_THEORY", "VOCATIONAL_PRACTICAL", "PROGRAMMING_PRACTICAL",
    ],
    sourceScope: "single_lesson",
    singleLesson: true,
    multiLesson: true,
    singleUnit: true,
    multiUnit: false,
    marksPolicy: "sum of enabled row marks; target = sum(count × marks)",
    outputSchema: "worksheet_v1",
    validationPolicy: "worksheet_v1",
    renderer: "worksheet_renderer",
    teacherReview: "human_review_required",
    printCapability: "a4_print",
    enabled: true,
  },
  /** Lesson plan — canonical pipeline implementation. */
  lesson_plan: {
    id: "lesson_plan",
    labelAr: "تحضير درس",
    documentType: "lesson_plan",
    assessmentType: undefined,
    route: "LESSON_PLAN_GROUNDED",
    gradeBands: ["grades-1-4", "grades-5-7", "grades-8-10", "grades-11-12"],
    subjectArchetypes: [
      "EARLY_PRIMARY", "LANGUAGE_ARABIC", "LANGUAGE_ENGLISH", "MATHEMATICS",
      "SCIENCE", "HUMANITIES_SOCIAL", "ISLAMIC_STUDIES", "COMPUTER_TECHNOLOGY",
      "VOCATIONAL_THEORY", "VOCATIONAL_PRACTICAL", "PROGRAMMING_PRACTICAL",
    ],
    sourceScope: "single_lesson",
    singleLesson: true,
    multiLesson: false,
    singleUnit: true,
    multiUnit: false,
    marksPolicy: "N/A — lesson plans do not use marks; duration-based timing",
    outputSchema: "lesson_plan_v1",
    validationPolicy: "lesson_plan_v1",
    renderer: "lesson_plan_renderer",
    teacherReview: "human_review_required",
    printCapability: "a4_print",
    enabled: true,
    disabledReason: "LESSON_PLAN_PIPELINE_UNAVAILABLE",
  },
  /** Daily exam — school assessment subtype. */
  daily_exam: {
    id: "daily_exam",
    labelAr: "اختبار يومي",
    documentType: "exam",
    assessmentType: "daily_exam",
    route: "ASSESSMENT_GROUNDED",
    gradeBands: ["grades-1-4", "grades-5-7", "grades-8-10", "grades-11-12"],
    subjectArchetypes: [
      "EARLY_PRIMARY", "LANGUAGE_ARABIC", "LANGUAGE_ENGLISH", "MATHEMATICS",
      "SCIENCE", "HUMANITIES_SOCIAL", "ISLAMIC_STUDIES", "COMPUTER_TECHNOLOGY",
      "VOCATIONAL_THEORY", "VOCATIONAL_PRACTICAL", "PROGRAMMING_PRACTICAL",
    ],
    sourceScope: "single_lesson",
    singleLesson: true,
    multiLesson: false,
    singleUnit: true,
    multiUnit: false,
    marksPolicy: "assessment profile marks (e.g. 10 for daily_exam)",
    outputSchema: "exam_v1",
    validationPolicy: "exam_v1",
    renderer: "exam_renderer",
    teacherReview: "human_review_required",
    printCapability: "print_with_answers",
    enabled: true,
  },
  /** Daily exam 2 — school assessment subtype. */
  daily_exam_2: {
    id: "daily_exam_2",
    labelAr: "اختبار يومي 2",
    documentType: "exam",
    assessmentType: "daily_exam_2",
    route: "ASSESSMENT_GROUNDED",
    gradeBands: ["grades-1-4", "grades-5-7", "grades-8-10", "grades-11-12"],
    subjectArchetypes: [
      "EARLY_PRIMARY", "LANGUAGE_ARABIC", "LANGUAGE_ENGLISH", "MATHEMATICS",
      "SCIENCE", "HUMANITIES_SOCIAL", "ISLAMIC_STUDIES", "COMPUTER_TECHNOLOGY",
      "VOCATIONAL_THEORY", "VOCATIONAL_PRACTICAL", "PROGRAMMING_PRACTICAL",
    ],
    sourceScope: "single_lesson",
    singleLesson: true,
    multiLesson: false,
    singleUnit: true,
    multiUnit: false,
    marksPolicy: "assessment profile marks (e.g. 20 for daily_exam_2)",
    outputSchema: "exam_v1",
    validationPolicy: "exam_v1",
    renderer: "exam_renderer",
    teacherReview: "human_review_required",
    printCapability: "print_with_answers",
    enabled: true,
  },
  /** Monthly exam — school assessment subtype. */
  monthly_exam: {
    id: "monthly_exam",
    labelAr: "اختبار شهري",
    documentType: "exam",
    assessmentType: "monthly_exam",
    route: "ASSESSMENT_GROUNDED",
    gradeBands: ["grades-1-4", "grades-5-7", "grades-8-10", "grades-11-12"],
    subjectArchetypes: [
      "EARLY_PRIMARY", "LANGUAGE_ARABIC", "LANGUAGE_ENGLISH", "MATHEMATICS",
      "SCIENCE", "HUMANITIES_SOCIAL", "ISLAMIC_STUDIES", "COMPUTER_TECHNOLOGY",
      "VOCATIONAL_THEORY", "VOCATIONAL_PRACTICAL", "PROGRAMMING_PRACTICAL",
    ],
    sourceScope: "single_lesson",
    singleLesson: true,
    multiLesson: true,
    singleUnit: true,
    multiUnit: true,
    marksPolicy: "assessment profile marks (e.g. 40 for monthly_exam)",
    outputSchema: "exam_v1",
    validationPolicy: "exam_v1",
    renderer: "exam_renderer",
    teacherReview: "human_review_required",
    printCapability: "print_with_answers",
    enabled: true,
  },
  /** Final exam — school assessment subtype. */
  final_exam: {
    id: "final_exam",
    labelAr: "الاختبار النهائي",
    documentType: "exam",
    assessmentType: "final_exam",
    route: "ASSESSMENT_GROUNDED",
    gradeBands: ["grades-1-4", "grades-5-7", "grades-8-10", "grades-11-12"],
    subjectArchetypes: [
      "EARLY_PRIMARY", "LANGUAGE_ARABIC", "LANGUAGE_ENGLISH", "MATHEMATICS",
      "SCIENCE", "HUMANITIES_SOCIAL", "ISLAMIC_STUDIES", "COMPUTER_TECHNOLOGY",
      "VOCATIONAL_THEORY", "VOCATIONAL_PRACTICAL", "PROGRAMMING_PRACTICAL",
    ],
    sourceScope: "multi_unit",
    singleLesson: false,
    multiLesson: true,
    singleUnit: false,
    multiUnit: true,
    marksPolicy: "assessment profile marks (e.g. 80 for final_exam)",
    outputSchema: "exam_v1",
    validationPolicy: "exam_v1",
    renderer: "exam_renderer",
    teacherReview: "human_review_required",
    printCapability: "print_with_answers",
    enabled: true,
  },
  /** Midterm exam — school assessment subtype, only if supported by policy. */
  midterm_exam: {
    id: "midterm_exam",
    labelAr: "اختبار نصفي",
    documentType: "exam",
    assessmentType: "midterm_exam",
    route: "ASSESSMENT_GROUNDED",
    gradeBands: ["grades-1-4", "grades-5-7", "grades-8-10", "grades-11-12"],
    subjectArchetypes: [
      "EARLY_PRIMARY", "LANGUAGE_ARABIC", "LANGUAGE_ENGLISH", "MATHEMATICS",
      "SCIENCE", "HUMANITIES_SOCIAL", "ISLAMIC_STUDIES", "COMPUTER_TECHNOLOGY",
      "VOCATIONAL_THEORY", "VOCATIONAL_PRACTICAL", "PROGRAMMING_PRACTICAL",
    ],
    sourceScope: "single_unit",
    singleLesson: false,
    multiLesson: true,
    singleUnit: true,
    multiUnit: false,
    marksPolicy: "assessment profile marks if supported by policy",
    outputSchema: "exam_v1",
    validationPolicy: "exam_v1",
    renderer: "exam_renderer",
    teacherReview: "human_review_required",
    printCapability: "print_with_answers",
    enabled: false,
    disabledReason: "NOT_IMPLEMENTED_MIDTERM_EXAM",
  },
});

/** Resolves the capability a request names. */
export function documentToolCapability(id: string): DocumentToolCapability | undefined {
  return Object.hasOwn(documentToolRegistry, id) ? documentToolRegistry[id] : undefined;
}

/** Resolves the capability for a document type + assessment type combination. */
export function documentToolCapabilityByType(
  documentType: CanonicalDocumentType,
  assessmentType?: AssessmentDocumentType,
): DocumentToolCapability | undefined {
  for (const cap of Object.values(documentToolRegistry)) {
    if (cap.documentType === documentType && cap.assessmentType === assessmentType) {
      return cap;
    }
  }
  return undefined;
}

/** Everything the UI may render: enabled routes plus typed disabled cards. */
export function visibleDocumentToolCards(): readonly DocumentToolCapability[] {
  return Object.values(documentToolRegistry)
    .filter((entry): entry is DocumentToolCapability => !!entry);
}

/** Returns only enabled (actionable) tool capabilities. */
export function enabledDocumentToolCards(): readonly DocumentToolCapability[] {
  return Object.values(documentToolRegistry)
    .filter((entry): entry is DocumentToolCapability => !!entry && entry.enabled);
}

/** All document types supported by at least one enabled tool. */
export function supportedDocumentTypes(): readonly CanonicalDocumentType[] {
  return [...new Set(
    Object.values(documentToolRegistry)
      .filter((c): c is DocumentToolCapability => !!c && c.enabled)
      .map((c) => c.documentType)
  )];
}

/** All assessment subtypes supported by at least one enabled tool. */
export function supportedAssessmentTypes(): readonly AssessmentDocumentType[] {
  return [...new Set(
    Object.values(documentToolRegistry)
      .filter((c): c is DocumentToolCapability => !!c && c.enabled && c.assessmentType !== undefined)
      .map((c) => c.assessmentType!)
  )];
}
