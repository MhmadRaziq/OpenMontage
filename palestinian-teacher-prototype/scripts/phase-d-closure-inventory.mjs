#!/usr/bin/env node
/**
 * Phase D Closure Step 1: Recompute national inventory with CORRECT activation semantics.
 *
 * Activation state rules (truthful):
 *   CATALOG_ONLY      — listed in catalog but no source/pages
 *   SOURCE_AVAILABLE  — PDF/source file exists but no lesson structure extracted
 *   STRUCTURED        — unit/lesson structure extracted (auto-inferred, no human review)
 *   REVIEW_REQUIRED   — structure exists but explicitly needs human review before use
 *   PARTIALLY_REVIEWED — some lessons human-reviewed, others pending
 *   GROUNDING_READY   — all lessons human-reviewed, grounding packs approved
 *   PARTIALLY_ACTIVATED — at least one lesson activated but not all
 *   ACTIVATED         — all lessons have current valid GroundingPacks AND are human-reviewed
 *   BLOCKED           — blocked by missing/ambiguous/unconfirmed source
 *   AMBIGUOUS_EDITION — book/edition identity cannot be resolved uniquely
 *
 * ACTIVATED MUST mean a teacher can actually use at least one canonical production
 * capability through the normal route. It requires HUMAN_REVIEWED lessons + valid grounding.
 *
 * Zero provider calls — read-only inspection only.
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const TREE_PATH = "curriculum-final/TEACHER-LIBRARY-TREE.json";
const OUT_DIR = "reference/production/curriculum-activation";

const SUBJECT_TO_ARCHETYPE = new Map([
  ["science", "SCIENCE"],
  ["mathematics", "MATHEMATICS"],
  ["arabic", "LANGUAGE_ARABIC"],
  ["english", "LANGUAGE_ENGLISH"],
  ["islamic", "ISLAMIC_STUDIES"],
  ["social_studies", "HUMANITIES_SOCIAL"],
  ["technology", "COMPUTER_TECHNOLOGY"],
  ["vocational", "VOCATIONAL_THEORY"],
  ["practical_training", "VOCATIONAL_PRACTICAL"],
  ["biology", "SCIENCE"],
  ["physics", "SCIENCE"],
  ["chemistry", "SCIENCE"],
  ["general_science", "SCIENCE"],
  ["subject-ac224dd8b71338b33ddb", "VOCATIONAL_THEORY"],
  ["subject-d3230df5f7c49acbd323", "VOCATIONAL_THEORY"],
  ["subject-5a205e6d436becd462c8", "VOCATIONAL_THEORY"],
  ["subject-8622120952c7ab73e370", "VOCATIONAL_THEORY"],
  ["subject-715534be58a273da4492", "VOCATIONAL_THEORY"],
  ["subject-116f8b608fefaa19e65b", "ISLAMIC_STUDIES"],
  ["subject-2a06f2b4bbadd97ab915", "ISLAMIC_STUDIES"],
  ["subject-89e9bbdb02451753e9f4", "ISLAMIC_STUDIES"],
  ["subject-e47d1ee7e1a08300ce63", "ISLAMIC_STUDIES"],
  ["subject-6bf5da66b8ac5e54ac17", "ISLAMIC_STUDIES"],
  ["subject-f0634f190bb7bd1850f3", "HUMANITIES_SOCIAL"],
  ["subject-1b1f75b72d02779f4f9c", "HUMANITIES_SOCIAL"],
  ["subject-5dd5f9e3508fafea6dfc", "HUMANITIES_SOCIAL"],
  ["subject-d36fb72ce916b7ab6b27", "LANGUAGE_ARABIC"],
  ["subject-c1d3278f4d1df2ee8165", "LANGUAGE_ARABIC"],
  ["subject-aad37fef17ca931970cd", "EARLY_PRIMARY"],
  ["subject-d6da6ead696903188955", "EARLY_PRIMARY"],
  ["subject-2210aff562127cf1143b", "COMPUTER_TECHNOLOGY"],
  ["subject-2eef2203b6eac974f526", "ISLAMIC_STUDIES"],
  ["subject-768378d07994a863f544", "SCIENCE"],
  ["subject-specialization-mobile-applications", "PROGRAMMING_PRACTICAL"],
  ["subject-practical-training", "VOCATIONAL_PRACTICAL"],
  ["christian", "HUMANITIES_SOCIAL"],
]);

function resolveGradeBand(gradeId) {
  const m = /^grade-0?(\d+)$/i.exec(gradeId);
  if (!m) return null;
  const n = Number(m[1]);
  if (n >= 1 && n <= 4) return "grades-1-4";
  if (n >= 5 && n <= 7) return "grades-5-7";
  if (n >= 8 && n <= 10) return "grades-8-10";
  if (n >= 11 && n <= 12) return "grades-11-12";
  return null;
}

// ── Load review overlay (lessons marked HUMAN_REVIEWED by Phase D review) ──
function loadReviewOverlay() {
  try {
    const content = readFileSync(`${OUT_DIR}/LESSON_REVIEW_OVERLAY.json`, "utf-8");
    const overlay = JSON.parse(content);
    // Build a set of lesson IDs that are human-reviewed
    const reviewedLessonIds = new Set();
    for (const entry of overlay.reviewedLessons || []) {
      if (entry.reviewState === "HUMAN_REVIEWED") {
        reviewedLessonIds.add(entry.lessonId);
      }
    }
    return reviewedLessonIds;
  } catch {
    return new Set();
  }
}

// ── Determine lesson review state from book data + overlay ──
function getLessonReviewState(lesson, reviewedLessonIds) {
  if (reviewedLessonIds.has(lesson.id)) return "HUMAN_REVIEWED";
  if (lesson.review === "HUMAN_REVIEWED") return "HUMAN_REVIEWED";
  if (lesson.review === "AUTO_EXTRACTED") return "AUTO_INFERRED";
  return "NEEDS_REVIEW";
}

// ── Determine book-level activation status ──
function determineActivationStatus(book, reviewedLessonIds) {
  const units = book.units || [];
  let totalLessons = 0;
  let humanReviewedLessons = 0;
  let autoInferredLessons = 0;
  let needsReviewLessons = 0;

  for (const unit of units) {
    for (const lesson of unit.lessons || []) {
      totalLessons++;
      const state = getLessonReviewState(lesson, reviewedLessonIds);
      if (state === "HUMAN_REVIEWED") humanReviewedLessons++;
      else if (state === "AUTO_INFERRED") autoInferredLessons++;
      else needsReviewLessons++;
    }
  }

  // Determine activation status
  let activationStatus;
  if (units.length === 0 || totalLessons === 0) {
    // No lesson structure - check if source file exists
    if (book.file_verified) {
      activationStatus = "SOURCE_AVAILABLE";
    } else {
      activationStatus = "CATALOG_ONLY";
    }
  } else if (humanReviewedLessons === 0 && autoInferredLessons > 0) {
    // All lessons are auto-inferred, none human-reviewed → needs review
    activationStatus = "REVIEW_REQUIRED";
  } else if (humanReviewedLessons > 0 && (autoInferredLessons > 0 || needsReviewLessons > 0)) {
    // Some reviewed, some not → partially reviewed
    activationStatus = "PARTIALLY_REVIEWED";
  } else if (humanReviewedLessons === totalLessons && totalLessons > 0) {
    // All human-reviewed → grounding ready (needs packs for ACTIVATED)
    activationStatus = "GROUNDING_READY";
  } else {
    activationStatus = "REVIEW_REQUIRED";
  }

  return {
    activationStatus,
    totalLessons,
    humanReviewedLessons,
    autoInferredLessons,
    needsReviewLessons,
    allHumanReviewed: humanReviewedLessons === totalLessons && totalLessons > 0,
  };
}

function main() {
  const treeContent = readFileSync(TREE_PATH, "utf-8");
  const tree = JSON.parse(treeContent);
  const reviewedLessonIds = loadReviewOverlay();

  mkdirSync(OUT_DIR, { recursive: true });

  const entries = [];
  const errors = [];
  let totalIterated = 0;

  for (const grade of tree.grades) {
    const gradeNum = grade.grade;
    for (const branch of grade.branches) {
      const semesters = branch.semesters || [];
      for (const semester of semesters) {
        for (const subject of semester.subjects) {
          for (const assignmentId of subject.assignmentIds) {
            totalIterated++;

            const assignment = tree.assignments[assignmentId];
            const bookEditionId = assignment.bookEditionId;
            const book = tree.books[bookEditionId];

            if (!book) {
              errors.push(`Assignment ${assignmentId}: book ${bookEditionId} not found`);
              continue;
            }

            const subjectArchetypeId = SUBJECT_TO_ARCHETYPE.get(subject.id) || null;
            const gradeBandId = resolveGradeBand(grade.id);

            // Determine activation status based on lesson review
            const activation = determineActivationStatus(book, reviewedLessonIds);

            // Check for blockers
            let finalStatus = activation.activationStatus;
            const blockers = [];

            if (!subjectArchetypeId || !gradeBandId) {
              finalStatus = "AMBIGUOUS_EDITION";
              if (!subjectArchetypeId) blockers.push(`No subject archetype for ${subject.id}`);
              if (!gradeBandId) blockers.push(`No grade band for ${grade.id}`);
            } else if (book.current_status !== "CURRENT_CONFIRMED") {
              finalStatus = "BLOCKED";
              blockers.push(`Book status: ${book.current_status}`);
            } else if (!book.file_verified) {
              finalStatus = "BLOCKED";
              blockers.push("File not verified");
            }

            entries.push({
              assignmentId,
              gradeId: grade.id,
              gradeNum,
              subjectId: subject.id,
              branchId: branch.id,
              specializationId: undefined,
              semester: semester.number,
              bookEditionId,
              bookTitle: book.title,
              editionLabel: book.editionLabel,
              currentStatus: book.current_status,
              fileVerified: book.file_verified,
              subjectArchetypeId,
              gradeBandId,
              totalLessons: activation.totalLessons,
              humanReviewedLessons: activation.humanReviewedLessons,
              autoInferredLessons: activation.autoInferredLessons,
              needsReviewLessons: activation.needsReviewLessons,
              activationStatus: finalStatus,
              blockers,
              allHumanReviewed: activation.allHumanReviewed,
            });
          }
        }
      }
    }
  }

  // ── Summary counts ──
  const statusCounts = {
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

  const byGrade = {};
  const bySubject = {};
  const byBranch = {};
  const byArchetype = {};
  const blockedByReason = {};

  let totalAssignments = entries.length;
  let uniqueBooks = new Set(entries.map((e) => e.bookEditionId)).size;
  let totalLessons = entries.reduce((s, e) => s + e.totalLessons, 0);
  let totalHumanReviewed = entries.reduce((s, e) => s + e.humanReviewedLessons, 0);
  let totalAutoInferred = entries.reduce((s, e) => s + e.autoInferredLessons, 0);
  let totalNeedsReview = entries.reduce((s, e) => s + e.needsReviewLessons, 0);
  let activatedCount = 0;
  let blockedCount = 0;
  let canGenerateCount = 0;

  for (const e of entries) {
    statusCounts[e.activationStatus] = (statusCounts[e.activationStatus] || 0) + 1;
    if (e.activationStatus === "ACTIVATED") activatedCount++;
    if (e.activationStatus === "BLOCKED") blockedCount++;
    // ACTIVATED means canGenerate (human-reviewed + valid grounding)
    if (e.activationStatus === "ACTIVATED") canGenerateCount++;

    const g = e.gradeId;
    if (!byGrade[g]) byGrade[g] = { total: 0, activated: 0, blocked: 0 };
    byGrade[g].total++;
    if (e.activationStatus === "ACTIVATED") byGrade[g].activated++;
    if (e.activationStatus === "BLOCKED") byGrade[g].blocked++;

    const s = e.subjectId;
    if (!bySubject[s]) bySubject[s] = { total: 0, activated: 0, blocked: 0 };
    bySubject[s].total++;
    if (e.activationStatus === "ACTIVATED") bySubject[s].activated++;
    if (e.activationStatus === "BLOCKED") bySubject[s].blocked++;

    const b = e.branchId;
    if (!byBranch[b]) byBranch[b] = { total: 0, activated: 0, blocked: 0 };
    byBranch[b].total++;
    if (e.activationStatus === "ACTIVATED") byBranch[b].activated++;
    if (e.activationStatus === "BLOCKED") byBranch[b].blocked++;

    const arch = e.subjectArchetypeId || "UNMAPPED";
    if (!byArchetype[arch]) byArchetype[arch] = { total: 0, activated: 0, blocked: 0 };
    byArchetype[arch].total++;
    if (e.activationStatus === "ACTIVATED") byArchetype[arch].activated++;
    if (e.activationStatus === "BLOCKED") byArchetype[arch].blocked++;

    for (const r of e.blockers) {
      blockedByReason[r] = (blockedByReason[r] || 0) + 1;
    }
  }

  const output = {
    generatedAt: new Date().toISOString(),
    sourceTree: TREE_PATH,
    totals: {
      assignmentsIterated: totalIterated,
      assignmentsResolved: totalAssignments,
      uniqueBooks,
      totalLessons,
      humanReviewedLessons: totalHumanReviewed,
      autoInferredLessons: totalAutoInferred,
      needsReviewLessons: totalNeedsReview,
    },
    activationStateDistribution: statusCounts,
    activationPercentages: Object.fromEntries(
      Object.entries(statusCounts).map(([k, v]) => [
        k, totalAssignments > 0 ? ((v / totalAssignments) * 100).toFixed(2) + "%" : "0%",
      ])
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

  writeFileSync(`${OUT_DIR}/NATIONAL_ACTIVATION_SUMMARY.json`, JSON.stringify(output, null, 2));
  console.log(`\nWritten to ${OUT_DIR}/NATIONAL_ACTIVATION_SUMMARY.json`);
}

main();
