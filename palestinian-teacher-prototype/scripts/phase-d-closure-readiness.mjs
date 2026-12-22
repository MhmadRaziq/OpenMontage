#!/usr/bin/env node
/**
 * Phase D Closure Step 3: Produce real readiness states.
 *
 * After lesson review, recompute:
 *   READY_NO_PROVIDER   — source human-reviewed, pack validatable without provider
 *   READY_ON_DEMAND     — source human-reviewed, pack prep on first teacher request (1 Terra call)
 *   NEEDS_REVIEW        — source not human-reviewed, human review required first
 *   BLOCKED             — no source available
 *
 * Target: at least one READY_ON_DEMAND lesson in each of the 4 books.
 *
 * Zero provider calls — readiness classification only.
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";

const TREE_PATH = "curriculum-final/TEACHER-LIBRARY-TREE.json";
const OVERLAY_PATH = "reference/production/curriculum-activation/LESSON_REVIEW_OVERLAY.json";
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
  const overlay = JSON.parse(readFileSync(OVERLAY_PATH, "utf-8"));

  mkdirSync(OUT_DIR, { recursive: true });

  // Build a map of lessonId -> review state from overlay
  const lessonReviewMap = new Map();
  for (const r of overlay.reviewedLessons) {
    lessonReviewMap.set(r.lessonId, r.reviewState);
  }

  // Classify every lesson across all books
  const lessonReadiness = [];
  const bookReadiness = {};

  for (const [bookEditionId, book] of Object.entries(tree.books)) {
    const units = book.units || [];
    if (units.length === 0) continue;

    let totalLessons = 0;
    let readyOnDemand = 0;
    let needsReview = 0;
    let readyNoProvider = 0;
    let blocked = 0;

    for (const unit of units) {
      for (const lesson of unit.lessons || []) {
        totalLessons++;
        const reviewState = lessonReviewMap.get(lesson.id) || lesson.review || "AUTO_EXTRACTED";
        const hasSource = lesson.hasSource === true;
        const pageValid = lesson.pageStart != null && lesson.pageEnd != null && lesson.pageEnd >= lesson.pageStart;

        let readiness;
        let reason;

        if (reviewState === "HUMAN_REVIEWED") {
          if (pageValid && hasSource) {
            readiness = "READY_NO_PROVIDER";
            reason = "Source human-reviewed with extracted text; pack validatable without provider";
            readyNoProvider++;
          } else if (pageValid) {
            readiness = "READY_ON_DEMAND";
            reason = "Source human-reviewed (page ranges verified); pack preparation on first teacher request";
            readyOnDemand++;
          } else {
            readiness = "NEEDS_REVIEW";
            reason = "Human-reviewed but invalid page boundaries; re-review required";
            needsReview++;
          }
        } else {
          // AUTO_EXTRACTED or NEEDS_REVIEW
          readiness = "NEEDS_REVIEW";
          reason = "Source not human-reviewed; human review required before pack preparation";
          needsReview++;
        }

        lessonReadiness.push({
          lessonId: lesson.id,
          bookEditionId,
          bookTitle: book.title,
          gradeId: book.grade,
          unitId: unit.id,
          unitTitle: unit.title,
          lessonTitle: lesson.title,
          pageStart: lesson.pageStart,
          pageEnd: lesson.pageEnd,
          reviewState,
          readiness,
          hasSource,
          pageBoundsValid: pageValid,
          reason,
          sourceFingerprint: reviewState === "HUMAN_REVIEWED" && lessonReviewMap.get(lesson.id)
            ? overlay.reviewedLessons.find(r => r.lessonId === lesson.id)?.sourceFingerprint
            : undefined,
        });
      }
    }

    // Book-level readiness
    const hasAnyReadyOnDemand = readyOnDemand > 0;
    const hasAnyReadyNoProvider = readyNoProvider > 0;

    bookReadiness[bookEditionId] = {
      bookEditionId,
      bookTitle: book.title,
      grade: book.grade,
      totalLessons,
      readyNoProvider,
      readyOnDemand,
      needsReview,
      blocked,
      hasAnyReadyOnDemand,
      hasAnyReadyNoProvider,
      meetsTarget: hasAnyReadyOnDemand || hasAnyReadyNoProvider,
    };
  }

  // Summary
  const summary = {
    totalLessons: lessonReadiness.length,
    readyNoProvider: lessonReadiness.filter(l => l.readiness === "READY_NO_PROVIDER").length,
    readyOnDemand: lessonReadiness.filter(l => l.readiness === "READY_ON_DEMAND").length,
    needsReview: lessonReadiness.filter(l => l.readiness === "NEEDS_REVIEW").length,
    blocked: lessonReadiness.filter(l => l.readiness === "BLOCKED").length,
    booksWithReadyOnDemand: Object.values(bookReadiness).filter(b => b.hasAnyReadyOnDemand).length,
    booksWithReadyNoProvider: Object.values(bookReadiness).filter(b => b.hasAnyReadyNoProvider).length,
    booksMeetingTarget: Object.values(bookReadiness).filter(b => b.meetsTarget).length,
  };

  // Check the 4 target books
  const targetBooks = [
    "ps-edition-c7c61c84958a9f0b9570",  // Grade 1 EARLY_PRIMARY
    "ps-edition-ce16a04cb0d45feb1c93",   // Grade 7 COMPUTER_TECHNOLOGY
    "ps-edition-20879716e7aa609dfa5b",   // Grade 10 ISLAMIC_STUDIES
    "ps-edition-5bc009103a9edbb96b7a",   // Grade 12 SCIENCE
  ];

  const targetBookStatus = targetBooks.map(bid => {
    const br = bookReadiness[bid];
    if (!br) return { bookEditionId: bid, error: "Book not found" };
    return {
      bookEditionId: bid,
      bookTitle: br.bookTitle,
      grade: br.grade,
      totalLessons: br.totalLessons,
      readyOnDemand: br.readyOnDemand,
      readyNoProvider: br.readyNoProvider,
      needsReview: br.needsReview,
      meetsTarget: br.meetsTarget,
      blocker: br.meetsTarget ? null : "No READY_ON_DEMAND lesson - book needs replacement",
    };
  });

  const output = {
    generatedAt: new Date().toISOString(),
    sourceTree: TREE_PATH,
    summary,
    lessonReadiness,
    bookReadiness,
    targetBookStatus,
  };

  console.log(JSON.stringify(output, null, 2));

  writeFileSync(`${OUT_DIR}/LESSON_READINESS.json`, JSON.stringify(output, null, 2));
  console.log(`\nWritten to ${OUT_DIR}/LESSON_READINESS.json`);
  console.log(`\nTarget books readiness:`);
  for (const t of targetBookStatus) {
    console.log(`  ${t.bookEditionId.substring(0, 16)}... | grade ${t.grade} | READY_ON_DEMAND: ${t.readyOnDemand} | READY_NO_PROVIDER: ${t.readyNoProvider} | NEEDS_REVIEW: ${t.needsReview} | meetsTarget: ${t.meetsTarget}`);
    if (t.blocker) console.log(`    BLOCKER: ${t.blocker}`);
  }
}

main();
