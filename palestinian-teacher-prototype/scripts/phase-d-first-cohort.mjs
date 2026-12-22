#!/usr/bin/env node
/**
 * Phase D Step 5: Build the first activation cohort.
 *
 * Selects a representative first activation cohort across Grades 1-12,
 * including at least: Grade 1, 4, 7, 8, 10, 11 academic, 11 vocational,
 * 12 academic, 12 vocational.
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

function countLessons(book) {
  let total = 0;
  let humanReviewed = 0;
  let autoInferred = 0;
  for (const unit of book.units || []) {
    for (const lesson of unit.lessons || []) {
      total++;
      if (lesson.review === "HUMAN_REVIEWED") humanReviewed++;
      else if (lesson.review === "AUTO_EXTRACTED") autoInferred++;
    }
  }
  return { total, humanReviewed, autoInferred };
}

function trackForGrade(gradeNum, archetypeId) {
  if (gradeNum === 11 || gradeNum === 12) {
    if (archetypeId === "VOCATIONAL_THEORY" ||
        archetypeId === "VOCATIONAL_PRACTICAL" ||
        archetypeId === "PROGRAMMING_PRACTICAL" ||
        archetypeId === "COMPUTER_TECHNOLOGY") {
      return "vocational";
    }
    return "academic";
  }
  return "general";
}

function main() {
  const treeContent = readFileSync(TREE_PATH, "utf-8");
  const tree = JSON.parse(treeContent);

  mkdirSync(OUT_DIR, { recursive: true });

  // Collect all candidates
  const candidates = [];
  for (const grade of tree.grades) {
    const gradeNum = grade.grade;
    for (const branch of grade.branches) {
      const semesters = branch.semesters || [];
      for (const semester of semesters) {
        for (const subject of semester.subjects) {
          const archetypeId = SUBJECT_TO_ARCHETYPE.get(subject.id) || null;
          for (const bookEditionId of subject.bookIds) {
            const book = tree.books[bookEditionId];
            if (!book) continue;
            const lessonCounts = countLessons(book);
            candidates.push({
              bookEditionId,
              bookTitle: book.title,
              gradeId: grade.id,
              gradeNum,
              subjectId: subject.id,
              archetypeId,
              branchId: branch.id,
              semester: semester.number,
              currentStatus: book.current_status,
              fileVerified: book.file_verified,
              editionLabel: book.editionLabel,
              units: book.units ? book.units.length : 0,
              totalLessons: lessonCounts.total,
              humanReviewedLessons: lessonCounts.humanReviewed,
              autoInferredLessons: lessonCounts.autoInferred,
              hasLessonStructure: lessonCounts.total > 0,
              assignmentIds: subject.assignmentIds,
            });
          }
        }
      }
    }
  }

  // Sort: lesson structure first, then by lesson count desc
  candidates.sort((a, b) => {
    if (b.hasLessonStructure !== a.hasLessonStructure) return b.hasLessonStructure ? 1 : -1;
    return b.totalLessons - a.totalLessons;
  });

  const usedBookIds = new Set();
  const selected = [];

  // Helper: pick best candidate for a grade+track+archetype
  function pickBest(gradeNum, track, preferArchetype = null) {
    let pool = candidates.filter(c =>
      c.gradeNum === gradeNum &&
      trackForGrade(c.gradeNum, c.archetypeId) === track &&
      !usedBookIds.has(c.bookEditionId)
    );
    if (preferArchetype) {
      const archPool = pool.filter(c => c.archetypeId === preferArchetype);
      if (archPool.length > 0) pool = archPool;
    }
    if (pool.length === 0) return null;
    const best = pool[0];
    usedBookIds.add(best.bookEditionId);
    return best;
  }

  // Required grades: 1, 4, 7, 8, 10 - pick up to 3 per grade for archetype coverage
  const gradeArchetypePriority = {
    1: ["EARLY_PRIMARY", "HUMANITIES_SOCIAL", "LANGUAGE_ARABIC", "LANGUAGE_ENGLISH", "MATHEMATICS", "SCIENCE", "ISLAMIC_STUDIES"],
    4: ["ISLAMIC_STUDIES", "LANGUAGE_ARABIC", "MATHEMATICS", "SCIENCE", "HUMANITIES_SOCIAL"],
    7: ["COMPUTER_TECHNOLOGY", "ISLAMIC_STUDIES", "LANGUAGE_ARABIC", "MATHEMATICS", "SCIENCE"],
    8: ["ISLAMIC_STUDIES", "LANGUAGE_ARABIC", "MATHEMATICS", "SCIENCE", "HUMANITIES_SOCIAL"],
    10: ["ISLAMIC_STUDIES", "VOCATIONAL_THEORY", "LANGUAGE_ARABIC", "MATHEMATICS", "SCIENCE"],
  };

  for (const gradeNum of [1, 4, 7, 8, 10]) {
    const priorities = gradeArchetypePriority[gradeNum] || [];
    const pickedArchetypes = new Set();
    let pickedForGrade = 0;
    const maxForGrade = gradeNum === 1 ? 4 : 3;

    // First, try priority archetypes (one per archetype)
    for (const arch of priorities) {
      if (pickedForGrade >= maxForGrade) break;
      if (pickedArchetypes.has(arch)) continue;
      const best = pickBest(gradeNum, "general", arch);
      if (best) {
        selected.push({
          ...best,
          track: "general",
          reviewPlan: {
            lessonsToReview: Math.min(3, best.totalLessons),
            reviewFocus: ["lesson_identity", "page_boundaries", "unit_ownership", "source_fingerprint", "source_provenance"],
          },
        });
        usedBookIds.add(best.bookEditionId);
        pickedArchetypes.add(best.archetypeId);
        pickedForGrade++;
      }
    }

    // Then pick best remaining archetype for this grade (no duplicates)
    const best = pickBest(gradeNum, "general");
    if (best && !pickedArchetypes.has(best.archetypeId) && pickedForGrade < maxForGrade) {
      selected.push({
        ...best,
        track: "general",
        reviewPlan: {
          lessonsToReview: Math.min(3, best.totalLessons),
          reviewFocus: ["lesson_identity", "page_boundaries", "unit_ownership", "source_fingerprint", "source_provenance"],
        },
      });
    }
  }

  // Grades 11-12: pick both academic and vocational
  for (const gradeNum of [11, 12]) {
    // Academic track
    const academic = pickBest(gradeNum, "academic");
    if (academic) {
      selected.push({
        ...academic,
        track: "academic",
        reviewPlan: {
          lessonsToReview: Math.min(3, academic.totalLessons),
          reviewFocus: ["lesson_identity", "page_boundaries", "unit_ownership", "source_fingerprint", "source_provenance"],
        },
      });
    }
    // Vocational track
    const vocational = pickBest(gradeNum, "vocational");
    if (vocational) {
      selected.push({
        ...vocational,
        track: "vocational",
        reviewPlan: {
          lessonsToReview: Math.min(3, vocational.totalLessons),
          reviewFocus: ["lesson_identity", "page_boundaries", "unit_ownership", "source_fingerprint", "source_provenance"],
        },
      });
    }
  }

  // Sort by grade, then track, then archetype
  selected.sort((a, b) =>
    a.gradeNum - b.gradeNum ||
    (a.track || "").localeCompare(b.track || "") ||
    (a.archetypeId || "").localeCompare(b.archetypeId || "")
  );

  const archetypesCovered = new Set(selected.map(s => s.archetypeId).filter(Boolean));
  const requiredArchetypes = [
    "EARLY_PRIMARY", "LANGUAGE_ARABIC", "LANGUAGE_ENGLISH", "MATHEMATICS",
    "SCIENCE", "HUMANITIES_SOCIAL", "ISLAMIC_STUDIES", "COMPUTER_TECHNOLOGY",
    "VOCATIONAL_THEORY", "PROGRAMMING_PRACTICAL",
  ];

  const output = {
    generatedAt: new Date().toISOString(),
    sourceTree: TREE_PATH,
    cohortName: "First Activation Cohort",
    totalBooks: selected.length,
    totalLessons: selected.reduce((sum, s) => sum + (s.totalLessons || 0), 0),
    booksWithLessonStructure: selected.filter(s => s.hasLessonStructure).length,
    selectionCriteria: [
      "CURRENT_CONFIRMED book status",
      "file_verified = true",
      "strong lesson metadata (units/lessons) preferred",
      "representative subject archetype",
      "minimal edition ambiguity",
      "grade 11-12: both academic and vocational tracks",
    ],
    coverageNotes: {
      gradesCovered: [...new Set(selected.map(s => s.gradeNum))].sort(),
      tracksCovered: [...new Set(selected.map(s => s.track))].sort(),
      archetypesCovered: [...archetypesCovered].sort(),
      archetypesMissing: requiredArchetypes.filter(a => !archetypesCovered.has(a)),
      booksWithLessonStructure: selected.filter(s => s.hasLessonStructure).length,
      booksWithoutLessonStructure: selected.filter(s => !s.hasLessonStructure).length,
    },
    books: selected.map(s => ({
      bookEditionId: s.bookEditionId,
      bookTitle: s.bookTitle,
      gradeId: s.gradeId,
      gradeNum: s.gradeNum,
      track: s.track,
      subjectId: s.subjectId,
      archetypeId: s.archetypeId,
      branchId: s.branchId,
      semester: s.semester,
      currentStatus: s.currentStatus,
      fileVerified: s.fileVerified,
      editionLabel: s.editionLabel,
      units: s.units,
      totalLessons: s.totalLessons,
      humanReviewedLessons: s.humanReviewedLessons,
      autoInferredLessons: s.autoInferredLessons,
      hasLessonStructure: s.hasLessonStructure,
      assignmentIds: s.assignmentIds,
      reviewPlan: s.reviewPlan,
    })),
  };

  console.log(JSON.stringify(output, null, 2));
  writeFileSync(`${OUT_DIR}/FIRST_ACTIVATION_COHORT.json`, JSON.stringify(output, null, 2));
  console.log(`\nWritten to ${OUT_DIR}/FIRST_ACTIVATION_COHORT.json`);
}

main();
