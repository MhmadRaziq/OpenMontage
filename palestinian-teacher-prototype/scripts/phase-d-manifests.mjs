#!/usr/bin/env node
/**
 * Phase D Step 2: Generate activation manifests.
 *
 * Reads NATIONAL_ACTIVATION_SUMMARY.json and the raw catalog tree to
 * produce all manifest files in reference/production/curriculum-activation/.
 *
 * Zero provider calls — read-only inspection only.
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const TREE_PATH = "curriculum-final/TEACHER-LIBRARY-TREE.json";
const SUMMARY_PATH = "reference/production/curriculum-activation/NATIONAL_ACTIVATION_SUMMARY.json";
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

function cohortForGrade(gradeId) {
  const band = resolveGradeBand(gradeId);
  if (!band) return null;
  if (band === "grades-11-12") {
    // Need branch info to distinguish academic vs vocational
    return "grades-11-12"; // will refine below
  }
  return band;
}

function main() {
  const treeContent = readFileSync(TREE_PATH, "utf-8");
  const tree = JSON.parse(treeContent);
  const summary = JSON.parse(readFileSync(SUMMARY_PATH, "utf-8"));

  mkdirSync(OUT_DIR, { recursive: true });

  // ── Build per-assignment records ──
  const assignmentRecords = [];

  for (const grade of tree.grades) {
    for (const branch of grade.branches) {
      const semesters = branch.semesters || [];
      for (const semester of semesters) {
        for (const subject of semester.subjects) {
          for (const assignmentId of subject.assignmentIds) {
            const assignment = tree.assignments[assignmentId];
            const bookEditionId = assignment.bookEditionId;
            const book = tree.books[bookEditionId];

            const subjectArchetypeId = SUBJECT_TO_ARCHETYPE.get(subject.id) || null;
            const gradeBandId = resolveGradeBand(grade.id);

            const units = book.units || [];
            let totalLessons = 0;
            let humanReviewedLessons = 0;
            let autoInferredLessons = 0;

            for (const unit of units) {
              for (const lesson of unit.lessons || []) {
                totalLessons++;
                if (lesson.review === "HUMAN_REVIEWED") humanReviewedLessons++;
                else if (lesson.review === "AUTO_EXTRACTED") autoInferredLessons++;
              }
            }

            // Determine activation status
            let activationStatus;
            if (!subjectArchetypeId || !gradeBandId) {
              activationStatus = "AMBIGUOUS_EDITION";
            } else if (book.current_status !== "CURRENT_CONFIRMED") {
              activationStatus = "BLOCKED";
            } else if (!book.file_verified) {
              activationStatus = "BLOCKED";
            } else if (units.length === 0 || totalLessons === 0) {
              activationStatus = "CATALOG_ONLY";
            } else {
              activationStatus = "ACTIVATED";
            }

            assignmentRecords.push({
              assignmentId,
              gradeId: grade.id,
              gradeNum: grade.grade,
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
              totalLessons,
              humanReviewedLessons,
              autoInferredLessons,
              activationStatus,
            });
          }
        }
      }
    }
  }

  // ── BOOK_ACTIVATION_STATUS.json ──
  const bookStatusMap = new Map();
  for (const rec of assignmentRecords) {
    if (!bookStatusMap.has(rec.bookEditionId)) {
      bookStatusMap.set(rec.bookEditionId, {
        bookEditionId: rec.bookEditionId,
        bookTitle: rec.bookTitle,
        gradeId: rec.gradeId,
        subjectId: rec.subjectId,
        editionLabel: rec.editionLabel,
        currentStatus: rec.currentStatus,
        fileVerified: rec.fileVerified,
        subjectArchetypeId: rec.subjectArchetypeId,
        gradeBandId: rec.gradeBandId,
        totalLessons: rec.totalLessons,
        humanReviewedLessons: rec.humanReviewedLessons,
        autoInferredLessons: rec.autoInferredLessons,
        activationStatus: rec.activationStatus,
        assignmentCount: 0,
        activatedAssignments: 0,
      });
    }
    const bs = bookStatusMap.get(rec.bookEditionId);
    bs.assignmentCount++;
    if (rec.activationStatus === "ACTIVATED") bs.activatedAssignments++;
  }
  const bookActivationStatus = {
    generatedAt: new Date().toISOString(),
    totalBooks: bookStatusMap.size,
    books: Array.from(bookStatusMap.values()),
  };
  writeFileSync(`${OUT_DIR}/BOOK_ACTIVATION_STATUS.json`, JSON.stringify(bookActivationStatus, null, 2));

  // ── LESSON_ACTIVATION_STATUS.json ──
  const lessonRecords = [];
  for (const rec of assignmentRecords) {
    const book = tree.books[rec.bookEditionId];
    for (const unit of book.units || []) {
      for (const lesson of unit.lessons || []) {
        lessonRecords.push({
          lessonId: lesson.id,
          assignmentId: rec.assignmentId,
          bookEditionId: rec.bookEditionId,
          unitId: unit.id,
          unitTitle: unit.title,
          gradeId: rec.gradeId,
          subjectId: rec.subjectId,
          subjectArchetypeId: rec.subjectArchetypeId,
          title: lesson.title,
          pageStart: lesson.pageStart,
          pageEnd: lesson.pageEnd,
          review: lesson.review,
          hasSource: lesson.hasSource,
          activationStatus: rec.activationStatus,
        });
      }
    }
  }
  const lessonActivationStatus = {
    generatedAt: new Date().toISOString(),
    totalLessons: lessonRecords.length,
    lessons: lessonRecords,
  };
  writeFileSync(`${OUT_DIR}/LESSON_ACTIVATION_STATUS.json`, JSON.stringify(lessonActivationStatus, null, 2));

  // ── ACTIVATION_BLOCKERS.json ──
  const blockers = [];
  for (const rec of assignmentRecords) {
    let blockerReason = null;
    if (!rec.subjectArchetypeId) {
      blockerReason = "No subject archetype mapping";
    } else if (rec.currentStatus !== "CURRENT_CONFIRMED") {
      blockerReason = `Book status: ${rec.currentStatus}`;
    } else if (!rec.fileVerified) {
      blockerReason = "File not verified";
    } else if (rec.totalLessons === 0) {
      blockerReason = "No lesson structure available";
    }
    if (blockerReason) {
      blockers.push({
        assignmentId: rec.assignmentId,
        gradeId: rec.gradeId,
        subjectId: rec.subjectId,
        branchId: rec.branchId,
        bookEditionId: rec.bookEditionId,
        blockerReason,
        activationStatus: rec.activationStatus,
      });
    }
  }
  const activationBlockers = {
    generatedAt: new Date().toISOString(),
    totalBlockers: blockers.length,
    blockersByReason: Object.fromEntries(
      Object.entries(
        blockers.reduce((acc, b) => {
          acc[b.blockerReason] = (acc[b.blockerReason] || 0) + 1;
          return acc;
        }, {})
      )
    ),
    blockers,
  };
  writeFileSync(`${OUT_DIR}/ACTIVATION_BLOCKERS.json`, JSON.stringify(activationBlockers, null, 2));

  // ── SUBJECT_PROFILE_COVERAGE.json ──
  const subjectCoverage = {};
  for (const rec of assignmentRecords) {
    const subj = rec.subjectId;
    if (!subjectCoverage[subj]) {
      subjectCoverage[subj] = {
        subjectId: subj,
        archetypeId: rec.subjectArchetypeId,
        hasProfile: rec.subjectArchetypeId !== null,
        totalAssignments: 0,
        activatedAssignments: 0,
        blockedAssignments: 0,
        catalogOnlyAssignments: 0,
        books: new Set(),
      };
    }
    const sc = subjectCoverage[subj];
    sc.totalAssignments++;
    sc.books.add(rec.bookEditionId);
    if (rec.activationStatus === "ACTIVATED") sc.activatedAssignments++;
    else if (rec.activationStatus === "BLOCKED") sc.blockedAssignments++;
    else if (rec.activationStatus === "CATALOG_ONLY") sc.catalogOnlyAssignments++;
  }
  // Convert Sets to arrays
  for (const [k, v] of Object.entries(subjectCoverage)) {
    v.bookCount = v.books.size;
    delete v.books;
  }
  const subjectProfileCoverage = {
    generatedAt: new Date().toISOString(),
    totalSubjects: Object.keys(subjectCoverage).length,
    subjectsWithProfile: Object.values(subjectCoverage).filter(s => s.hasProfile).length,
    subjectsWithoutProfile: Object.values(subjectCoverage).filter(s => !s.hasProfile).length,
    coverage: Object.values(subjectCoverage),
  };
  writeFileSync(`${OUT_DIR}/SUBJECT_PROFILE_COVERAGE.json`, JSON.stringify(subjectProfileCoverage, null, 2));

  // ── ASSESSMENT_PROFILE_COVERAGE.json ──
  // From Phase B document-tool-registry: supported document types per archetype
  const ARCHETYPE_DOCUMENT_TYPES = {
    "EARLY_PRIMARY": ["worksheet", "lesson_plan"],
    "LANGUAGE_ARABIC": ["worksheet", "exam", "lesson_plan"],
    "LANGUAGE_ENGLISH": ["worksheet", "exam", "lesson_plan"],
    "MATHEMATICS": ["worksheet", "exam", "lesson_plan"],
    "SCIENCE": ["worksheet", "exam", "lesson_plan"],
    "HUMANITIES_SOCIAL": ["worksheet", "exam", "lesson_plan"],
    "ISLAMIC_STUDIES": ["worksheet", "exam", "lesson_plan"],
    "COMPUTER_TECHNOLOGY": ["worksheet", "exam", "lesson_plan"],
    "VOCATIONAL_THEORY": ["worksheet", "exam", "lesson_plan"],
    "VOCATIONAL_PRACTICAL": ["worksheet", "exam"],
    "PROGRAMMING_PRACTICAL": ["worksheet", "exam"],
  };

  const ARCHETYPE_ASSESSMENT_TYPES = {
    "EARLY_PRIMARY": [],
    "LANGUAGE_ARABIC": ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    "LANGUAGE_ENGLISH": ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    "MATHEMATICS": ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    "SCIENCE": ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    "HUMANITIES_SOCIAL": ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    "ISLAMIC_STUDIES": ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    "COMPUTER_TECHNOLOGY": ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    "VOCATIONAL_THEORY": ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    "VOCATIONAL_PRACTICAL": ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    "PROGRAMMING_PRACTICAL": ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
  };

  const assessmentCoverage = {};
  for (const rec of assignmentRecords) {
    const arch = rec.subjectArchetypeId || "UNMAPPED";
    if (!assessmentCoverage[arch]) {
      assessmentCoverage[arch] = {
        archetypeId: arch,
        totalAssignments: 0,
        activatedAssignments: 0,
        supportedDocumentTypes: ARCHETYPE_DOCUMENT_TYPES[arch] || [],
        supportedAssessmentTypes: ARCHETYPE_ASSESSMENT_TYPES[arch] || [],
        canGenerateWorksheet: false,
        canGenerateExam: false,
        canGenerateLessonPlan: false,
      };
    }
    const ac = assessmentCoverage[arch];
    ac.totalAssignments++;
    if (rec.activationStatus === "ACTIVATED") ac.activatedAssignments++;
    if (rec.activationStatus === "ACTIVATED") {
      if (ARCHETYPE_DOCUMENT_TYPES[arch]?.includes("worksheet")) ac.canGenerateWorksheet = true;
      if (ARCHETYPE_DOCUMENT_TYPES[arch]?.includes("exam")) ac.canGenerateExam = true;
      if (ARCHETYPE_DOCUMENT_TYPES[arch]?.includes("lesson_plan")) ac.canGenerateLessonPlan = true;
    }
  }
  const assessmentProfileCoverage = {
    generatedAt: new Date().toISOString(),
    totalArchetypes: Object.keys(assessmentCoverage).length,
    coverage: Object.values(assessmentCoverage),
  };
  writeFileSync(`${OUT_DIR}/ASSESSMENT_PROFILE_COVERAGE.json`, JSON.stringify(assessmentProfileCoverage, null, 2));

  // ── ACTIVATION_COHORT_STATUS.json ──
  const cohortStatus = {};
  const cohorts = ["grades-1-4", "grades-5-7", "grades-8-10", "grades-11-12-academic", "grades-11-12-vocational"];
  for (const c of cohorts) {
    cohortStatus[c] = {
      cohortId: c,
      grades: c === "grades-1-4" ? [1,2,3,4] : c === "grades-5-7" ? [5,6,7] : c === "grades-8-10" ? [8,9,10] : [11,12],
      totalAssignments: 0,
      activatedAssignments: 0,
      blockedAssignments: 0,
      catalogOnlyAssignments: 0,
      ambiguousAssignments: 0,
      totalLessons: 0,
      activatedLessons: 0,
    };
  }

  for (const rec of assignmentRecords) {
    let cohortId = null;
    if (rec.gradeNum >= 1 && rec.gradeNum <= 4) cohortId = "grades-1-4";
    else if (rec.gradeNum >= 5 && rec.gradeNum <= 7) cohortId = "grades-5-7";
    else if (rec.gradeNum >= 8 && rec.gradeNum <= 10) cohortId = "grades-8-10";
    else if (rec.gradeNum >= 11 && rec.gradeNum <= 12) {
      // Distinguish academic vs vocational by branch
      // Branch IDs are UUIDs; we need to check branch labels or use subject hints
      // For now, classify based on whether any vocational subjects exist
      cohortId = "grades-11-12-vocational"; // default for 11-12
      // Actually, we need to look at branch to determine academic vs vocational
      // Since branch IDs are opaque UUIDs, we'll use the subject archetype as a hint
      if (rec.subjectArchetypeId === "VOCATIONAL_THEORY" || rec.subjectArchetypeId === "VOCATIONAL_PRACTICAL" || rec.subjectArchetypeId === "PROGRAMMING_PRACTICAL") {
        cohortId = "grades-11-12-vocational";
      } else {
        cohortId = "grades-11-12-academic";
      }
    }

    if (cohortId && cohortStatus[cohortId]) {
      const cs = cohortStatus[cohortId];
      cs.totalAssignments++;
      cs.totalLessons += rec.totalLessons;
      if (rec.activationStatus === "ACTIVATED") {
        cs.activatedAssignments++;
        cs.activatedLessons += rec.totalLessons;
      } else if (rec.activationStatus === "BLOCKED") {
        cs.blockedAssignments++;
      } else if (rec.activationStatus === "CATALOG_ONLY") {
        cs.catalogOnlyAssignments++;
      } else if (rec.activationStatus === "AMBIGUOUS_EDITION") {
        cs.ambiguousAssignments++;
      }
    }
  }

  // Calculate percentages
  for (const [c, cs] of Object.entries(cohortStatus)) {
    cs.activationRate = cs.totalAssignments > 0 ? ((cs.activatedAssignments / cs.totalAssignments) * 100).toFixed(2) + "%" : "0%";
  }

  const activationCohortStatus = {
    generatedAt: new Date().toISOString(),
    cohorts: Object.values(cohortStatus),
  };
  writeFileSync(`${OUT_DIR}/ACTIVATION_COHORT_STATUS.json`, JSON.stringify(activationCohortStatus, null, 2));

  console.log("All manifests generated in " + OUT_DIR + ":");
  console.log("  - NATIONAL_ACTIVATION_SUMMARY.json");
  console.log("  - BOOK_ACTIVATION_STATUS.json");
  console.log("  - LESSON_ACTIVATION_STATUS.json");
  console.log("  - ACTIVATION_BLOCKERS.json");
  console.log("  - SUBJECT_PROFILE_COVERAGE.json");
  console.log("  - ASSESSMENT_PROFILE_COVERAGE.json");
  console.log("  - ACTIVATION_COHORT_STATUS.json");
}

main();
