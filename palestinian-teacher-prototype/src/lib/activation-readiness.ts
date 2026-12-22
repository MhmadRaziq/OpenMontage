/**
 * Activation Readiness Rules — determines whether an assignment/lesson is ready
 * for generation based on activation state and grounding readiness.
 *
 * Rules are deterministic and machine-readable. Zero provider calls.
 */
import type { ActivationStatus, LessonActivationStatus } from "./curriculum-activation.ts";

export const activationReadinessVersion = "activation-readiness-v1" as const;

export type ActivationReadiness = "READY" | "NOT_READY" | "BLOCKED" | "AMBIGUOUS";

export interface ActivationReadinessResult {
  readonly readiness: ActivationReadiness;
  readonly reasons: readonly string[];
  readonly canGenerate: boolean;
  readonly blockingReasons: readonly string[];
  readonly requiredActions: readonly string[];
}

/**
 * Evaluates activation readiness for a single assignment.
 */
export function evaluateAssignmentReadiness(
  status: ActivationStatus,
  lessonReadinesses: readonly LessonActivationStatus[]
): ActivationReadinessResult {
  const reasons: string[] = [];
  const blockingReasons: string[] = [];
  const requiredActions: string[] = [];

  switch (status) {
    case "ACTIVATED":
      reasons.push("All lessons have valid grounding packs");
      return {
        readiness: "READY",
        reasons,
        canGenerate: true,
        blockingReasons: [],
        requiredActions: [],
      };

    case "GROUNDING_READY":
      reasons.push("Some lessons have valid grounding packs");
      const missingGrounding = lessonReadinesses.filter(l =>
        l.groundingStatus.status !== "valid_current"
      );
      if (missingGrounding.length > 0) {
        blockingReasons.push(`${missingGrounding.length} lesson(s) missing valid grounding pack`);
        requiredActions.push("Prepare grounding packs for missing lessons");
      }
      return {
        readiness: missingGrounding.length > 0 ? "NOT_READY" : "READY",
        reasons,
        canGenerate: missingGrounding.length === 0,
        blockingReasons,
        requiredActions,
      };

    case "PARTIALLY_ACTIVATED":
      reasons.push("Some lessons activated, others pending");
      const notActivated = lessonReadinesses.filter(l => l.status !== "ACTIVATED");
      blockingReasons.push(`${notActivated.length} lesson(s) not yet activated`);
      requiredActions.push("Complete activation for remaining lessons");
      return {
        readiness: "NOT_READY",
        reasons,
        canGenerate: false,
        blockingReasons,
        requiredActions,
      };

    case "SOURCE_AVAILABLE":
      reasons.push("Source file available but no structure extracted");
      blockingReasons.push("Lesson structure not yet extracted");
      requiredActions.push("Extract lesson structure from source");
      return {
        readiness: "NOT_READY",
        reasons,
        canGenerate: false,
        blockingReasons,
        requiredActions,
      };

    case "STRUCTURED":
      reasons.push("Lesson structure extracted");
      blockingReasons.push("Source not yet human-reviewed");
      requiredActions.push("Complete human review of source structure");
      return {
        readiness: "NOT_READY",
        reasons,
        canGenerate: false,
        blockingReasons,
        requiredActions,
      };

    case "REVIEW_REQUIRED":
      reasons.push("Source structure exists but needs human review");
      blockingReasons.push("Human review required before generation");
      requiredActions.push("Complete human review of source structure");
      return {
        readiness: "NOT_READY",
        reasons,
        canGenerate: false,
        blockingReasons,
        requiredActions,
      };

    case "PARTIALLY_REVIEWED":
      reasons.push("Some lessons reviewed, others pending");
      const unreviewed = lessonReadinesses.filter(l =>
        l.reviewState !== "HUMAN_REVIEWED"
      );
      blockingReasons.push(`${unreviewed.length} lesson(s) pending human review`);
      requiredActions.push("Complete human review for remaining lessons");
      return {
        readiness: "NOT_READY",
        reasons,
        canGenerate: false,
        blockingReasons,
        requiredActions,
      };

    case "BLOCKED":
      const blockedLessons = lessonReadinesses.filter(l =>
        (l.status as unknown as string) === "SOURCE_UNREVIEWED" || (l.status as unknown as string) === "BOOK_UNCONFIRMED"
      );
      if (blockedLessons.length > 0) {
        blockingReasons.push(`${blockedLessons.length} lesson(s) blocked by source issues`);
        requiredActions.push("Resolve source blockers before generation");
      }
      return {
        readiness: "BLOCKED",
        reasons: ["Assignment is blocked"],
        canGenerate: false,
        blockingReasons,
        requiredActions,
      };

    case "AMBIGUOUS_EDITION":
      blockingReasons.push("Book/edition identity cannot be resolved uniquely");
      requiredActions.push("Resolve ambiguous book edition");
      return {
        readiness: "AMBIGUOUS",
        reasons: ["Ambiguous edition identity"],
        canGenerate: false,
        blockingReasons,
        requiredActions,
      };

    case "CATALOG_ONLY":
      blockingReasons.push("Assignment listed in catalog but no source available");
      requiredActions.push("Add source file for assignment");
      return {
        readiness: "NOT_READY",
        reasons: ["Catalog-only entry, no source"],
        canGenerate: false,
        blockingReasons,
        requiredActions,
      };

    default:
      return {
        readiness: "NOT_READY",
        reasons: [`Unknown activation status: ${status}`],
        canGenerate: false,
        blockingReasons: [`Unknown activation status: ${status}`],
        requiredActions: ["Contact system administrator"],
      };
  }
}

/**
 * Evaluates lesson-level grounding readiness.
 */
export function evaluateLessonReadiness(
  lessonStatus: LessonActivationStatus
): ActivationReadinessResult {
  const reasons: string[] = [];
  const blockingReasons: string[] = [];
  const requiredActions: string[] = [];

  if (lessonStatus.groundingStatus.status === "valid_current") {
    reasons.push("Grounding pack is valid and current");
    return {
      readiness: "READY",
      reasons,
      canGenerate: true,
      blockingReasons: [],
      requiredActions: [],
    };
  }

  if (lessonStatus.blocker) {
    blockingReasons.push(lessonStatus.blocker);
  }

  if (!lessonStatus.sourceReviewed) {
    blockingReasons.push("Source not yet reviewed");
    requiredActions.push("Complete source review");
  }

  if (!lessonStatus.groundable) {
    blockingReasons.push("Lesson is not groundable");
    requiredActions.push("Resolve grounding blocker");
  }

  return {
    readiness: blockingReasons.length > 0 ? "BLOCKED" : "NOT_READY",
    reasons,
    canGenerate: false,
    blockingReasons,
    requiredActions,
  };
}

/**
 * Combines multiple lesson readiness results into an overall assignment readiness.
 */
export function combineLessonReadiness(
  results: readonly ActivationReadinessResult[]
): ActivationReadinessResult {
  if (results.length === 0) {
    return {
      readiness: "NOT_READY",
      reasons: ["No lessons found"],
      canGenerate: false,
      blockingReasons: ["No lessons found"],
      requiredActions: ["Add lessons to assignment"],
    };
  }

  const allReady = results.every(r => r.readiness === "READY");
  const anyBlocked = results.some(r => r.readiness === "BLOCKED");
  const anyAmbiguous = results.some(r => r.readiness === "AMBIGUOUS");

  const reasons = results.flatMap(r => r.reasons);
  const blockingReasons = results.flatMap(r => r.blockingReasons);
  const requiredActions = results.flatMap(r => r.requiredActions);

  let readiness: ActivationReadiness;
  if (anyBlocked) readiness = "BLOCKED";
  else if (anyAmbiguous) readiness = "AMBIGUOUS";
  else if (allReady) readiness = "READY";
  else readiness = "NOT_READY";

  return {
    readiness,
    reasons,
    canGenerate: readiness === "READY",
    blockingReasons: [...new Set(blockingReasons)],
    requiredActions: [...new Set(requiredActions)],
  };
}
