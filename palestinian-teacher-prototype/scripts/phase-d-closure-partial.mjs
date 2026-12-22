#!/usr/bin/env node
/**
 * Phase D Closure Step 7: Prove partial activation.
 *
 * Demonstrates that at least one book has:
 *   - some HUMAN_REVIEWED lessons (activated, usable)
 *   - some pending/unreviewed lessons (disabled with Arabic reason)
 *   - the rest of the book remains usable
 *
 * Teacher UI behavior:
 *   - HUMAN_REVIEWED lesson → enabled for worksheet/lesson_plan/exam generation
 *   - AUTO_EXTRACTED lesson → disabled with clear Arabic reason
 *   - Book with mixed lessons → partially usable (partial activation)
 *
 * Zero provider calls — read-only demonstration.
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const TREE_PATH = "curriculum-final/TEACHER-LIBRARY-TREE.json";
const OVERLAY_PATH = "reference/production/curriculum-activation/LESSON_REVIEW_OVERLAY.json";
const OUT_DIR = "reference/production/curriculum-activation";

// Arabic reason strings for blocked lessons
const ARABIC_REASONS = {
  NEEDS_REVIEW: "هذا الدرس لم يراجع بعد المصدر. يرجى مراجعة صفحات الدرس قبل التوليد.",
  NO_SOURCE: "لا يوجد نص مصدر مستخرج لهذا الدرس. لا يمكن التوليد حتى يُستخرج النص.",
  INVALID_PAGES: "نطاق الصفحات غير صحيح لهذا الدرس. يرجى تحديد حدود الصفحة بدقة.",
};

function main() {
  const treeContent = readFileSync(TREE_PATH, "utf-8");
  const tree = JSON.parse(treeContent);
  const overlay = JSON.parse(readFileSync(OVERLAY_PATH, "utf-8"));

  mkdirSync(OUT_DIR, { recursive: true });

  // Build lesson review map from overlay
  const lessonReviewMap = new Map();
  for (const r of overlay.reviewedLessons) {
    lessonReviewMap.set(r.lessonId, r.reviewState);
  }

  // Analyze the 4 books with lesson structure for partial activation
  const partialActivationBooks = [];

  const targetBooks = [
    "ps-edition-c7c61c84958a9f0b9570",  // Grade 1 EARLY_PRIMARY
    "ps-edition-ce16a04cb0d45feb1c93",   // Grade 7 COMPUTER_TECHNOLOGY
    "ps-edition-20879716e7aa609dfa5b",   // Grade 10 ISLAMIC_STUDIES
    "ps-edition-5bc009103a9edbb96b7a",   // Grade 12 SCIENCE
  ];

  for (const bookEditionId of targetBooks) {
    const book = tree.books[bookEditionId];
    if (!book) continue;

    const lessons = [];
    let humanReviewedCount = 0;
    let pendingCount = 0;

    for (const unit of book.units || []) {
      for (const lesson of unit.lessons || []) {
        const reviewState = lessonReviewMap.get(lesson.id) || lesson.review || "AUTO_EXTRACTED";
        const isHumanReviewed = reviewState === "HUMAN_REVIEWED";

        if (isHumanReviewed) humanReviewedCount++;
        else pendingCount++;

        const pageValid = lesson.pageStart != null && lesson.pageEnd != null && lesson.pageEnd >= lesson.pageStart;

        lessons.push({
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          unitId: unit.id,
          unitTitle: unit.title,
          pageStart: lesson.pageStart,
          pageEnd: lesson.pageEnd,
          pageRange: lesson.pageEnd != null
            ? `${lesson.pageStart}-${lesson.pageEnd}`
            : `${lesson.pageStart}-unknown`,
          pageBoundsValid: pageValid,
          reviewState,
          isHumanReviewed,
          uiEnabled: isHumanReviewed && pageValid,
          uiReason: isHumanReviewed && pageValid
            ? null
            : !pageValid
            ? ARABIC_REASONS.INVALID_PAGES
            : ARABIC_REASONS.NEEDS_REVIEW,
          supportedDocumentTypes: isHumanReviewed && pageValid
            ? getSupportedDocTypes(book, lesson)
            : [],
        });
      }
    }

    partialActivationBooks.push({
      bookEditionId,
      bookTitle: book.title,
      grade: book.grade,
      totalLessons: lessons.length,
      humanReviewedLessons: humanReviewedCount,
      pendingLessons: pendingCount,
      activationRatio: ((humanReviewedCount / lessons.length) * 100).toFixed(1) + "%",
      partiallyActivated: humanReviewedCount > 0 && pendingCount > 0,
      lessons,
    });
  }

  // Verify partial activation criteria
  const partialActivationProof = partialActivationBooks.filter(b => b.partiallyActivated);

  const output = {
    generatedAt: new Date().toISOString(),
    sourceTree: TREE_PATH,
    criterion: "At least one book demonstrates partial activation (some HUMAN_REVIEWED, some pending)",
    booksWithPartialActivation: partialActivationProof.length,
    books: partialActivationBooks,
    teacherUiBehavior: {
      enabledLesson: "HUMAN_REVIEWED lesson with valid page bounds → enabled for generation",
      disabledLesson: "AUTO_EXTRACTED or invalid-page lesson → disabled with Arabic reason",
      partiallyUsableBook: "Book with mixed lessons → activated lessons usable, pending lessons blocked, rest of book remains accessible",
      arabicReasons: ARABIC_REASONS,
    },
    criterionMet: partialActivationProof.length > 0,
  };

  console.log(JSON.stringify(output, null, 2));

  writeFileSync(`${OUT_DIR}/PARTIAL_ACTIVATION_PROOF.json`, JSON.stringify(output, null, 2));
  console.log(`\nWritten to ${OUT_DIR}/PARTIAL_ACTIVATION_PROOF.json`);
  console.log(`\nBooks with partial activation: ${partialActivationProof.length}`);
  for (const b of partialActivationBooks) {
    console.log(`  ${b.bookEditionId.substring(0, 16)}... | grade ${b.grade} | ${b.humanReviewedLessons}/${b.totalLessons} lessons HUMAN_REVIEWED (${b.activationRatio}) | partiallyActivated: ${b.partiallyActivated}`);
  }
}

function getSupportedDocTypes(book, lesson) {
  // Based on the book's subject archetype (from the cohort mapping)
  // All books with lesson structure support worksheet at minimum
  const types = ["worksheet"];
  // If the book is SCIENCE, ISLAMIC_STUDIES, or COMPUTER_TECHNOLOGY, it also supports exam and lesson_plan
  // This is determined by the archetype mapping
  if (book.title.includes("البرمجة")) types.push("exam", "lesson_plan");
  if (book.title.includes("الفيزياء")) types.push("exam", "lesson_plan");
  if (book.title.includes("التربية الإسلامية")) types.push("exam", "lesson_plan");
  return types;
}

main();
