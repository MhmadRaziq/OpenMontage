import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { CatalogAuthority } from "../server/curriculum/catalog-authority.ts";
import {
  resolveSubjectArchetype,
} from "../src/lib/subject-archetypes.ts";
import {
  resolveGradeBand,
} from "../src/lib/grade-band-profiles.ts";
import type {
  ActivationStatus,
} from "../src/lib/curriculum-activation.ts";
import { evaluateAssignmentReadiness } from "../src/lib/activation-readiness.ts";
import type { LessonActivationStatus } from "../src/lib/curriculum-activation.ts";
import type { LessonReadinessStatus } from "../src/data/generation-readiness.ts";

const TREE_PATH = "curriculum-final/TEACHER-LIBRARY-TREE.json";

interface AssignmentInventoryEntry {
  assignmentId: string;
  gradeId: string;
  subjectId: string;
  branchId: string;
  specializationId: string | undefined;
  semester: number;
  bookEditionId: string;
  bookTitle: string;
  editionLabel: string | undefined;
  currentStatus: string;
  fileVerified: boolean;
  subjectArchetypeId: string | null;
  subjectProfileResolved: boolean;
  gradeBandId: string | null;
  totalLessons: number;
  humanReviewedLessons: number;
  autoInferredLessons: number;
  unreviewedLessons: number;
  lessonReviewState: "HUMAN_REVIEWED" | "AUTO_INFERRED" | "MISSING";
  activationStatus: ActivationStatus;
  readiness: "READY" | "NOT_READY" | "BLOCKED" | "AMBIGUOUS";
  canGenerate: boolean;
  blockers: string[];
}

function readinessToActivation(
  readiness: LessonReadinessStatus
): ActivationStatus {
  switch (readiness) {
    case "READY":
      return "ACTIVATED";
    case "SOURCE_UNREVIEWED":
      return "REVIEW_REQUIRED";
    case "BOOK_UNCONFIRMED":
      return "BLOCKED";
    case "MISSING_GROUNDING_PACK":
      return "BLOCKED";
    case "INVALID_PACK":
      return "BLOCKED";
    default:
      return "BLOCKED";
  }
}

function main() {
  const treeContent = readFileSync(TREE_PATH, "utf-8");
  const tree = JSON.parse(treeContent);

  console.error("DEBUG: tree loaded, grades:", tree.grades?.length, "books:", Object.keys(tree.books || {}).length);

  const catalogAuthority = new CatalogAuthority(tree);

  const entries: AssignmentInventoryEntry[] = [];
  const errors: string[] = [];

  let totalIterated = 0;
  let gradeCount = 0;

  for (const grade of tree.grades) {
    gradeCount++;
    console.error(`DEBUG: processing grade ${grade.id}`);
    for (const branch of grade.branches) {
      for (const spec of branch.specializations) {
        for (const semester of spec.semesters) {
          for (const subject of semester.subjects) {
            for (const assignmentId of subject.assignmentIds) {
              totalIterated++;
              const catalogEntry = catalogAuthority.getAssignment(assignmentId);
              if (!catalogEntry) {
                errors.push(`Assignment ${assignmentId} not found in catalog tree`);
                continue;
              }

              const {
                assignment,
                bookEditionId,
                subjectId,
                gradeId,
                branchId,
                specializationId,
                semester: semNum,
              } = catalogEntry;

              const book = tree.books[bookEditionId];
              if (!book) {
                errors.push(`Assignment ${assignmentId}: book ${bookEditionId} not found`);
                continue;
              }

              // Subject archetype resolution
              let subjectArchetypeId: string | null = null;
              let subjectProfileResolved = false;
              try {
                subjectArchetypeId = resolveSubjectArchetype(
                  subjectId as import("../src/assessment-style/types").SubjectId
                );
                subjectProfileResolved = true;
              } catch {
                subjectArchetypeId = null;
                subjectProfileResolved = false;
              }

              // Grade band resolution
              let gradeBandId: string | null = null;
              try {
                gradeBandId = resolveGradeBand(gradeId);
              } catch {
                gradeBandId = null;
              }

              // Lesson structure from book units
              const units = book.units || [];
              let totalLessons = 0;
              let humanReviewedLessons = 0;
              let autoInferredLessons = 0;
              let unreviewedLessons = 0;
              let lessonReviewState: "HUMAN_REVIEWED" | "AUTO_INFERRED" | "MISSING" = "MISSING";

              if (units.length > 0) {
                for (const unit of units) {
                  const lessons = unit.lessons || [];
                  for (const lesson of lessons) {
                    totalLessons++;
                    if (lesson.review === "HUMAN_REVIEWED") humanReviewedLessons++;
                    else if (lesson.review === "AUTO_EXTRACTED") autoInferredLessons++;
                    else unreviewedLessons++;
                  }
                }
                if (humanReviewedLessons > 0 && unreviewedLessons === 0) {
                  lessonReviewState = "HUMAN_REVIEWED";
                } else if (autoInferredLessons > 0 && humanReviewedLessons === 0) {
                  lessonReviewState = "AUTO_INFERRED";
                } else {
                  lessonReviewState = "MISSING";
                }
              }

              // Grounding readiness (book-level, no provider calls)
              const isGrounded = catalogAuthority.isBookGrounded(bookEditionId);
              const readinessInfo = catalogAuthority.getBookReadiness(bookEditionId);

              let groundingStatus: LessonReadinessStatus;
              if (!readinessInfo.grounded) {
                groundingStatus = "SOURCE_UNREVIEWED";
              } else {
                groundingStatus = "READY";
              }

              // Determine activation status
              let activationStatus: ActivationStatus;
              let readiness: "READY" | "NOT_READY" | "BLOCKED" | "AMBIGUOUS";
              let canGenerate = false;
              const blockers: string[] = [];

              if (!subjectArchetypeId || !gradeBandId) {
                activationStatus = "AMBIGUOUS_EDITION";
                readiness = "AMBIGUOUS";
                if (!subjectArchetypeId) blockers.push(`No subject archetype mapping for ${subjectId}`);
                if (!gradeBandId) blockers.push(`No grade band mapping for ${gradeId}`);
              } else if (book.current_status !== "CURRENT_CONFIRMED") {
                activationStatus = "BLOCKED";
                readiness = "BLOCKED";
                blockers.push(`Book status: ${book.current_status}`);
              } else if (!book.file_verified) {
                activationStatus = "BLOCKED";
                readiness = "BLOCKED";
                blockers.push("Book file not verified");
              } else if (units.length === 0 || totalLessons === 0) {
                activationStatus = "CATALOG_ONLY";
                readiness = "NOT_READY";
                blockers.push("No lesson structure available");
              } else {
                const lessonReadinesses: LessonActivationStatus[] = [{
                  lessonId: "aggregate",
                  status: readinessToActivation(groundingStatus),
                  groundingStatus: {
                    lessonId: "aggregate",
                    packKey: undefined,
                    status: groundingStatus === "READY" ? "valid_current" : "missing",
                  },
                  reviewState: lessonReviewState,
                  sourceReviewed: groundingStatus === "READY",
                  groundable: groundingStatus === "READY",
                  blocker: groundingStatus !== "READY" ? "No valid grounding pack" : undefined,
                }];

                const readinessResult = evaluateAssignmentReadiness(
                  readinessToActivation(groundingStatus),
                  lessonReadinesses
                );
                activationStatus = readinessToActivation(groundingStatus);
                readiness = readinessResult.readiness as any;
                canGenerate = readinessResult.canGenerate;
                blockers.push(...readinessResult.blockingReasons);
              }

              entries.push({
                assignmentId,
                gradeId,
                subjectId,
                branchId,
                specializationId,
                semester: semNum,
                bookEditionId,
                bookTitle: book.title,
                editionLabel: book.editionLabel,
                currentStatus: book.current_status,
                fileVerified: book.file_verified,
                subjectArchetypeId,
                subjectProfileResolved,
                gradeBandId,
                totalLessons,
                humanReviewedLessons,
                autoInferredLessons,
                unreviewedLessons,
                lessonReviewState,
                activationStatus,
                readiness,
                canGenerate,
                blockers,
              });
            }
          }
        }
      }
    }
  }

  // Summary counts
  const statusCounts: Record<ActivationStatus, number> = {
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
  const byArchetype: Record<string, { total: number; activated: number; blocked: number }> = {};
  const blockedByReason: Record<string, number> = {};

  let totalAssignments = entries.length;
  let totalBooks = new Set(entries.map((e) => e.bookEditionId)).size;
  let totalLessons = entries.reduce((sum, e) => sum + e.totalLessons, 0);
  let totalHumanReviewed = entries.reduce((sum, e) => sum + e.humanReviewedLessons, 0);
  let totalAutoInferred = entries.reduce((sum, e) => sum + e.autoInferredLessons, 0);
  let totalUnreviewed = entries.reduce((sum, e) => sum + e.unreviewedLessons, 0);
  let activatedCount = 0;
  let blockedCount = 0;
  let canGenerateCount = 0;

  for (const e of entries) {
    statusCounts[e.activationStatus] = (statusCounts[e.activationStatus] || 0) + 1;
    if (e.activationStatus === "ACTIVATED") activatedCount++;
    if (e.activationStatus === "BLOCKED") blockedCount++;
    if (e.canGenerate) canGenerateCount++;

    if (!byGrade[e.gradeId]) byGrade[e.gradeId] = { total: 0, activated: 0, blocked: 0 };
    byGrade[e.gradeId].total++;
    if (e.activationStatus === "ACTIVATED") byGrade[e.gradeId].activated++;
    if (e.activationStatus === "BLOCKED") byGrade[e.gradeId].blocked++;

    if (!bySubject[e.subjectId]) bySubject[e.subjectId] = { total: 0, activated: 0, blocked: 0 };
    bySubject[e.subjectId].total++;
    if (e.activationStatus === "ACTIVATED") bySubject[e.subjectId].activated++;
    if (e.activationStatus === "BLOCKED") bySubject[e.subjectId].blocked++;

    if (!byBranch[e.branchId]) byBranch[e.branchId] = { total: 0, activated: 0, blocked: 0 };
    byBranch[e.branchId].total++;
    if (e.activationStatus === "ACTIVATED") byBranch[e.branchId].activated++;
    if (e.activationStatus === "BLOCKED") byBranch[e.branchId].blocked++;

    const archKey = e.subjectArchetypeId || "UNMAPPED";
    if (!byArchetype[archKey]) byArchetype[archKey] = { total: 0, activated: 0, blocked: 0 };
    byArchetype[archKey].total++;
    if (e.activationStatus === "ACTIVATED") byArchetype[archKey].activated++;
    if (e.activationStatus === "BLOCKED") byArchetype[archKey].blocked++;

    for (const b of e.blockers) {
      blockedByReason[b] = (blockedByReason[b] || 0) + 1;
    }
  }

  const output = {
    generatedAt: new Date().toISOString(),
    sourceTree: TREE_PATH,
    totals: {
      assignmentsIterated: totalIterated,
      assignmentsResolved: totalAssignments,
      uniqueBooks: totalBooks,
      totalLessons,
      humanReviewedLessons: totalHumanReviewed,
      autoInferredLessons: totalAutoInferred,
      unreviewedLessons: totalUnreviewed,
    },
    activationStateDistribution: statusCounts,
    activationPercentages: Object.fromEntries(
      Object.entries(statusCounts).map(([k, v]) => [k, totalAssignments > 0 ? ((v / totalAssignments) * 100).toFixed(2) + "%" : "0%"])
    ),
    canGenerateCount,
    activatedCount,
    blockedCount,
    byGrade,
    bySubject,
    byBranch,
    byArchetype,
    blockedByReason,
    errors: errors.slice(0, 50),
    errorCount: errors.length,
  };

  console.log(JSON.stringify(output, null, 2));

  const outDir = "reference/production/curriculum-activation";
  mkdirSync(outDir, { recursive: true });
  writeFileSync(
    `${outDir}/NATIONAL_ACTIVATION_SUMMARY.json`,
    JSON.stringify(output, null, 2)
  );
  console.log(`\nWritten to ${outDir}/NATIONAL_ACTIVATION_SUMMARY.json`);
}

main();
