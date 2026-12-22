/**
 * Activation Cohorts — defines the Grade 1–12 activation cohorts used for
 * phased rollout and coverage measurement.
 *
 * Cohorts:
 *   - grades-1-4:   Primary cycle (Grades 1-4)
 *   - grades-5-7:   Lower secondary (Grades 5-7)
 *   - grades-8-10:  Upper secondary (Grades 8-10)
 *   - grades-11-12-academic: Academic track (Grades 11-12)
 *   - grades-11-12-vocational: Vocational track (Grades 11-12)
 */
export const activationCohortsVersion = "activation-cohorts-v1" as const;

export type ActivationCohortId =
  | "grades-1-4"
  | "grades-5-7"
  | "grades-8-10"
  | "grades-11-12-academic"
  | "grades-11-12-vocational";

export interface ActivationCohort {
  readonly id: ActivationCohortId;
  readonly label: string;
  readonly grades: readonly number[];
  readonly branches: readonly string[];
  readonly specializations: readonly string[];
  readonly description: string;
}

export const activationCohorts: readonly ActivationCohort[] = [
  {
    id: "grades-1-4",
    label: "Grades 1–4 (Primary)",
    grades: [1, 2, 3, 4],
    branches: ["general"],
    specializations: ["general"],
    description: "Primary education cycle — foundational subjects",
  },
  {
    id: "grades-5-7",
    label: "Grades 5–7 (Lower Secondary)",
    grades: [5, 6, 7],
    branches: ["general"],
    specializations: ["general"],
    description: "Lower secondary education — expanded subject range",
  },
  {
    id: "grades-8-10",
    label: "Grades 8–10 (Upper Secondary)",
    grades: [8, 9, 10],
    branches: ["general"],
    specializations: ["general"],
    description: "Upper secondary education — pre-university preparation",
  },
  {
    id: "grades-11-12-academic",
    label: "Grades 11–12 (Academic)",
    grades: [11, 12],
    branches: ["academic"],
    specializations: ["science", "humanities"],
    description: "Academic track for university-bound students",
  },
  {
    id: "grades-11-12-vocational",
    label: "Grades 11–12 (Vocational)",
    grades: [11, 12],
    branches: ["vocational"],
    specializations: ["industrial", "commercial", "agricultural", "home_economics"],
    description: "Vocational track for career and technical education",
  },
];

/**
 * Resolves a grade ID to its activation cohort.
 */
export function resolveCohortForGrade(gradeId: string): ActivationCohortId | null {
  const match = /^grade-0?(\d+)$/i.exec(gradeId);
  if (!match) return null;
  const gradeNum = Number(match[1]);

  for (const cohort of activationCohorts) {
    if (cohort.grades.includes(gradeNum)) {
      return cohort.id;
    }
  }
  return null;
}

/**
 * Gets the cohort definition for a cohort ID.
 */
export function getCohort(cohortId: ActivationCohortId): ActivationCohort | undefined {
  return activationCohorts.find(c => c.id === cohortId);
}

/**
 * Checks if a grade belongs to a specific cohort.
 */
export function gradeInCohort(gradeId: string, cohortId: ActivationCohortId): boolean {
  const cohort = getCohort(cohortId);
  if (!cohort) return false;
  const match = /^grade-0?(\d+)$/i.exec(gradeId);
  if (!match) return false;
  const gradeNum = Number(match[1]);
  return cohort.grades.includes(gradeNum);
}
