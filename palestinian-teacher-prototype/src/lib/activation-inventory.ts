/**
 * National Activation Inventory — scans the Grades 1–12 catalog and builds
 * a complete activation inventory for every teacher-selectable assignment.
 *
 * Uses only read-only catalog/grounding queries — zero provider calls.
 */
import { CatalogAuthority } from "../../server/curriculum/catalog-authority.ts";
import type { ActivationStatus } from "./curriculum-activation.ts";

export const activationInventoryVersion = "activation-inventory-v1" as const;

export interface AssignmentInventoryEntry {
  readonly assignmentId: string;
  readonly gradeId: string;
  readonly subjectId: string;
  readonly branchId: string;
  readonly specializationId: string | undefined;
  readonly semester: number;
  readonly bookEditionId: string;
  readonly bookTitle: string;
  readonly editionLabel?: string;
  readonly currentStatus: string;
  readonly fileVerified: boolean;
  readonly totalLessons: number;
  readonly activationStatus: ActivationStatus;
  readonly blockedReason?: string;
}

export interface ActivationInventory {
  readonly academicYear: string;
  readonly totalAssignments: number;
  readonly entries: readonly AssignmentInventoryEntry[];
  readonly summary: {
    readonly byStatus: Record<ActivationStatus, number>;
    readonly byGrade: Record<string, { total: number; activated: number; blocked: number }>;
    readonly bySubject: Record<string, { total: number; activated: number; blocked: number }>;
    readonly byBranch: Record<string, { total: number; activated: number; blocked: number }>;
    readonly blockedByReason: Record<string, number>;
  };
}

type StatusGetter = (assignmentId: string) => Promise<{ status: ActivationStatus; blocker?: string }>;

/**
 * Builds the national activation inventory by scanning the catalog tree.
 * Zero provider calls — read-only inspection.
 */
export async function buildActivationInventory(
  catalogAuthority: CatalogAuthority,
  getAssignmentStatus: StatusGetter
): Promise<ActivationInventory> {
  const tree = catalogAuthority.getTree();
  const entries: AssignmentInventoryEntry[] = [];

  for (const grade of tree.grades) {
    for (const branch of grade.branches) {
      for (const spec of branch.specializations) {
        for (const semester of spec.semesters) {
          for (const subject of semester.subjects) {
            for (const assignmentId of subject.assignmentIds) {
              const catalogEntry = catalogAuthority.getAssignment(assignmentId);
              if (!catalogEntry) continue;

              const book = tree.books[catalogEntry.bookEditionId];
              const { status, blocker } = await getAssignmentStatus(assignmentId);

              entries.push({
                assignmentId,
                gradeId: catalogEntry.gradeId,
                subjectId: catalogEntry.subjectId,
                branchId: catalogEntry.branchId,
                specializationId: catalogEntry.specializationId,
                semester: catalogEntry.semester,
                bookEditionId: catalogEntry.bookEditionId,
                bookTitle: book?.title ?? "Unknown",
                editionLabel: book?.editionLabel,
                currentStatus: book?.current_status ?? "unknown",
                fileVerified: book?.file_verified ?? false,
                totalLessons: 0,
                activationStatus: status,
                blockedReason: blocker,
              });
            }
          }
        }
      }
    }
  }

  // Build summary
  const byStatus: Record<ActivationStatus, number> = {
    CATALOG_ONLY: 0,
    SOURCE_AVAILABLE: 0,
    STRUCTURED: 0,
    REVIEW_REQUIRED: 0,
    PARTIALLY_REVIEWED: 0,
    GROUNDING_READY: 0,
    PARTIALLY_ACTIVATED: 0,
    ACTIVATED: 0,
    BLOCKED: 0,
    AMBIGUOUS_EDITION: 0,
  };

  const byGrade: Record<string, { total: number; activated: number; blocked: number }> = {};
  const bySubject: Record<string, { total: number; activated: number; blocked: number }> = {};
  const byBranch: Record<string, { total: number; activated: number; blocked: number }> = {};
  const blockedByReason: Record<string, number> = {};

  for (const entry of entries) {
    byStatus[entry.activationStatus] = (byStatus[entry.activationStatus] ?? 0) + 1;

    const gKey = entry.gradeId;
    if (!byGrade[gKey]) byGrade[gKey] = { total: 0, activated: 0, blocked: 0 };
    byGrade[gKey].total++;
    if (entry.activationStatus === "ACTIVATED") byGrade[gKey].activated++;
    if (entry.activationStatus === "BLOCKED") byGrade[gKey].blocked++;

    const sKey = entry.subjectId;
    if (!bySubject[sKey]) bySubject[sKey] = { total: 0, activated: 0, blocked: 0 };
    bySubject[sKey].total++;
    if (entry.activationStatus === "ACTIVATED") bySubject[sKey].activated++;
    if (entry.activationStatus === "BLOCKED") bySubject[sKey].blocked++;

    const bKey = entry.branchId;
    if (!byBranch[bKey]) byBranch[bKey] = { total: 0, activated: 0, blocked: 0 };
    byBranch[bKey].total++;
    if (entry.activationStatus === "ACTIVATED") byBranch[bKey].activated++;
    if (entry.activationStatus === "BLOCKED") byBranch[bKey].blocked++;

    if (entry.blockedReason) {
      blockedByReason[entry.blockedReason] = (blockedByReason[entry.blockedReason] ?? 0) + 1;
    }
  }

  return {
    academicYear: tree.academicYear,
    totalAssignments: entries.length,
    entries,
    summary: {
      byStatus,
      byGrade,
      bySubject,
      byBranch,
      blockedByReason,
    },
  };
}
