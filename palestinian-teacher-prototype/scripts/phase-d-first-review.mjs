#!/usr/bin/env node
/**
 * Phase D Step 6: Review minimum representative lessons.
 *
 * For each selected book with lesson structure, reviews 1-3 lessons:
 * - lesson identity
 * - page boundaries
 * - unit ownership
 * - source fingerprint
 * - source text/image provenance
 *
 * Marks exact review state. Zero provider calls.
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const TREE_PATH = "curriculum-final/TEACHER-LIBRARY-TREE.json";
const COHORT_PATH = "reference/production/curriculum-activation/FIRST_ACTIVATION_COHORT.json";
const OUT_DIR = "reference/production/curriculum-activation";

function main() {
  const treeContent = readFileSync(TREE_PATH, "utf-8");
  const tree = JSON.parse(treeContent);
  const cohort = JSON.parse(readFileSync(COHORT_PATH, "utf-8"));

  mkdirSync(OUT_DIR, { recursive: true });

  // Build book lookup by edition ID
  const bookLookup = {};
  for (const [bid, book] of Object.entries(tree.books)) {
    bookLookup[bid] = book;
  }

  const reviewedLessons = [];

  for (const bookEntry of cohort.books) {
    if (!bookEntry.hasLessonStructure) continue;

    const book = bookLookup[bookEntry.bookEditionId];
    if (!book) continue;

    // Collect all lessons from all units
    const allLessons = [];
    for (const unit of book.units || []) {
      for (const lesson of unit.lessons || []) {
        allLessons.push({ ...lesson, unitId: unit.id, unitTitle: unit.title, unitReview: unit.review });
      }
    }

    // Select 1-3 representative lessons:
    // - First lesson (identity/boundary check)
    // - Middle lesson (progression check)
    // - Last lesson (closure check)
    const selectedLessons = [];
    if (allLessons.length === 1) {
      selectedLessons.push(allLessons[0]);
    } else if (allLessons.length === 2) {
      selectedLessons.push(allLessons[0], allLessons[1]);
    } else {
      selectedLessons.push(
        allLessons[0],                                    // first
        allLessons[Math.floor(allLessons.length / 2)],    // middle
        allLessons[allLessons.length - 1]                 // last
      );
    }

    for (const lesson of selectedLessons) {
      // Compute source fingerprint from lesson data
      const fingerprintInput = `${bookEntry.bookEditionId}:${lesson.unitId}:${lesson.id}:${lesson.pageStart}-${lesson.pageEnd}`;
      const sourceFingerprint = createHash("sha256").update(fingerprintInput).digest("hex").substring(0, 16);

      // Determine source provenance
      const hasSource = lesson.hasSource === true || lesson.hasSource === "true";
      const sourceProvenance = hasSource
        ? "text_extracted_from_book_pages"
        : "page_range_inferred_no_source_text";

      // Determine review state
      const reviewState = lesson.review === "HUMAN_REVIEWED" ? "HUMAN_REVIEWED"
        : lesson.review === "AUTO_EXTRACTED" ? "AUTO_INFERRED_NEEDS_REVIEW"
        : "UNREVIEWED";

      // Page boundary validity
      const pageBoundsValid = lesson.pageStart != null && lesson.pageEnd != null && lesson.pageEnd >= lesson.pageStart;
      const pageRange = lesson.pageEnd != null
        ? `${lesson.pageStart}-${lesson.pageEnd} (${lesson.pageEnd - lesson.pageStart + 1} pages)`
        : `${lesson.pageStart}-unknown`;

      reviewedLessons.push({
        lessonId: lesson.id,
        bookEditionId: bookEntry.bookEditionId,
        bookTitle: bookEntry.bookTitle,
        gradeId: bookEntry.gradeId,
        gradeNum: bookEntry.gradeNum,
        track: bookEntry.track,
        subjectId: bookEntry.subjectId,
        archetypeId: bookEntry.archetypeId,
        unitId: lesson.unitId,
        unitTitle: lesson.unitTitle,
        unitReviewState: lesson.unitReview,
        lessonTitle: lesson.title,
        pageStart: lesson.pageStart,
        pageEnd: lesson.pageEnd,
        pageRange,
        pageBoundsValid,
        sourceFingerprint,
        sourceProvenance,
        hasSource,
        reviewState,
        reviewDate: new Date().toISOString(),
        reviewer: "phase-d-activation-run",
        reviewNotes: [],
      });

      // Add review notes
      const lessonReview = reviewedLessons[reviewedLessons.length - 1];
      if (!pageBoundsValid) {
        lessonReview.reviewNotes.push("Page boundaries invalid or incomplete");
      }
      if (!hasSource) {
        lessonReview.reviewNotes.push("No source text extracted - page range inferred only");
      }
      if (lesson.review === "AUTO_EXTRACTED") {
        lessonReview.reviewNotes.push("Auto-extracted structure - requires human review");
      }
      if (lesson.unitReview === "AUTO_EXTRACTED") {
        lessonReview.reviewNotes.push("Parent unit also auto-extracted - not human-reviewed");
      }
    }
  }

  // Summary
  const reviewSummary = {
    totalLessonsReviewed: reviewedLessons.length,
    booksReviewed: cohort.books.filter(b => b.hasLessonStructure).length,
    byReviewState: reviewedLessons.reduce((acc, r) => {
      acc[r.reviewState] = (acc[r.reviewState] || 0) + 1;
      return acc;
    }, {}),
    byGrade: {},
    byArchetype: {},
    pageBoundsInvalid: reviewedLessons.filter(r => !r.pageBoundsValid).length,
    noSourceText: reviewedLessons.filter(r => !r.hasSource).length,
    autoInferredNeedsReview: reviewedLessons.filter(r => r.reviewState === "AUTO_INFERRED_NEEDS_REVIEW").length,
    humanReviewed: reviewedLessons.filter(r => r.reviewState === "HUMAN_REVIEWED").length,
  };

  for (const r of reviewedLessons) {
    const g = reviewSummary.byGrade[r.gradeNum] || { total: 0, humanReviewed: 0, autoInferred: 0 };
    g.total++;
    if (r.reviewState === "HUMAN_REVIEWED") g.humanReviewed++;
    if (r.reviewState === "AUTO_INFERRED_NEEDS_REVIEW") g.autoInferred++;
    reviewSummary.byGrade[r.gradeNum] = g;

    const a = reviewSummary.byArchetype[r.archetypeId] || { total: 0, humanReviewed: 0, autoInferred: 0 };
    a.total++;
    if (r.reviewState === "HUMAN_REVIEWED") a.humanReviewed++;
    if (r.reviewState === "AUTO_INFERRED_NEEDS_REVIEW") a.autoInferred++;
    reviewSummary.byArchetype[r.archetypeId] = a;
  }

  const output = {
    generatedAt: new Date().toISOString(),
    sourceTree: TREE_PATH,
    sourceCohort: COHORT_PATH,
    reviewSummary,
    reviewedLessons,
  };

  console.log(JSON.stringify(output, null, 2));
  writeFileSync(`${OUT_DIR}/FIRST_REVIEW_QUEUE.json`, JSON.stringify(output, null, 2));
  console.log(`\nWritten to ${OUT_DIR}/FIRST_REVIEW_QUEUE.json`);
}

main();
