/**
 * Canonical GenerationSpec — the single source of truth for a generation request.
 * 
 * All UI/API/provider layers must convert to this shape ONCE at the dispatcher boundary.
 * Downstream layers consume ONLY this shape.
 */
import type { CurriculumCoordinates } from "../data/teacher-curriculum";
import type { Config } from "../types";
import type { CanonicalDocumentType, AssessmentDocumentType } from "./document-types";
import type { SubjectProfile } from "./subject-profile";
import type { SubjectId } from "../assessment-style/types";
import type { SubjectArchetypeId, SubjectArchetype } from "./subject-archetypes.ts";
import { resolveSubjectArchetype, getSubjectArchetype } from "./subject-archetypes.ts";
import type { GradeBandId, GradeBandProfile } from "./grade-band-profiles.ts";
import { resolveGradeBand, getGradeBandProfile } from "./grade-band-profiles.ts";

export type { CanonicalDocumentType, AssessmentDocumentType };

export class GenerationSpecError extends Error {
  readonly code = "GENERATION_SPEC_ERROR";
  constructor(message: string) {
    super(message);
    this.name = "GenerationSpecError";
  }
}

export const generationSpecVersion = "generation-spec-v1" as const;

export type GenerationMode = "mock" | "local-ollama" | "development-openai" | "real-openai";

export type GroundingMode = "REVIEWED_TEXT_PLUS_VISUAL" | "RECONSTRUCTED_TEXT_PLUS_VISUAL" | "VISUAL_ONLY";

export interface GenerationSpec {
  readonly version: typeof generationSpecVersion;
  /** Unique identity for this generation request — used for idempotency. */
  readonly requestId: string;
  /** The teacher/account initiating the request. */
  readonly teacherId: string;
  /** Curriculum coordinates specifying exactly what content grounds this generation. */
  readonly curriculum: CurriculumCoordinates;
  /** The document type being generated. */
  readonly documentType: CanonicalDocumentType;
  /** The assessment subtype (for exams). */
  readonly assessmentType?: AssessmentDocumentType;
  /** The subject profile governing validation rules and blueprints. */
  readonly subjectProfile: SubjectProfile;
  /** The subject archetype governing pedagogical behavior. */
  readonly subjectArchetype: SubjectArchetypeId;
  /** The subject archetype definition. */
  readonly subjectArchetypeDef: SubjectArchetype;
  /** The grade band governing pedagogical behavior. */
  readonly gradeBand: GradeBandId;
  /** The grade band definition. */
  readonly gradeBandProfile: GradeBandProfile;
  /** The assessment profile governing blueprint and gate wiring. */
  readonly assessmentProfile: string;
  /** Generation mode determines provider, grounding, and validation path. */
  readonly mode: GenerationMode;
  /** Grounding mode determines what source material is available. */
  readonly groundingMode: GroundingMode;
  /** User-facing configuration (marks, duration, difficulty, etc.). */
  readonly config: Config;
  /** Source requirements derived from the selected lessons. */
  readonly sourceRequirements: SourceRequirements;
  /** Whether this is a dev-override generation (bypasses human-review gate). */
  readonly devOverride: boolean;
  /** Requested idempotency key for replay safety. */
  readonly idempotencyKey?: string;
}

export interface SourceRequirements {
  readonly requiredLessonIds: readonly string[];
  readonly requiredAssignmentIds: readonly string[];
  readonly requiredBookEditionIds: readonly string[];
  readonly mustHaveHumanReviewedSource: boolean;
  readonly allowVisualOnlyFallback: boolean;
}

/**
 * Canonical document type — matches document-types.ts CanonicalDocumentType.
 * Resolved document type after task→documentType mapping.
 */
export type LiveDocumentType = CanonicalDocumentType;

/**
 * Converts a UI/API request into the canonical GenerationSpec.
 * This is the SINGLE conversion point — all downstream code consumes GenerationSpec only.
 */
export interface GenerationSpecInput {
  teacherId: string;
  curriculum: CurriculumCoordinates;
  task: "worksheet" | "exam" | "lesson_plan";
  documentType?: CanonicalDocumentType;
  assessmentType?: AssessmentDocumentType;
  config: Config;
  mode: GenerationMode;
  devOverride?: boolean;
  idempotencyKey?: string;
  requestId?: string;
  raw?: unknown;
}

export function createGenerationSpec(input: GenerationSpecInput): GenerationSpec {
  const { teacherId, curriculum, task, documentType, assessmentType, config, mode, devOverride = false, idempotencyKey } = input;
  
  // Resolve document type
  const resolvedDocType = resolveDocumentType(task, documentType);
  
  // Resolve assessment type for exams
  const resolvedAssessmentType = task === "exam" ? (assessmentType ?? "monthly_exam") : undefined;
  
  // Resolve subject profile and archetype
  const subjectProfile = resolveSubjectProfile(curriculum.subjectId ?? "", curriculum.branchId, curriculum.specializationId);
  const subjectArchetypeId = resolveSubjectArchetype((curriculum.subjectId ?? "") as SubjectId);
  const subjectArchetypeDef = getSubjectArchetype(subjectArchetypeId);
  
  // Resolve grade band
  const gradeBand = resolveGradeBand(curriculum.gradeId ?? "");
  const gradeBandProfile = getGradeBandProfile(gradeBand);
  
  // Resolve assessment profile
  const assessmentProfile = resolveAssessmentProfile(resolvedAssessmentType ?? "worksheet");
  
  // Determine grounding mode
  const groundingMode = devOverride ? "VISUAL_ONLY" : "REVIEWED_TEXT_PLUS_VISUAL";
  
  // Build source requirements
  const sourceRequirements = buildSourceRequirements(curriculum, devOverride);
  
  // Generate request ID if not provided
  const requestId = input.idempotencyKey ?? generateRequestId(teacherId, curriculum, config);
  
  return {
    version: generationSpecVersion,
    requestId,
    teacherId,
    curriculum,
    documentType: resolvedDocType,
    assessmentType: resolvedAssessmentType,
    subjectProfile,
    subjectArchetype: subjectArchetypeId,
    subjectArchetypeDef,
    gradeBand,
    gradeBandProfile,
    assessmentProfile,
    mode,
    groundingMode,
    config,
    sourceRequirements,
    devOverride,
    idempotencyKey,
  };
}

/**
 * Alias for createGenerationSpec — kept for backward compatibility with books.ts.
 */
export const buildGenerationSpec = createGenerationSpec;

function resolveDocumentType(task: "worksheet" | "exam" | "lesson_plan", _documentType?: CanonicalDocumentType): CanonicalDocumentType {
  if (task === "worksheet") return "worksheet";
  if (task === "lesson_plan") return "lesson_plan";
  if (task === "exam") return "exam";
  return "worksheet";
}

export function resolveAssessmentProfile(documentType: string): string {
  switch (documentType) {
    case "worksheet": return "worksheet-blueprint-v1";
    case "exam":
    case "monthly_exam":
    case "daily_exam":
    case "daily_exam_2":
    case "final_exam":
      return "monthly-exam-blueprint-v1";
    case "lesson_plan": return "lesson-plan-blueprint-v1";
    default: return "worksheet-blueprint-v1";
  }
}

function resolveSubjectProfile(subjectId: string, _branchId?: string, _specializationId?: string): SubjectProfile {
  // This would be imported from subject-profile.ts
  // For now, return a basic profile
  return {
    id: subjectId as SubjectProfile["id"],
    version: "v1",
    labelAr: "",
    cognitiveWeights: { knowledge: 25, understanding: 25, application: 25, analysis: 25 },
    questionTypePreferences: [],
    discouragedPatterns: [],
    visualOpportunities: [],
    coverageTargets: [],
    answerSpaceHints: [],
    guidanceAr: [],
  };
}

function buildSourceRequirements(curriculum: CurriculumCoordinates, devOverride: boolean): SourceRequirements {
  return {
    requiredLessonIds: curriculum.lessonId ? [curriculum.lessonId] : [],
    requiredAssignmentIds: curriculum.assignmentId ? [curriculum.assignmentId] : [],
    // Book edition ID is resolved from the assignment during grounding resolution.
    // Do not use assignmentId as bookEditionId — they are distinct identifiers.
    requiredBookEditionIds: [],
    mustHaveHumanReviewedSource: !devOverride,
    allowVisualOnlyFallback: devOverride,
  };
}

function generateRequestId(teacherId: string, curriculum: CurriculumCoordinates, config: Config): string {
  const payload = `${teacherId}|${curriculum.gradeId}|${curriculum.subjectId}|${curriculum.lessonId}|${JSON.stringify(config)}`;
  // Simple hash for request ID
  let hash = 0;
  for (let i = 0; i < payload.length; i++) {
    hash = ((hash << 5) - hash) + payload.charCodeAt(i);
    hash |= 0;
  }
  return `gen_${Math.abs(hash).toString(36)}${Date.now().toString(36)}`;
}