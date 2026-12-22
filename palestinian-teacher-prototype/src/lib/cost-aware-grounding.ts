/**
 * Cost-Aware Grounding Strategy — on-demand GroundingPack preparation with
 * cost tracking and budget enforcement.
 *
 * Packs are prepared on first teacher request (on-demand), not pre-built for
 * all curriculum. Costs are tracked per-pack and per-assignment.
 *
 * Zero provider calls during strategy evaluation — costs are estimated only.
 */
import type { LessonGroundingStatus } from "./curriculum-activation.ts";

export const costAwareGroundingVersion = "cost-aware-grounding-v1" as const;

export interface GroundingCostEstimate {
  readonly lessonId: string;
  readonly packKey?: string;
  readonly estimatedCostUsd: number;
  readonly estimatedDurationMs: number;
  readonly requiresProviderCall: boolean;
  readonly cached: boolean;
}

export interface GroundingBudget {
  readonly maxCostUsd: number;
  readonly maxCostPerLessonUsd: number;
  readonly maxLessonsPerBatch: number;
}

export interface CostAwareGroundingResult {
  readonly lessonId: string;
  readonly packKey?: string;
  readonly status: LessonGroundingStatus["status"];
  readonly costEstimate: GroundingCostEstimate;
  readonly withinBudget: boolean;
  readonly shouldPrepare: boolean;
  readonly reason: string;
}

export const defaultGroundingBudget: GroundingBudget = {
  maxCostUsd: 10.00,
  maxCostPerLessonUsd: 0.50,
  maxLessonsPerBatch: 50,
};

/**
 * Evaluates whether a grounding pack should be prepared for a lesson,
 * based on cost-aware strategy.
 */
export function evaluateGroundingPreparation(
  lessonId: string,
  groundingStatus: LessonGroundingStatus,
  budget: GroundingBudget,
  estimatedCostUsd: number = 0.25,
  estimatedDurationMs: number = 5000
): CostAwareGroundingResult {
  const alreadyValid = groundingStatus.status === "valid_current";
  const cached = !!groundingStatus.packKey;
  const requiresProviderCall = !alreadyValid && !cached;

  let withinBudget = true;
  let shouldPrepare = false;
  let reason: string;

  if (alreadyValid) {
    shouldPrepare = false;
    reason = "Grounding pack already valid and current";
  } else if (cached) {
    shouldPrepare = false;
    reason = "Grounding pack cached but stale — refresh on next access";
  } else if (estimatedCostUsd > budget.maxCostPerLessonUsd) {
    withinBudget = false;
    shouldPrepare = false;
    reason = `Estimated cost $${estimatedCostUsd.toFixed(2)} exceeds per-lesson budget $${budget.maxCostPerLessonUsd.toFixed(2)}`;
  } else if (estimatedCostUsd > budget.maxCostUsd) {
    withinBudget = false;
    shouldPrepare = false;
    reason = `Estimated cost $${estimatedCostUsd.toFixed(2)} exceeds total budget $${budget.maxCostUsd.toFixed(2)}`;
  } else {
    shouldPrepare = requiresProviderCall;
    reason = requiresProviderCall
      ? "On-demand pack preparation required (first teacher request)"
      : "Pack can be prepared from cache";
  }

  return {
    lessonId,
    packKey: groundingStatus.packKey,
    status: groundingStatus.status,
    costEstimate: {
      lessonId,
      packKey: groundingStatus.packKey,
      estimatedCostUsd,
      estimatedDurationMs,
      requiresProviderCall,
      cached,
    },
    withinBudget,
    shouldPrepare,
    reason,
  };
}

/**
 * Evaluates a batch of lessons for grounding preparation, respecting batch limits.
 */
export function evaluateGroundingBatch(
  lessonIds: readonly string[],
  groundingStatuses: readonly LessonGroundingStatus[],
  budget: GroundingBudget
): {
  readonly results: readonly CostAwareGroundingResult[];
  readonly totalEstimatedCostUsd: number;
  readonly totalEstimatedDurationMs: number;
  readonly lessonsToPrepare: readonly string[];
  readonly withinBatchLimit: boolean;
} {
  const results: CostAwareGroundingResult[] = [];
  let totalCost = 0;
  let totalDuration = 0;
  const lessonsToPrepare: string[] = [];

  for (let i = 0; i < lessonIds.length; i++) {
    const result = evaluateGroundingPreparation(
      lessonIds[i],
      groundingStatuses[i],
      budget
    );
    results.push(result);
    totalCost += result.costEstimate.estimatedCostUsd;
    totalDuration += result.costEstimate.estimatedDurationMs;
    if (result.shouldPrepare) {
      lessonsToPrepare.push(lessonIds[i]);
    }
  }

  const withinBatchLimit = lessonsToPrepare.length <= budget.maxLessonsPerBatch;

  return {
    results,
    totalEstimatedCostUsd: totalCost,
    totalEstimatedDurationMs: totalDuration,
    lessonsToPrepare,
    withinBatchLimit,
  };
}
