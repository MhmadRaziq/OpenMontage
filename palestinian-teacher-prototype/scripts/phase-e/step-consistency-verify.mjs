#!/usr/bin/env node
/**
 * Phase E Data-Integrity Consistency Verification
 *
 * Verifies all manifests are consistent with each other:
 * 1. Book totals reconcile
 * 2. Lesson totals reconcile
 * 3. HUMAN_REVIEWED requires audit record
 * 4. Invalid lesson cannot be human-reviewed
 * 5. One lesson has one review state
 * 7: State counts match distribution
 * 8: Total lessons = sum of all states
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const OUT_DIR = "reference/production/curriculum-structure";

const REVIEW_STATES = {
  HUMAN_REVIEWED: "HUMAN_REVIEWED",
  AUTO_INFERRED_HIGH_CONFIDENCE: "AUTO_INFERRED_HIGH_CONFIDENCE",
  AUTO_INFERRED_MEDIUM_CONFIDENCE: "AUTO_INFERRED_MEDIUM_CONFIDENCE",
  AUTO_INFERRED_LOW_CONFIDENCE: "AUTO_INFERRED_LOW_CONFIDENCE",
  INVALID: "INVALID",
  MISSING: "MISSING",
};

const errors = [];

const bookManifest = JSON.parse(readFileSync(join(OUT_DIR, "BOOK_STRUCTURE_STATUS.json"), "utf-8"));
const lessonManifest = JSON.parse(readFileSync(join(OUT_DIR, "LESSON_STRUCTURE_STATUS.json"), "utf-8"));
const confidenceManifest = JSON.parse(readFileSync(join(OUT_DIR, "STRUCTURE_CONFIDENCE.json"), "utf-8"));
const reviewQueueManifest = JSON.parse(readFileSync(join(OUT_DIR, "STRUCTURE_REVIEW_QUEUE.json"), "utf-8"));
const blockersManifest = JSON.parse(readFileSync(join(OUT_DIR, "STRUCTURE_BLOCKERS.json"), "utf-8"));
const cohortManifest = JSON.parse(readFileSync(join(OUT_DIR, "STRUCTURE_COHORT_PROGRESS.json"), "utf-8"));
const activationManifest = JSON.parse(readFileSync(join(OUT_DIR, "UPDATED_ACTIVATION_SUMMARY.json"), "utf-8"));

console.log("=== PHASE E DATA-INTEGRITY VERIFICATION ===");
console.log("");

// Assertion 1: Book totals reconcile
const bookCountFromManifest = bookManifest.totalBooks;
const bookCountFromEntries = bookManifest.books.length;
if (bookCountFromManifest !== bookCountFromEntries) {
  errors.push(`Book count mismatch: totalBooks=${bookCountFromManifest}, entries=${bookCountFromEntries}`);
} else {
  console.log(`✓ Book totals reconcile: ${bookCountFromManifest} books`);
}

// Assertion 2: Lesson totals reconcile
const lessonCountFromManifest = lessonManifest.totalLessons;
const lessonCountFromEntries = lessonManifest.lessons.length;
if (lessonCountFromManifest !== lessonCountFromEntries) {
  errors.push(`Lesson count mismatch: totalLessons=${lessonCountFromManifest}, entries=${lessonCountFromEntries}`);
} else {
  console.log(`✓ Lesson totals reconcile: ${lessonCountFromManifest} lessons`);
}

// Assertion 3: HUMAN_REVIEWED requires audit record
const humanReviewedWithoutAudit = lessonManifest.lessons.filter(
  (l) => l.humanReviewed && !l.auditRecord
);
if (humanReviewedWithoutAudit.length > 0) {
  errors.push(`${humanReviewedWithoutAudit.length} lessons marked HUMAN_REVIEWED without audit record`);
} else {
  console.log(`✓ HUMAN_REVIEWED requires audit record: ${humanReviewedWithoutAudit.length} violations`);
}

// Assertion 4: Invalid lesson cannot be human-reviewed
const invalidReviewed = lessonManifest.lessons.filter(
  (l) => l.state === "INVALID" && l.humanReviewed
);
if (invalidReviewed.length > 0) {
  errors.push(`${invalidReviewed.length} invalid lessons marked as human-reviewed`);
} else {
  console.log(`✓ Invalid lesson cannot be human-reviewed: 0 violations`);
}

// Assertion 5: One lesson has one review state
const lessonIds = lessonManifest.lessons.map((l) => l.lessonId);
const uniqueLessonIds = new Set(lessonIds);
if (lessonIds.length !== uniqueLessonIds.size) {
  errors.push(`Duplicate lesson IDs: ${lessonIds.length - uniqueLessonIds.size} duplicates`);
} else {
  console.log(`✓ One lesson has one review state: ${lessonIds.length} unique lessons`);
}

// Assertion 7: State counts match distribution
const stateCounts = {};
for (const l of lessonManifest.lessons) {
  stateCounts[l.confidence] = (stateCounts[l.confidence] || 0) + 1;
}

const distribution = confidenceManifest.distribution;
const stateMap = {
  HUMAN_REVIEWED: "HUMAN_REVIEWED",
  AUTO_INFERRED_HIGH_CONFIDENCE: "AUTO_INFERRED_HIGH_CONFIDENCE",
  AUTO_INFERRED_MEDIUM_CONFIDENCE: "AUTO_INFERRED_MEDIUM_CONFIDENCE",
  AUTO_INFERRED_LOW_CONFIDENCE: "AUTO_INFERRED_LOW_CONFIDENCE",
  INVALID: "INVALID",
  MISSING: "MISSING",
};

let stateErrors = 0;
for (const [stateKey, distributionKey] of Object.entries(stateMap)) {
  const actual = stateCounts[stateKey] || 0;
  const expected = distribution[distributionKey] || 0;
  if (actual !== expected) {
    errors.push(`State count mismatch: ${stateKey}=${actual} (actual), ${distributionKey}=${expected} (distribution)`);
    stateErrors++;
  }
}
if (stateErrors === 0) {
  console.log(`✓ State counts match distribution: all ${Object.keys(stateMap).length} states match`);
}

// Assertion 8: Total lessons = sum of all states
const totalFromStates = Object.values(stateCounts).reduce((a, b) => a + b, 0);
if (totalFromStates !== lessonManifest.totalLessons) {
  errors.push(`Total from states (${totalFromStates}) !== total lessons (${lessonManifest.totalLessons})`);
} else {
  console.log(`✓ Total lessons = sum of all states: ${totalFromStates}`);
}

// Assertion 9: HUMAN_REVIEWED count matches distribution
const actualHumanReviewed = stateCounts[REVIEW_STATES.HUMAN_REVIEWED] || 0;
const expectedHumanReviewed = distribution.HUMAN_REVIEWED || 0;
if (actualHumanReviewed !== expectedHumanReviewed) {
  errors.push(`Human reviewed count mismatch: actual=${actualHumanReviewed}, distribution=${expectedHumanReviewed}`);
} else {
  console.log(`✓ HUMAN_REVIEWED count matches distribution: ${actualHumanReviewed}`);
}

// Assertion 10: Auto-inferred counts match
const actualHigh = stateCounts["AUTO_INFERRED_HIGH_CONFIDENCE"] || 0;
const expectedHigh = distribution["AUTO_INFERRED_HIGH_CONFIDENCE"] || 0;
const actualMed = stateCounts["AUTO_INFERRED_MEDIUM_CONFIDENCE"] || 0;
const expectedMed = distribution["AUTO_INFERRED_MEDIUM_CONFIDENCE"] || 0;
const actualLow = stateCounts["AUTO_INFERRED_LOW_CONFIDENCE"] || 0;
const expectedLow = distribution["AUTO_INFERRED_LOW_CONFIDENCE"] || 0;

if (actualHigh !== expectedHigh) {
  errors.push(`Auto HIGH count mismatch: actual=${actualHigh}, distribution=${expectedHigh}`);
} else {
  console.log(`✓ Auto HIGH count matches distribution: ${actualHigh}`);
}
if (actualMed !== expectedMed) {
  errors.push(`Auto MED count mismatch: actual=${actualMed}, distribution=${expectedMed}`);
} else {
  console.log(`✓ Auto MED count matches distribution: ${actualMed}`);
}
if (actualLow !== expectedLow) {
  errors.push(`Auto LOW count mismatch: actual=${actualLow}, distribution=${expectedLow}`);
} else {
  console.log(`✓ Auto LOW count matches distribution: ${actualLow}`);
}

// Assertion 11: Activation manifest matches lesson manifest
const activationHumanReviewed = activationManifest.totals.humanReviewedLessons;
if (activationHumanReviewed !== lessonManifest.humanReviewedLessons) {
  errors.push(`Activation manifest humanReviewedLessons (${activationHumanReviewed}) !== lesson manifest humanReviewedLessons (${lessonManifest.humanReviewedLessons})`);
} else {
  console.log(`✓ Activation manifest humanReviewedLessons matches lesson manifest: ${activationHumanReviewed}`);
}

// Assertion 12: Books with usable structure = books with at least 1 HUMAN_REVIEWED lesson
const booksWithHumanReviewed = new Set(
  lessonManifest.lessons.filter((l) => l.humanReviewed).map((l) => l.bookId)
).size;
if (bookManifest.booksWithUsableStructure !== booksWithHumanReviewed) {
  errors.push(`Books with usable structure (${bookManifest.booksWithUsableStructure}) !== books with human-reviewed lessons (${booksWithHumanReviewed})`);
} else {
  console.log(`✓ Books with usable structure matches human-reviewed books: ${booksWithHumanReviewed}`);
}

// Summary
console.log("");
if (errors.length === 0) {
  console.log("=== ALL CONSISTENCY ASSERTIONS PASSED ===");
} else {
  console.log(`=== ${errors.length} CONSISTENCY ERRORS FOUND ===`);
  for (const e of errors) {
    console.log(`  - ${e}`);
  }
}