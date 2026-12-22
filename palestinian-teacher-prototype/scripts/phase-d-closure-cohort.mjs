#!/usr/bin/env node
/**
 * Phase D Closure Step 4: Add missing archetype coverage to the cohort.
 *
 * Adds clean CURRENT_CONFIRMED sources for:
 *   - one Arabic/language book (LANGUAGE_ARABIC)
 *   - one Mathematics book (MATHEMATICS)
 *   - one vocational theory book (VOCATIONAL_THEORY)
 *
 * Documents PROGRAMMING_PRACTICAL catalog gap (no book exists).
 *
 * These books are SOURCE_AVAILABLE (verified source, no lesson structure).
 * They cannot reach ACTIVATED without lesson structure extraction + human review.
 *
 * Zero provider calls — read-only inspection only.
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";

const TREE_PATH = "curriculum-final/TEACHER-LIBRARY-TREE.json";
const COHORT_PATH = "reference/production/curriculum-activation/FIRST_ACTIVATION_COHORT.json";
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

function main() {
  const treeContent = readFileSync(TREE_PATH, "utf-8");
  const tree = JSON.parse(treeContent);
  const cohort = JSON.parse(readFileSync(COHORT_PATH, "utf-8"));

  mkdirSync(OUT_DIR, { recursive: true });

  const existingBookIds = new Set(cohort.books.map(b => b.bookEditionId));

  // Find clean books for missing archetypes (not already in cohort)
  const findCleanBook = (archetypeId, excludeGradeNums = []) => {
    for (const grade of tree.grades) {
      if (excludeGradeNums.includes(grade.grade)) continue;
      for (const branch of grade.branches) {
        const semesters = branch.semesters || [];
        for (const semester of semesters) {
          for (const subject of semester.subjects) {
            const arch = SUBJECT_TO_ARCHETYPE.get(subject.id);
            if (arch !== archetypeId) continue;
            for (const bid of subject.bookIds) {
              if (existingBookIds.has(bid)) continue;
              const book = tree.books[bid];
              if (book && book.current_status === "CURRENT_CONFIRMED" && book.file_verified) {
                return {
                  bookEditionId: bid,
                  bookTitle: book.title,
                  gradeId: grade.id,
                  gradeNum: grade.grade,
                  subjectId: subject.id,
                  archetypeId,
                  branchId: branch.id,
                  semester: semester.number,
                  currentStatus: book.current_status,
                  fileVerified: book.file_verified,
                  editionLabel: book.editionLabel,
                  units: book.units ? book.units.length : 0,
                  totalLessons: 0,
                  humanReviewedLessons: 0,
                  autoInferredLessons: 0,
                  hasLessonStructure: false,
                  assignmentIds: subject.assignmentIds,
                };
              }
            }
          }
        }
      }
    }
    return null;
  };

  // Add missing archetype books
  const additions = [];

  // Arabic/Language
  const arabicBook = findCleanBook("LANGUAGE_ARABIC");
  if (arabicBook) {
    additions.push({ ...arabicBook, track: "general", reviewPlan: { lessonsToReview: 0, reviewFocus: [] }, archetypeCoverageGap: false });
    existingBookIds.add(arabicBook.bookEditionId);
  }

  // Mathematics
  const mathBook = findCleanBook("MATHEMATICS");
  if (mathBook) {
    additions.push({ ...mathBook, track: "general", reviewPlan: { lessonsToReview: 0, reviewFocus: [] }, archetypeCoverageGap: false });
    existingBookIds.add(mathBook.bookEditionId);
  }

  // Vocational Theory
  const vocBook = findCleanBook("VOCATIONAL_THEORY");
  if (vocBook) {
    additions.push({ ...vocBook, track: "general", reviewPlan: { lessonsToReview: 0, reviewFocus: [] }, archetypeCoverageGap: false });
    existingBookIds.add(vocBook.bookEditionId);
  }

  // PROGRAMMING_PRACTICAL - document the gap
  const programmingPracticalBooks = [];
  for (const grade of tree.grades) {
    for (const branch of grade.branches) {
      const semesters = branch.semesters || [];
      for (const semester of semesters) {
        for (const subject of semester.subjects) {
          const arch = SUBJECT_TO_ARCHETYPE.get(subject.id);
          if (arch === "PROGRAMMING_PRACTICAL") {
            for (const bid of subject.bookIds) {
              const book = tree.books[bid];
              programmingPracticalBooks.push({
                bookEditionId: bid,
                bookTitle: book ? book.title : "NOT FOUND",
                gradeId: grade.id,
                gradeNum: grade.grade,
                subjectId: subject.id,
                currentStatus: book ? book.current_status : "UNKNOWN",
                fileVerified: book ? book.file_verified : false,
              });
            }
          }
        }
      }
    }
  }

  // Update cohort
  const allBooks = [...cohort.books, ...additions];
  const archetypesCovered = new Set(allBooks.map(b => b.archetypeId).filter(Boolean));
  const requiredArchetypes = [
    "EARLY_PRIMARY", "LANGUAGE_ARABIC", "LANGUAGE_ENGLISH", "MATHEMATICS",
    "SCIENCE", "HUMANITIES_SOCIAL", "ISLAMIC_STUDIES", "COMPUTER_TECHNOLOGY",
    "VOCATIONAL_THEORY", "PROGRAMMING_PRACTICAL",
  ];

  const updatedCohort = {
    ...cohort,
    generatedAt: new Date().toISOString(),
    totalBooks: allBooks.length,
    totalLessons: allBooks.reduce((sum, b) => sum + (b.totalLessons || 0), 0),
    booksWithLessonStructure: allBooks.filter(b => b.hasLessonStructure).length,
    books: allBooks,
    coverageNotes: {
      ...cohort.coverageNotes,
      gradesCovered: [...new Set(allBooks.map(b => b.gradeNum))].sort(),
      tracksCovered: [...new Set(allBooks.map(b => b.track))].sort(),
      archetypesCovered: [...archetypesCovered].sort(),
      archetypesMissing: requiredArchetypes.filter(a => !archetypesCovered.has(a)),
      booksWithLessonStructure: allBooks.filter(b => b.hasLessonStructure).length,
      booksWithoutLessonStructure: allBooks.filter(b => !b.hasLessonStructure).length,
    },
    additions: additions.map(a => ({
      bookEditionId: a.bookEditionId,
      bookTitle: a.bookTitle,
      gradeNum: a.gradeNum,
      archetypeId: a.archetypeId,
      reason: "Added for archetype coverage (SOURCE_AVAILABLE, no lesson structure)",
    })),
  };

  // Programming Practical gap documentation
  const programmingPracticalResolution = {
    archetypeId: "PROGRAMMING_PRACTICAL",
    subjectId: "subject-specialization-mobile-applications",
    catalogStatus: "ABSENT_FROM_CATALOG",
    booksFound: programmingPracticalBooks.length,
    books: programmingPracticalBooks,
    resolution: "No CURRENT_CONFIRMED book exists for Smartphone Applications (PROGRAMMING_PRACTICAL) in TEACHER-LIBRARY-TREE.json. "
      + "The subject ID exists in the curriculum catalog but has no associated book edition. "
      + "This is a genuine catalog gap — cannot fabricate production coverage. "
      + "Requires Ministry roster or publisher data to add a valid book edition. "
      + "Old Grade 11 Smartphone Applications / Practical Training work (if any) must be reconciled separately "
      + "as it may be local/demo-only or reference a CURRENT_UNCONFIRMED source edition.",
  };

  const output = {
    ...updatedCohort,
    programmingPracticalResolution,
  };

  console.log(JSON.stringify(output, null, 2));

  writeFileSync(`${OUT_DIR}/FIRST_ACTIVATION_COHORT.json`, JSON.stringify(output, null, 2));
  console.log(`\nWritten to ${OUT_DIR}/FIRST_ACTIVATION_COHORT.json`);
  console.log(`\nAdded ${additions.length} books for archetype coverage`);
  console.log(`Archetypes covered: [...archetypesCovered].sort().join(', ')`);
  console.log(`Archetypes still missing: ${requiredArchetypes.filter(a => !archetypesCovered.has(a)).join(', ')}`);
}

main();
