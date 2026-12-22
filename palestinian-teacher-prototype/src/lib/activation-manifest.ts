/**
 * Activation Manifests — generates machine-readable activation manifests for
 * production deployment and audit.
 *
 * Manifests capture the complete activation state for a cohort, grade, or
 * the entire Grades 1–12 curriculum.
 */
import type { ActivationStatus } from "./curriculum-activation.ts";

export const activationManifestVersion = "activation-manifest-v1" as const;

export interface ActivationManifestEntry {
  readonly assignmentId: string;
  readonly gradeId: string;
  readonly subjectId: string;
  readonly branchId: string;
  readonly specializationId: string | undefined;
  readonly semester: number;
  readonly bookEditionId: string;
  readonly activationStatus: ActivationStatus;
  readonly blockedReason?: string;
  readonly lastUpdated: string;
}

export interface ActivationManifest {
  readonly manifestVersion: string;
  readonly generatedAt: string;
  readonly scope: "cohort" | "grade" | "subject" | "branch" | "full";
  readonly scopeId: string;
  readonly totalAssignments: number;
  readonly activatedAssignments: number;
  readonly blockedAssignments: number;
  readonly entries: readonly ActivationManifestEntry[];
  readonly blockersByReason: Record<string, number>;
  readonly checksum: string;
}

/**
 * Generates an activation manifest for a given scope.
 */
export function generateActivationManifest(
  scope: "cohort" | "grade" | "subject" | "branch" | "full",
  scopeId: string,
  entries: readonly ActivationManifestEntry[],
  blockersByReason: Record<string, number>
): ActivationManifest {
  const totalAssignments = entries.length;
  const activatedAssignments = entries.filter(e => e.activationStatus === "ACTIVATED").length;
  const blockedAssignments = entries.filter(e => e.activationStatus === "BLOCKED").length;

  // Compute checksum for audit integrity
  const checksumPayload = JSON.stringify({
    scope,
    scopeId,
    totalAssignments,
    activatedAssignments,
    blockedAssignments,
    entries: entries.map(e => e.assignmentId + ":" + e.activationStatus).sort(),
  });

  let checksum = 0;
  for (let i = 0; i < checksumPayload.length; i++) {
    const char = checksumPayload.charCodeAt(i);
    checksum = ((checksum << 5) - checksum) + char;
    checksum = checksum & checksum; // Convert to 32-bit integer
  }

  return {
    manifestVersion: activationManifestVersion,
    generatedAt: new Date().toISOString(),
    scope,
    scopeId,
    totalAssignments,
    activatedAssignments,
    blockedAssignments,
    entries,
    blockersByReason,
    checksum: Math.abs(checksum).toString(16).padStart(8, "0"),
  };
}

/**
 * Filters manifest entries by activation status.
 */
export function filterEntriesByStatus(
  entries: readonly ActivationManifestEntry[],
  status: ActivationStatus
): readonly ActivationManifestEntry[] {
  return entries.filter(e => e.activationStatus === status);
}

/**
 * Gets all blocked entries with their reasons.
 */
export function getBlockedEntries(
  entries: readonly ActivationManifestEntry[]
): readonly ActivationManifestEntry[] {
  return entries.filter(e => e.activationStatus === "BLOCKED" || e.activationStatus === "AMBIGUOUS_EDITION");
}
