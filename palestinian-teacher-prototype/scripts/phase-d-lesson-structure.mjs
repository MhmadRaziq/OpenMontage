#!/usr/bin/env node
/**
 * Phase D Step 4: Measure lesson-structure coverage.
 *
 * For every real book, classifies lesson structure as:
 * - HUMAN_REVIEWED
 * - AUTO_INFERRED_HIGH_CONFIDENCE
 * - AUTO_INFERRED_NEEDS_REVIEW
 * - MISSING
 *
 * Reports by cohort and subject archetype.
 *
 * Zero provider calls — read-only inspection only.
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";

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

function cohortForGrade(gradeNum) {
  if (gradeNum >= 1 && gradeNum <= 4) return "grades-1-4";
  if (gradeNum >= 5 && gradeNum <= 7) return "grades-5-7";
  if (gradeNum >= 8 && gradeNum <= 10) return "grades-8-10";
  if (gradeNum >= 11 && gradeNum <= 12) return "grades-11-12";
  return null;
}

function classifyLessonStructure(book) {
  const units = book.units || [];
  if (units.length === 0) return "MISSING";

  let totalLessons = 0;
  let humanReviewed = 0;
  let autoExtracted = 0;
  let unreviewed = 0;

  for (const unit of units) {
    for (const lesson of unit.lessons || []) {
      totalLessons++;
      if (lesson.review === "HUMAN_REVIEWED") humanReviewed++;
      else if (lesson.review === "AUTO_EXTRACTED") autoExtracted++;
      else unreviewed++;
    }
  }

  if (totalLessons === 0) return "MISSING";
  if (humanReviewed > 0 && unreviewed === 0 && autoExtracted === 0) return "HUMAN_REVIEWED";
  if (autoExtracted > 0 && humanReviewed === 0 && unreviewed === 0) return "AUTO_INFERRED_HIGH_CONFIDENCE";
  if (autoExtracted > 0 || humanReviewed > 0) return "AUTO_INFERRED_NEEDS_REVIEW";
  return "MISSING";
}

function main() {
  const treeContent = readFileSync(TREE_PATH, "utf-8");
  const tree = JSON.parse(treeContent);

  mkdirSync(OUT_DIR, { recursive: true });

  // Collect all book-subject-grade combinations
  const bookRecords = [];
  const seenBooks = new Set();

  for (const grade of tree.grades) {
    const gradeNum = grade.grade;
    const cohort = cohortForGrade(gradeNum);
    const gradeBandId = resolveGradeBand(grade.id);

    for (const branch of grade.branches) {
      const semesters = branch.semesters || [];
      for (const semester of semesters) {
        for (const subject of semester.subjects) {
          const archetypeId = SUBJECT_TO_ARCHETYPE.get(subject.id) || null;

          for (const bookEditionId of subject.bookIds) {
            if (seenBooks.has(bookEditionId)) continue;
            seenBooks.add(bookEditionId);

            const book = tree.books[bookEditionId];
            if (!book) continue;

            const structure = classifyLessonStructure(book);

            // Count lessons
            let totalLessons = 0;
            let humanReviewed = 0;
            let autoInferred = 0;
            let unreviewed = 0;

            for (const unit of book.units || []) {
              for (const lesson of unit.lessons || []) {
                totalLessons++;
                if (lesson.review === "HUMAN_REVIEWED") humanReviewed++;
                else if (lesson.review === "AUTO_EXTRACTED") autoInferred++;
                else unreviewed++;
              }
            }

            bookRecords.push({
              bookEditionId,
              bookTitle: book.title,
              gradeId: grade.id,
              gradeNum,
              cohort,
              gradeBandId,
              subjectId: subject.id,
              archetypeId,
              branchId: branch.id,
              structure,
              totalLessons,
              humanReviewed,
              autoInferred,
              unreviewed,
              currentStatus: book.current_status,
              fileVerified: book.file_verified,
            });
          }
        }
      }
    }
  }

  // ── Summary by structure classification ──
  const structureCounts = {
    HUMAN_REVIEWED: 0,
    AUTO_INFERRED_HIGH_CONFIDENCE: 0,
    AUTO_INFERRED_NEEDS_REVIEW: 0,
    MISSING: 0,
  };

  const byCohort = {};
  const byArchetype = {};
  const byCohortArchetype = {};

  const cohortOrder = ["grades-1-4", "grades-5-7", "grades-8-10", "grades-11-12"];
  const archetypeOrder = [
    "EARLY_PRIMARY", "LANGUAGE_ARABIC", "LANGUAGE_ENGLISH", "MATHEMATICS",
    "SCIENCE", "HUMANITIES_SOCIAL", "ISLAMIC_STUDIES", "COMPUTER_TECHNOLOGY",
    "VOCATIONAL_THEORY", "VOCATIONAL_PRACTICAL", "PROGRAMMING_PRACTICAL",
  ];

  for (const c of cohortOrder) {
    byCohort[c] = {
      cohortId: c,
      totalBooks: 0,
      totalLessons: 0,
      humanReviewedBooks: 0,
      autoInferredHighConfidenceBooks: 0,
      autoInferredNeedsReviewBooks: 0,
      missingBooks: 0,
      humanReviewedLessons: 0,
      autoInferredLessons: 0,
      missingLessons: 0,
    };
    for (const a of archetypeOrder) {
      byCohortArchetype[`${c}|${a}`] = {
        cohortId: c,
        archetypeId: a,
        totalBooks: 0,
        totalLessons: 0,
        humanReviewedBooks: 0,
        autoInferredHighConfidenceBooks: 0,
        autoInferredNeedsReviewBooks: 0,
        missingBooks: 0,
        humanReviewedLessons: 0,
        autoInferredLessons: 0,
        missingLessons: 0,
      };
    }
  }

  for (const a of archetypeOrder) {
    byArchetype[a] = {
      archetypeId: a,
      totalBooks: 0,
      totalLessons: 0,
      humanReviewedBooks: 0,
      autoInferredHighConfidenceBooks: 0,
      autoInferredNeedsReviewBooks: 0,
      missingBooks: 0,
      humanReviewedLessons: 0,
      autoInferredLessons: 0,
      missingLessons: 0,
    };
  }

  let totalBooks = 0;
  let totalLessonsAll = 0;
  let totalHumanReviewedLessons = 0;
  let totalAutoInferredLessons = 0;
  let totalMissingLessons = 0;

  for (const rec of bookRecords) {
    structureCounts[rec.structure] = (structureCounts[rec.structure] || 0) + 1;
    totalBooks++;
    totalLessonsAll += rec.totalLessons;
    totalHumanReviewedLessons += rec.humanReviewed;
    totalAutoInferredLessons += rec.autoInferred;
    totalMissingLessons += rec.unreviewed;

    // By cohort
    if (rec.cohort && byCohort[rec.cohort]) {
      const c = byCohort[rec.cohort];
      c.totalBooks++;
      c.totalLessons += rec.totalLessons;
      c.humanReviewedLessons += rec.humanReviewed;
      c.autoInferredLessons += rec.autoInferred;
      c.missingLessons += rec.unreviewed;
      if (rec.structure === "HUMAN_REVIEWED") c.humanReviewedBooks++;
      else if (rec.structure === "AUTO_INFERRED_HIGH_CONFIDENCE") c.autoInferredHighConfidenceBooks++;
      else if (rec.structure === "AUTO_INFERRED_NEEDS_REVIEW") c.autoInferredNeedsReviewBooks++;
      else if (rec.structure === "MISSING") c.missingBooks++;
    }

    // By archetype
    if (rec.archetypeId && byArchetype[rec.archetypeId]) {
      const a = byArchetype[rec.archetypeId];
      a.totalBooks++;
      a.totalLessons += rec.totalLessons;
      a.humanReviewedLessons += rec.humanReviewed;
      a.autoInferredLessons += rec.autoInferred;
      a.missingLessons += rec.unreviewed;
      if (rec.structure === "HUMAN_REVIEWED") a.humanReviewedBooks++;
      else if (rec.structure === "AUTO_INFERRED_HIGH_CONFIDENCE") a.autoInferredHighConfidenceBooks++;
      else if (rec.structure === "AUTO_INFERRED_NEEDS_REVIEW") a.autoInferredNeedsReviewBooks++;
      else if (rec.structure === "MISSING") a.missingBooks++;
    }

    // By cohort + archetype
    if (rec.cohort && rec.archetypeId) {
      const key = `${rec.cohort}|${rec.archetypeId}`;
      if (byCohortArchetype[key]) {
        const ca = byCohortArchetype[key];
        ca.totalBooks++;
        ca.totalLessons += rec.totalLessons;
        ca.humanReviewedLessons += rec.humanReviewed;
        ca.autoInferredLessons += rec.autoInferred;
        ca.missingLessons += rec.unreviewed;
        if (rec.structure === "HUMAN_REVIEWED") ca.humanReviewedBooks++;
        else if (rec.structure === "AUTO_INFERRED_HIGH_CONFIDENCE") ca.autoInferredHighConfidenceBooks++;
        else if (rec.structure === "AUTO_INFERRED_NEEDS_REVIEW") ca.autoInferredNeedsReviewBooks++;
        else if (rec.structure === "MISSING") ca.missingBooks++;
      }
    }
  }

  const output = {
    generatedAt: new Date().toISOString(),
    sourceTree: TREE_PATH,
    totals: {
      totalBooks,
      totalLessons: totalLessonsAll,
      humanReviewedLessons: totalHumanReviewedLessons,
      autoInferredLessons: totalAutoInferredLessons,
      missingLessons: totalMissingLessons,
    },
    structureDistribution: structureCounts,
    structurePercentages: Object.fromEntries(
      Object.entries(structureCounts).map(([k, v]) => [
        k, totalBooks > 0 ? ((v / totalBooks) * 100).toFixed(2) + "%" : "0%",
      ])
    ),
    byCohort: Object.values(byCohort),
    byArchetype: Object.values(byArchetype),
    byCohortArchetype: Object.values(byCohortArchetype).filter(x => x.totalBooks > 0),
    bookDetails: bookRecords,
  };

  console.log(JSON.stringify(output, null, 2));

  writeFileSync(`${OUT_DIR}/LESSON_STRUCTURE_COVERAGE.json`, JSON.stringify(output, null, 2));
  console.log(`\nWritten to ${OUT_DIR}/LESSON_STRUCTURE_COVERAGE.json`);
}

main();
