/**
 * Canonical Activation Contract — single source of truth for curriculum activation state.
 *
 * Defines the activation lifecycle for every teacher-selectable assignment/book in Grades 1–12.
 * Every assignment/book resolves through: catalog → book identity → lesson structure → source
 * readiness → GroundingPack readiness → activation state.
 *
 * Activation states:
 *   CATALOG_ONLY       — listed in catalog but no source/pages
 *   SOURCE_AVAILABLE   — PDF/source file exists
 *   STRUCTURED         — unit/lesson structure extracted
 *   REVIEW_REQUIRED    — source structure exists but needs human review
 *   PARTIALLY_REVIEWED — some lessons reviewed, some pending
 *   GROUNDING_READY    — all selected lessons have approved grounding
 *   PARTIALLY_ACTIVATED — at least one lesson activated but not all
 *   ACTIVATED          — all selected lessons have current valid GroundingPacks
 *   BLOCKED            — blocked by missing/ambiguous/unconfirmed source
 *   AMBIGUOUS_EDITION  — book/edition identity cannot be resolved uniquely
 */
export const activationPolicyVersion = "curriculum-activation-v1" as const;

export type ActivationStatus =
  | "CATALOG_ONLY"
  | "SOURCE_AVAILABLE"
  | "STRUCTURED"
  | "REVIEW_REQUIRED"
  | "PARTIALLY_REVIEWED"
  | "GROUNDING_READY"
  | "PARTIALLY_ACTIVATED"
  | "ACTIVATED"
  | "BLOCKED"
  | "AMBIGUOUS_EDITION";

import type { CanonicalDocumentType } from "./document-types.ts";

/** Canonical lesson source identity — one per lesson per edition. */
export interface LessonSourceIdentity {
  readonly bookEditionId: string;
  readonly unitId: string;
  readonly lessonId: string;
  readonly startPage: number;
  readonly endPage: number;
  readonly pdfFingerprint: string;
  readonly sourceSnapshotVersion: string;
  readonly extractionProvenance: "extracted" | "auto_inferred" | "human_reviewed";
  readonly reviewState: "EXTRACTED" | "AUTO_INFERRED" | "HUMAN_REVIEWED" | "REJECTED" | "NEEDS_REVIEW";
  readonly lastReviewedAt?: string;
}

/** Per-lesson grounding readiness summary. */
export interface LessonGroundingStatus {
  readonly lessonId: string;
  readonly packKey?: string;
  readonly status: "missing" | "stale" | "invalid" | "valid_current";
  readonly packIdentityHash?: string;
}

/** Per-assignment activation record — canonical per-teacher-selectable-assignment record. */
export interface AssignmentActivationRecord {
  readonly assignmentId: string;
  readonly gradeId: string;
  readonly branchId: string;
  readonly specializationId: string | undefined;
  readonly subjectId: string;
  readonly semester: number;
  readonly bookEditionId: string;
  readonly assignmentTitle?: string;
  readonly sourceIdentity?: {
    readonly bookEditionId: string;
    readonly assignmentId: string;
    readonly pdfHash?: string;
    readonly resolvedAt: string;
  };
  readonly subjectArchetypeId: string;
  readonly gradeBandId: string;
  readonly state: ActivationStatus;
  readonly stateReason?: string;
  readonly totalLessons: number;
  readonly activatedLessons: number;
  readonly readyLessons: number;
  readonly missingLessons: string[];
  readonly blockedLessons: string[];
  readonly lessons: Record<string, LessonActivationStatus>;
  readonly supportedDocumentTypes: readonly CanonicalDocumentType[];
  readonly supportedAssessmentTypes: readonly string[];
  readonly lastUpdated: string;
}

/** Per-lesson activation status within an assignment. */
export interface LessonActivationStatus {
  readonly lessonId: string;
  readonly status: ActivationStatus;
  readonly groundingStatus: LessonGroundingStatus;
  readonly reviewState: "EXTRACTED" | "AUTO_INFERRED" | "HUMAN_REVIEWED" | "REJECTED" | "NEEDS_REVIEW";
  readonly sourceIdentity?: LessonSourceIdentity;
  readonly sourceReviewed: boolean;
  readonly groundable: boolean;
  readonly blocker?: string;
}

/** Canonical activation record — full record returned by activation authority. */
export interface ActivationRecord extends AssignmentActivationRecord {
  readonly teacherId: string;
  readonly requestId: string;
  readonly curriculum: {
    readonly teacherId: string;
    readonly requestId: string;
    readonly gradeId: string;
    readonly subjectId: string;
    readonly semester: number;
    readonly branchId: string;
    readonly specializationId: string | undefined;
    readonly unitId?: string;
    readonly lessonId?: string;
    readonly lessonIds: readonly string[];
  };
  readonly documentType: CanonicalDocumentType;
  readonly assessmentType?: string;
  readonly config: {
    readonly rows: readonly any[];
    readonly target: number;
    readonly duration: number;
    readonly difficulty: string;
    readonly approach: string;
    readonly instructions: string;
    readonly lessonIds: readonly string[];
  };
  readonly mode: string;
  readonly sourceRequirements: {
    readonly requiredLessonIds: readonly string[];
    readonly requiredAssignmentIds: readonly string[];
    readonly requiredBookEditionIds: readonly string[];
    readonly mustHaveHumanReviewedSource: boolean;
    readonly allowVisualOnlyFallback: boolean;
  };
  readonly devOverride: boolean;
  readonly idempotencyKey: string;
  readonly sourceIdentity: {
    readonly bookEditionId: string;
    readonly assignmentId: string;
    readonly bookEdition: string;
    readonly resolvedAt: string;
  };
  readonly subjectProfile: string;
  readonly subjectProfileVersion: string;
  readonly subjectProfileCatalog: string;
  readonly subjectProfileSource: string;
  readonly subjectProfileRegion?: string;
  readonly subjectProfileScope?: string;
  readonly subjectArchetypeId: string;
  readonly subjectArchetypeDef: any;
  readonly gradeBandId: string;
  readonly gradeBandProfile: any;
  readonly assessmentProfile: string;
  readonly groundingMode: string;
  readonly readiness: {
    readonly ready: boolean;
    readonly status: ActivationStatus;
    readonly lessons: Record<string, LessonActivationStatus>;
  };
  readonly lastChecked: string;
  readonly activationState: ActivationStatus;
}

/** Canonical activation check result — canonical authority for activation state. */
export interface ActivationCheckResult {
  readonly assignmentId: string;
  readonly teacherId: string;
  readonly requestId: string;
  readonly status: ActivationStatus;
  readonly stateReason?: string;
  readonly canGenerate: boolean;
  readonly blockingReasons: string[];
  readonly record: ActivationRecord | null;
}

/** Evidence of activation coverage across a curriculum scope. */
export interface ActivationCoverage {
  readonly totalAssignments: number;
  readonly activatedAssignments: number;
  readonly partiallyActivatedAssignments: number;
  readonly blockedAssignments: number;
  readonly totalLessons: number;
  readonly activatedLessons: number;
  readonly readyLessons: number;
  readonly missingLessons: number;
  readonly groundedLessons: number;
  readonly coverageByGrade: Record<string, { total: number; activated: number; blocked: number }>;
  readonly coverageBySubject: Record<string, { total: number; activated: number; blocked: number }>;
  readonly coverageByBranch: Record<string, { total: number; activated: number; blocked: number }>;
  readonly blockersByReason: Record<string, number>;
}

/** Canonical activation contract — single source of truth for curriculum activation state. */
export interface ActivationContract {
  /**
   * Canonical activation check — resolves a single teacher-selectable assignment
   * to its canonical activation state.
   */
  checkActivation(request: {
    readonly teacherId: string;
    readonly requestId: string;
    readonly assignmentId: string;
  }): Promise<ActivationCheckResult>;

  /**
   * Activates a book for a teacher — validates full identity chain and prepares
   * all grounded lessons. Returns the activation record.
   */
  activateAssignment(request: {
    readonly teacherId: string;
    readonly requestId: string;
    readonly assignmentId: string;
    readonly forceRecheck?: boolean;
  }): Promise<ActivationRecord>;

  /**
   * Gets the activation record for an assignment.
   */
  getActivation(assignmentId: string): Promise<ActivationRecord | null>;

  /**
   * Catalog-wide activation inventory — production coverage across Grades 1–12.
   */
  getCatalogInventory(): Promise<ActivationCoverage>;

  /**
   * Lists all activatable assignments for a teacher scope.
   */
  listActivatableAssignments(request: {
    readonly teacherId: string;
    readonly gradeId?: string;
    readonly subjectId?: string;
    readonly branchId?: string;
    readonly specializationId?: string;
  }): Promise<ActivationRecord[]>;

  /**
   * Checks lesson-level grounding readiness for a specific lesson.
   */
  checkLessonReadiness(request: {
    readonly lessonId: string;
    readonly assignmentId: string;
  }): Promise<LessonActivationStatus>;
}

/** Builds the canonical activation contract. */
export function createActivationContract(): ActivationContract {
  throw new Error("ActivationAuthority requires catalogAuthority, groundingAuthority, and packLifecycle instances");
}

/** Canonical activation contract version. */
export const activationContractVersion = "curriculum-activation-v1" as const;
