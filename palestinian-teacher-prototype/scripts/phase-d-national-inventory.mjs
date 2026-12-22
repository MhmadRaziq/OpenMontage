#!/usr/bin/env node
/**
 * Phase D Step 1: Generate the actual national inventory.
 *
 * Reads TEACHER-LIBRARY-TREE.json directly and produces exact counts
 * for every activation state across all teacher-selectable assignments.
 *
 * Zero provider calls — read-only inspection only.
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";

const TREE_PATH = "curriculum-final/TEACHER-LIBRARY-TREE.json";
const OUT_DIR = "reference/production/curriculum-activation";

// ── Subject archetype mapping (from Phase B) ──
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

// ── Grade band mapping (from Phase B) ──
function resolveGradeBand(gradeId) {
  const m = /^grade-0?(\d+)$/i.exec(gradeId);
  if (!m) throw new Error(`No grade band for ${gradeId}`);
  const n = Number(m[1]);
  if (n >= 1 && n <= 4) return "grades-1-4";
  if (n >= 5 && n <= 7) return "grades-5-7";
  if (n >= 8 && n <= 10) return "grades-8-10";
  if (n >= 11 && n <= 12) return "grades-11-12";
  throw new Error(`No grade band for ${gradeId}`);
}

// ── Subject profile check (from Phase B) ──
const SUBJECT_PROFILE_IDS = new Set([
  "science", "mathematics", "arabic", "english", "islamic",
  "social_studies", "technology", "vocational", "practical_training",
  "subject-specialization-mobile-applications", "subject-practical-training",
  "christian",
  // Science sub-disciplines
  "biology", "physics", "chemistry", "general_science",
  // Vocational theory subjects
  "subject-ac224dd8b71338b33ddb", "subject-d3230df5f7c49acbd323",
  "subject-5a205e6d436becd462c8", "subject-8622120952c7ab73e370",
  "subject-715534be58a273da4492",
  // Islamic studies specializations
  "subject-116f8b608fefaa19e65b", "subject-2a06f2b4bbadd97ab915",
  "subject-89e9bbdb02451753e9f4", "subject-e47d1ee7e1a08300ce63",
  "subject-6bf5da66b8ac5e54ac17",
  // Humanities/social studies specializations
  "subject-f0634f190bb7bd1850f3", "subject-1b1f75b72d02779f4f9c",
  "subject-5dd5f9e3508fafea6dfc",
  // Remaining catalog subjects resolved by title evidence
  "subject-aad37fef17ca931970cd", "subject-d6da6ead696903188955",
  "subject-2210aff562127cf1143b", "subject-2eef2203b6eac974f526",
  "subject-768378d07994a863f544",
  "subject-d36fb72ce916b7ab6b27", "subject-c1d3278f4d1df2ee8165",
  "subject-2210aff562127cf1143b", "subject-2eef2203b6eac974f526",
  "subject-768378d07994a863f544",
  // Arabic-named
  "العلوم الحياتية", "العلوم المهنيّة | نظري", "التربية الإسلامية",
  "اللغة العربية", "اللغة الإنجليزية", "الرياضيات", "العلوم",
  "الدراسات الاجتماعية", "التكنولوجيا", "التربية المهنية", "التدريب العملي",
]);

function hasSubjectProfile(subjectId) {
  return SUBJECT_PROFILE_IDS.has(subjectId);
}

// ── Grounding check (read-only, zero provider calls) ──
function checkBookGrounding(tree, bookEditionId) {
  const book = tree.books[bookEditionId];
  if (!book) return { grounded: false, reason: "Book not found" };
  if (book.current_status !== "CURRENT_CONFIRMED") {
    return { grounded: false, reason: `Book status: ${book.current_status}` };
  }
  if (!book.file_verified) {
    return { grounded: false, reason: "File not verified" };
  }
  // Check if book has lesson spans (grounding)
  const units = book.units || [];
  const hasUnits = units.length > 0;
  const hasLessons = units.some(u => (u.lessons || []).length > 0);
  return {
    grounded: hasLessons,
    hasUnits,
    hasLessons,
    reason: hasLessons ? "" : "No lesson spans",
  };
}

function main() {
  const treeContent = readFileSync(TREE_PATH, "utf-8");
  const tree = JSON.parse(treeContent);

  const entries = [];
  const errors = [];
  let totalIterated = 0;

  for (const grade of tree.grades) {
    const gradeNum = grade.grade;
    for (const branch of grade.branches) {
      // Semesters are directly on branch (no specializations in this catalog)
      const semesters = branch.semesters || [];
      for (const semester of semesters) {
        for (const subject of semester.subjects) {
          for (const assignmentId of subject.assignmentIds) {
            totalIterated++;

            const bookEditionId = subject.bookIds?.[0]; // Each subject has bookIds
            // Also check tree.assignments for full assignment info
            const assignment = tree.assignments[assignmentId];
            const actualBookEditionId = assignment ? assignment.bookEditionId : bookEditionId;
            const book = tree.books[actualBookEditionId];

            if (!book) {
              errors.push(`Assignment ${assignmentId}: book ${actualBookEditionId} not found`);
              continue;
            }

            // Subject archetype
            let subjectArchetypeId = null;
            let subjectProfileResolved = false;
            try {
              subjectArchetypeId = SUBJECT_TO_ARCHETYPE.get(subject.id);
              subjectProfileResolved = hasSubjectProfile(subject.id);
            } catch {
              subjectArchetypeId = null;
              subjectProfileResolved = false;
            }

            // Grade band
            let gradeBandId = null;
            try {
              gradeBandId = resolveGradeBand(grade.id);
            } catch {
              gradeBandId = null;
            }

            // Lesson structure from book units
            const units = book.units || [];
            let totalLessons = 0;
            let humanReviewedLessons = 0;
            let autoInferredLessons = 0;
            let unreviewedLessons = 0;
            let lessonReviewState = "MISSING";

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

            // Grounding readiness
            const grounding = checkBookGrounding(tree, actualBookEditionId);

            // Determine activation status
            let activationStatus;
            let readiness;
            let canGenerate = false;
            const blockers = [];

            if (!subjectArchetypeId || !gradeBandId) {
              activationStatus = "AMBIGUOUS_EDITION";
              readiness = "AMBIGUOUS";
              if (!subjectArchetypeId) blockers.push(`No subject archetype for ${subject.id}`);
              if (!gradeBandId) blockers.push(`No grade band for ${grade.id}`);
            } else if (book.current_status !== "CURRENT_CONFIRMED") {
              activationStatus = "BLOCKED";
              readiness = "BLOCKED";
              blockers.push(`Book status: ${book.current_status}`);
            } else if (!book.file_verified) {
              activationStatus = "BLOCKED";
              readiness = "BLOCKED";
              blockers.push("File not verified");
            } else if (units.length === 0 || totalLessons === 0) {
              activationStatus = "CATALOG_ONLY";
              readiness = "NOT_READY";
              blockers.push("No lesson structure available");
            } else if (!grounding.grounded) {
              activationStatus = "REVIEW_REQUIRED";
              readiness = "NOT_READY";
              blockers.push(grounding.reason || "No grounding pack available");
            } else {
              activationStatus = "ACTIVATED";
              readiness = "READY";
              canGenerate = true;
            }

            entries.push({
              assignmentId,
              gradeId: grade.id,
              gradeNum,
              subjectId: subject.id,
              branchId: branch.id,
              specializationId: undefined,
              semester: semester.number,
              bookEditionId: actualBookEditionId,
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
              grounding: grounding.grounded ? "READY" : "NOT_READY",
            });
          }
        }
      }
    }
  }

  // ── Summary ──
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
  let uniqueBooks = new Set(entries.map(e => e.bookEditionId)).size;
  let totalLessons = entries.reduce((s, e) => s + e.totalLessons, 0);
  let totalHumanReviewed = entries.reduce((s, e) => s + e.humanReviewedLessons, 0);
  let totalAutoInferred = entries.reduce((s, e) => s + e.autoInferredLessons, 0);
  let totalUnreviewed = entries.reduce((s, e) => s + e.unreviewedLessons, 0);
  let activatedCount = 0;
  let blockedCount = 0;
  let canGenerateCount = 0;

  for (const e of entries) {
    statusCounts[e.activationStatus] = (statusCounts[e.activationStatus] || 0) + 1;
    if (e.activationStatus === "ACTIVATED") activatedCount++;
    if (e.activationStatus === "BLOCKED") blockedCount++;
    if (e.canGenerate) canGenerateCount++;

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
      unreviewedLessons: totalUnreviewed,
    },
    activationStateDistribution: statusCounts,
    activationPercentages: Object.fromEntries(
      Object.entries(statusCounts).map(([k, v]) => [
        k,
        totalAssignments > 0 ? ((v / totalAssignments) * 100).toFixed(2) + "%" : "0%",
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

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(`${OUT_DIR}/NATIONAL_ACTIVATION_SUMMARY.json`, JSON.stringify(output, null, 2));
  console.log(`\nWritten to ${OUT_DIR}/NATIONAL_ACTIVATION_SUMMARY.json`);
}

main();
