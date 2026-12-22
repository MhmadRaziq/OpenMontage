/**
 * Lesson Structure Pipeline — builds lesson structure for Grades 1–12 archetypes.
 *
 * Distinguishes between reviewed (human-verified) and inferred (auto-extracted)
 * structure. Every lesson resolves through:
 *   book/edition → unit → lesson → source pages → review state
 *
 * Zero provider calls — read-only structural extraction.
 */
import type { ActivationStatus } from "./curriculum-activation.ts";

export const lessonStructurePipelineVersion = "lesson-structure-pipeline-v1" as const;

export type ExtractionProvenance = "extracted" | "auto_inferred" | "human_reviewed";
export type LessonReviewState = "EXTRACTED" | "AUTO_INFERRED" | "HUMAN_REVIEWED" | "REJECTED" | "NEEDS_REVIEW";

export interface LessonSourceSpan {
  readonly lessonId: string;
  readonly unitId: string;
  readonly bookEditionId: string;
  readonly startPage: number;
  readonly endPage: number;
  readonly pdfFingerprint: string;
  readonly sourceSnapshotVersion: string;
  readonly provenance: ExtractionProvenance;
  readonly reviewState: LessonReviewState;
  readonly lastReviewedAt?: string;
  readonly reviewedBy?: string;
}

export interface LessonStructureResult {
  readonly lessonId: string;
  readonly unitId: string;
  readonly bookEditionId: string;
  readonly sourceSpans: readonly LessonSourceSpan[];
  readonly completeSourceCoverage: boolean;
  readonly reviewedVsInferred: {
    readonly reviewedLessons: number;
    readonly inferredLessons: number;
    readonly unreviewedLessons: number;
  };
  readonly activationStatus: ActivationStatus;
  readonly blocker?: string;
}

/**
 * Builds lesson structure for a single lesson within a book edition.
 * Distinguishes reviewed from inferred structure.
 */
export function buildLessonStructure(
  lessonId: string,
  unitId: string,
  bookEditionId: string,
  spans: readonly {
    readonly startPage: number;
    readonly endPage: number;
    readonly pdfFingerprint: string;
    readonly sourceSnapshotVersion: string;
    readonly provenance?: ExtractionProvenance;
    readonly reviewState?: LessonReviewState;
    readonly lastReviewedAt?: string;
    readonly reviewedBy?: string;
  }[]
): LessonStructureResult {
  const sourceSpans: LessonSourceSpan[] = spans.map((s) => ({
    lessonId,
    unitId,
    bookEditionId,
    startPage: s.startPage,
    endPage: s.endPage,
    pdfFingerprint: s.pdfFingerprint,
    sourceSnapshotVersion: s.sourceSnapshotVersion,
    provenance: s.provenance ?? "auto_inferred",
    reviewState: s.reviewState ?? "NEEDS_REVIEW",
    lastReviewedAt: s.lastReviewedAt,
    reviewedBy: s.reviewedBy,
  }));

  const reviewedLessons = sourceSpans.filter(s => s.reviewState === "HUMAN_REVIEWED").length;
  const inferredLessons = sourceSpans.filter(s => s.reviewState === "AUTO_INFERRED" || s.reviewState === "EXTRACTED").length;
  const unreviewedLessons = sourceSpans.filter(s => s.reviewState === "NEEDS_REVIEW" || s.reviewState === "REJECTED").length;

  const completeSourceCoverage = sourceSpans.every(s => s.reviewState === "HUMAN_REVIEWED");

  let activationStatus: ActivationStatus;
  let blocker: string | undefined;

  if (unreviewedLessons > 0) {
    activationStatus = "REVIEW_REQUIRED";
    blocker = `${unreviewedLessons} lesson(s) require human review`;
  } else if (inferredLessons > 0 && reviewedLessons === 0) {
    activationStatus = "STRUCTURED";
    blocker = "Structure is auto-inferred, not human-reviewed";
  } else if (reviewedLessons > 0 && !completeSourceCoverage) {
    activationStatus = "PARTIALLY_REVIEWED";
  } else if (completeSourceCoverage) {
    activationStatus = "STRUCTURED";
  } else {
    activationStatus = "SOURCE_AVAILABLE";
  }

  return {
    lessonId,
    unitId,
    bookEditionId,
    sourceSpans,
    completeSourceCoverage,
    reviewedVsInferred: {
      reviewedLessons,
      inferredLessons,
      unreviewedLessons,
    },
    activationStatus,
    blocker,
  };
}

/**
 * Builds lesson structure for all lessons in a unit.
 */
export function buildUnitStructure(
  unitId: string,
  bookEditionId: string,
  lessons: readonly {
    readonly lessonId: string;
    readonly spans: readonly {
      readonly startPage: number;
      readonly endPage: number;
      readonly pdfFingerprint: string;
      readonly sourceSnapshotVersion: string;
      readonly provenance?: ExtractionProvenance;
      readonly reviewState?: LessonReviewState;
      readonly lastReviewedAt?: string;
      readonly reviewedBy?: string;
    }[];
  }[]
): LessonStructureResult[] {
  return lessons.map(l =>
    buildLessonStructure(l.lessonId, unitId, bookEditionId, l.spans)
  );
}

/**
 * Checks if a lesson structure is human-reviewed (distinguishable from inferred).
 */
export function isHumanReviewed(structure: LessonStructureResult): boolean {
  return structure.reviewedVsInferred.reviewedLessons > 0 &&
    structure.reviewedVsInferred.unreviewedLessons === 0;
}

/**
 * Checks if a lesson structure is fully auto-inferred (not reviewed).
 */
export function isAutoInferred(structure: LessonStructureResult): boolean {
  return structure.reviewedVsInferred.inferredLessons > 0 &&
    structure.reviewedVsInferred.reviewedLessons === 0;
}
