#!/usr/bin/env node
/**
 * Phase E Steps 3-5: Batch books by confidence and prioritize high-value books.
 *
 * Classifies books into:
 *   AUTO_READY_FOR_REVIEW: Most lessons inferred with high confidence
 *   PARTIAL_REVIEW_NEEDED: Some lessons uncertain
 *   MANUAL_STRUCTURE_REQUIRED: Inference unreliable
 *   BLOCKED_SOURCE: Source insufficient or corrupted
 *
 * Prioritizes by:
 *   1. Teacher demand (common subjects)
 *   2. CURRENT_CONFIRMED source
 *   3. Clean PDFs (file_verified)
 *   4. High-confidence inference
 *   5. Grades 1-12 representation
 *
 * Output: reference/production/curriculum-structure/STRUCTURE_BATCH_CLASSIFICATION.json
 *
 * Zero provider calls — read-only classification only.
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const INFERRED_PATH = "reference/production/curriculum-structure/INFERRED_STRUCTURE.json";
const OUT_DIR = "reference/production/curriculum-structure";

// ── Subject priority (common/teacher-demand subjects) ──
const SUBJECT_PRIORITY = {
  "arabic": 10,
  "mathematics": 10,
  "science": 10,
  "english": 9,
  "islamic": 9,
  "social_studies": 8,
  "technology": 8,
  "vocational": 7,
  "practical_training": 7,
  "christian": 6,
  "biology": 8,
  "physics": 8,
  "chemistry": 8,
  "general_science": 8,
};

// ── Main ──
function main() {
  const inferred = JSON.parse(readFileSync(INFERRED_PATH, "utf-8"));
  const books = inferred.books;

  mkdirSync(OUT_DIR, { recursive: true });

  const classified = [];

  for (const book of books) {
    const { bookId, grade, bookTitle, currentStatus, fileVerified,
            totalPages, unitCount, lessonCount, confidenceDistribution,
            invalidBoundariesCount } = book;

    const { HIGH_CONFIDENCE = 0, MEDIUM_CONFIDENCE = 0, LOW_CONFIDENCE = 0, UNRESOLVED = 0 } = confidenceDistribution;
    const totalLessons = HIGH_CONFIDENCE + MEDIUM_CONFIDENCE + LOW_CONFIDENCE + UNRESOLVED;

    // Determine batch category
    let batchCategory;
    let batchReason;

    if (currentStatus !== "CURRENT_CONFIRMED" || !fileVerified) {
      batchCategory = "BLOCKED_SOURCE";
      batchReason = `Source not confirmed/verified: status=${currentStatus}, fileVerified=${fileVerified}`;
    } else if (lessonCount === 0) {
      batchCategory = "MANUAL_STRUCTURE_REQUIRED";
      batchReason = "No lessons inferred from extracted pages";
    } else {
      const highPct = totalLessons > 0 ? HIGH_CONFIDENCE / totalLessons : 0;
      const medPct = totalLessons > 0 ? MEDIUM_CONFIDENCE / totalLessons : 0;
      const lowPct = totalLessons > 0 ? LOW_CONFIDENCE / totalLessons : 0;

      if (highPct >= 0.7 && LOW_CONFIDENCE === 0 && UNRESOLVED === 0) {
        batchCategory = "AUTO_READY_FOR_REVIEW";
        batchReason = "Most lessons high confidence, no low/unresolved";
      } else if (highPct >= 0.4 || (HIGH_CONFIDENCE + MEDIUM_CONFIDENCE) > LOW_CONFIDENCE) {
        batchCategory = "PARTIAL_REVIEW_NEEDED";
        batchReason = "Some lessons high/medium confidence, some need review";
      } else {
        batchCategory = "MANUAL_STRUCTURE_REQUIRED";
        batchReason = "Inference unreliable, mostly low confidence";
      }
    }

    // Compute priority score (0-100)
    let priorityScore = 0;

    // Factor 1: CURRENT_CONFIRMED source (20 points)
    if (currentStatus === "CURRENT_CONFIRMED") priorityScore += 20;

    // Factor 2: File verified (15 points)
    if (fileVerified) priorityScore += 15;

    // Factor 3: Subject priority (25 points)
    // Extract subject from book title or use a mapping
    const subjectKey = extractSubjectKey(bookTitle, grade);
    const subjectPriority = SUBJECT_PRIORITY[subjectKey] || 5;
    priorityScore += Math.min(subjectPriority, 10) * 2.5;

    // Factor 4: High-confidence inference (25 points)
    if (totalLessons > 0) {
      const highConfPct = HIGH_CONFIDENCE / totalLessons;
      priorityScore += highConfPct * 25;
    }

    // Factor 5: Grade level bonus (15 points) - prioritize Grades 1-4 and 11-12
    const g = parseInt(grade);
    if (g >= 1 && g <= 4) priorityScore += 15;
    else if (g >= 11 && g <= 12) priorityScore += 10;
    else if (g >= 5 && g <= 10) priorityScore += 5;

    priorityScore = Math.min(100, Math.round(priorityScore));

    classified.push({
      bookId,
      grade,
      bookTitle,
      currentStatus,
      fileVerified,
      batchCategory,
      batchReason,
      priorityScore,
      lessonCount,
      unitCount,
      totalPages,
      confidenceDistribution,
      invalidBoundariesCount,
      highConfidenceLessons: HIGH_CONFIDENCE,
      mediumConfidenceLessons: MEDIUM_CONFIDENCE,
      lowConfidenceLessons: LOW_CONFIDENCE,
      unresolvedLessons: UNRESOLVED,
      subjectKey,
      subjectPriority,
    });
  }

  // Sort by priority score (descending), then by grade
  classified.sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
    return a.grade - b.grade;
  });

  // Count by batch category
  const batchCounts = {};
  for (const c of classified) {
    batchCounts[c.batchCategory] = (batchCounts[c.batchCategory] || 0) + 1;
  }

  // Count by grade
  const gradeCounts = {};
  for (const c of classified) {
    gradeCounts[c.grade] = (gradeCounts[c.grade] || 0) + 1;
  }

  const output = {
    generatedAt: new Date().toISOString(),
    sourceFile: INFERRED_PATH,
    totals: {
      booksClassified: classified.length,
      ...batchCounts,
    },
    batchCategories: {
      AUTO_READY_FOR_REVIEW: {
        description: "Most lessons inferred with high confidence. Ready for operator review.",
        books: classified.filter(c => c.batchCategory === "AUTO_READY_FOR_REVIEW").length,
      },
      PARTIAL_REVIEW_NEEDED: {
        description: "Some lessons uncertain. Requires targeted operator review.",
        books: classified.filter(c => c.batchCategory === "PARTIAL_REVIEW_NEEDED").length,
      },
      MANUAL_STRUCTURE_REQUIRED: {
        description: "Inference unreliable. Requires manual structure extraction.",
        books: classified.filter(c => c.batchCategory === "MANUAL_STRUCTURE_REQUIRED").length,
      },
      BLOCKED_SOURCE: {
        description: "Source insufficient or corrupted. Cannot infer structure.",
        books: classified.filter(c => c.batchCategory === "BLOCKED_SOURCE").length,
      },
    },
    priorityDistribution: {
      high: classified.filter(c => c.priorityScore >= 75).length,
      medium: classified.filter(c => c.priorityScore >= 50 && c.priorityScore < 75).length,
      low: classified.filter(c => c.priorityScore < 50).length,
    },
    gradeCounts,
    books: classified,
  };

  writeFileSync(join(OUT_DIR, "STRUCTURE_BATCH_CLASSIFICATION.json"), JSON.stringify(output, null, 2));

  console.log("=== BATCH CLASSIFICATION ===");
  console.log("Books classified:", classified.length);
  console.log("");
  console.log("By batch category:");
  for (const [cat, count] of Object.entries(batchCounts)) {
    console.log(`  ${cat}: ${count}`);
  }
  console.log("");
  console.log("By priority:");
  console.log(`  High (75-100): ${output.priorityDistribution.high}`);
  console.log(`  Medium (50-74): ${output.priorityDistribution.medium}`);
  console.log(`  Low (0-49): ${output.priorityDistribution.low}`);
  console.log("");
  console.log("By grade:");
  for (const g of Object.keys(gradeCounts).sort((a, b) => a - b)) {
    console.log(`  Grade ${g}: ${gradeCounts[g]} books`);
  }
  console.log("");
  console.log("Written to:", join(OUT_DIR, "STRUCTURE_BATCH_CLASSIFICATION.json"));
}

function extractSubjectKey(bookTitle, grade) {
  const title = bookTitle.toLowerCase();
  // Arabic subject keywords
  if (title.includes("اللغة العربية") || title.includes("لغتنا")) return "arabic";
  if (title.includes("اللغة الإنجليزية")) return "english";
  if (title.includes("الرياضيات")) return "mathematics";
  if (title.includes("العلوم والحياة") || title.includes("العلوم") || title.includes("الفيزياء") || title.includes("الكيمياء") || title.includes("الأحياء")) return "science";
  if (title.includes("التربية الإسلامية")) return "islamic";
  if (title.includes("الدراسات الاجتماعية")) return "social_studies";
  if (title.includes("التكنولوجيا")) return "technology";
  if (title.includes("التربية المهنية")) return "vocational";
  if (title.includes("التدريب العملي")) return "practical_training";
  if (title.includes("التربية المسيحية")) return "christian";
  if (title.includes("البيولوجيا") || title.includes("الأحياء")) return "biology";
  return "other";
}

main();
