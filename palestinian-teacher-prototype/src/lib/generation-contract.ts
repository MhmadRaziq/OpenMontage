import type { Artifact, Config, Selection, Task } from "../types.ts";
import { assessmentDocumentTypes } from "./document-types.ts";

/** Explicit document types accepted by the live generation contract. */
export const liveDocumentTypes = ["worksheet", "lesson_plan", ...assessmentDocumentTypes] as const;
export type LiveDocumentType = (typeof liveDocumentTypes)[number];
export const practicalAssessmentTypes = assessmentDocumentTypes.filter(type => type !== "midterm_exam");
export type PracticalAssessmentType = (typeof practicalAssessmentTypes)[number];
export const practicalTrainingSubjectId = "subject-practical-training";

export function isPracticalAssessmentType(value: unknown): value is PracticalAssessmentType {
  return practicalAssessmentTypes.some((entry) => entry === value);
}

/** Runtime invariant shared by request builders and the server boundary. */
export function assertPracticalAssessmentRequest(input: unknown): void {
  if (!input || typeof input !== "object") return;
  const value = input as { task?: unknown; documentType?: unknown; selection?: { subjectId?: unknown } };
  if (value.selection?.subjectId !== practicalTrainingSubjectId) return;
  if (value.task !== "exam" || !isPracticalAssessmentType(value.documentType))
    throw new GenerationError("practical_assessment_type_required");
}

export function isLiveDocumentType(value: unknown): value is LiveDocumentType {
  return liveDocumentTypes.some((entry) => entry === value);
}

export type GenerationInput = {
  task: Task;
  selection: Selection;
  config: Config;
  documentType?: LiveDocumentType;
};

/**
 * Maps the live request contract to a document type. An explicit documentType
 * always wins; legacy worksheet and lesson-plan requests remain what their task
 * says. A bare `exam` task is deliberately left unmapped because it is
 * ambiguous.
 */
export function resolveLiveDocumentType(input: unknown): LiveDocumentType | undefined {
  if (!input || typeof input !== "object") return undefined;
  const value = input as { task?: unknown; documentType?: unknown };
  if (isLiveDocumentType(value.documentType)) return value.documentType;
  if (value.task === "worksheet") return "worksheet";
  // `lesson_plan` is a unique task with exactly one document type, so it is
  // unambiguous without a redundant documentType field.
  if (value.task === "lesson_plan") return "lesson_plan";
  return undefined;
}

export interface GenerationProvider {
  generate(input: GenerationInput, school: string): Promise<Artifact>;
}
export type GenerationQualityFinding={code:string;path:string;severity:'FAIL'|'WARNING';category?:string};
export type GenerationErrorDiagnostic = {path:string;validator:string;expected:string;actual:string;findings?:GenerationQualityFinding[]};
export class GenerationError extends Error {
  readonly code: string;
  readonly diagnostic?: GenerationErrorDiagnostic;
  constructor(code: string, diagnostic?: GenerationErrorDiagnostic) {
    super(code);
    this.code = code;
    this.diagnostic = diagnostic;
  }
}
export const sectionTypes = [
  "objectives",
  "materials",
  "introduction",
  "main_activity",
  "teacher_role",
  "student_role",
  "practice",
  "assessment",
  "homework",
] as const;
export const questionTypes = ["mcq", "true_false", "short", "problem"] as const;
export const timedSections = [
  "introduction",
  "main_activity",
  "practice",
  "assessment",
];
