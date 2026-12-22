/**
 * Activation Coverage Targets — defines the coverage targets for each
 * activation cohort across Grades 1–12.
 */
export const activationCoverageTargetsVersion = "activation-coverage-targets-v1" as const;

import type { ActivationCohortId } from "./activation-cohorts.ts";

export interface CoverageTarget {
  readonly cohortId: ActivationCohortId;
  readonly targetAssignments: number;
  readonly targetLessons: number;
  readonly minActivatedPercent: number;
  readonly targetDate: string;
}

export interface CoverageStatus {
  readonly cohortId: ActivationCohortId;
  readonly totalAssignments: number;
  readonly activatedAssignments: number;
  readonly totalLessons: number;
  readonly activatedLessons: number;
  readonly activatedPercent: number;
  readonly targetMet: boolean;
}

export const activationCoverageTargets: readonly CoverageTarget[] = [
  {
    cohortId: "grades-1-4",
    targetAssignments: 200,
    targetLessons: 2000,
    minActivatedPercent: 80,
    targetDate: "2027-06-30",
  },
  {
    cohortId: "grades-5-7",
    targetAssignments: 150,
    targetLessons: 1500,
    minActivatedPercent: 75,
    targetDate: "2027-09-30",
  },
  {
    cohortId: "grades-8-10",
    targetAssignments: 180,
    targetLessons: 1800,
    minActivatedPercent: 70,
    targetDate: "2027-12-31",
  },
  {
    cohortId: "grades-11-12-academic",
    targetAssignments: 100,
    targetLessons: 1000,
    minActivatedPercent: 60,
    targetDate: "2028-03-31",
  },
  {
    cohortId: "grades-11-12-vocational",
    targetAssignments: 80,
    targetLessons: 800,
    minActivatedPercent: 50,
    targetDate: "2028-06-30",
  },
];

/**
 * Gets the coverage target for a cohort.
 */
export function getCoverageTarget(cohortId: ActivationCohortId): CoverageTarget | undefined {
  return activationCoverageTargets.find(t => t.cohortId === cohortId);
}

/**
 * Computes coverage status for a cohort from actual data.
 */
export function computeCoverageStatus(
  cohortId: ActivationCohortId,
  totalAssignments: number,
  activatedAssignments: number,
  totalLessons: number,
  activatedLessons: number
): CoverageStatus {
  const target = getCoverageTarget(cohortId);
  const activatedPercent = totalAssignments > 0
    ? (activatedAssignments / totalAssignments) * 100
    : 0;

  return {
    cohortId,
    totalAssignments,
    activatedAssignments,
    totalLessons,
    activatedLessons,
    activatedPercent,
    targetMet: target
      ? activatedPercent >= target.minActivatedPercent
      : false,
  };
}
