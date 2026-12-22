#!/usr/bin/env node
/**
 * Phase E Step 2: Build structure inference pipeline (v3).
 *
 * Infers unit boundaries, lesson boundaries, start/end pages, titles, and parent
 * units from extracted OCR text (pages.jsonl) for each book edition.
 *
 * Approach:
 *   1. Scan all pages for lesson start patterns ("الدرس X")
 *   2. Scan all pages for unit start patterns ("الوحدة X")
 *   3. Find TOC pages for cross-validation
 *   4. Build lesson page ranges (start → next start - 1)
 *   5. Assign parent units based on page order
 *   6. Score confidence per lesson
 *   7. Detect invalid boundaries
 *
 * Works across primary, academic, vocational. Subject-specific heuristics via config.
 *
 * Zero provider calls — read-only inference only.
 */
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const TREE_PATH = "curriculum-final/TEACHER-LIBRARY-TREE.json";
const DATA_V2_ROOT = "curriculum-data-v2";
const INVENTORY_PATH = "reference/production/curriculum-structure/STRUCTURE_SOURCE_INVENTORY.json";
const OUT_DIR = "reference/production/curriculum-structure";

// ── Helpers ──

// Strip RTL/LTR marks, zero-width chars, replacement characters
function cleanText(text) {
  return text.replace(/[\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069\ufeff\uFFFD]/g, "").trim();
}

// Arabic numeral map
const ARABIC_NUM_MAP = {
  '\u0660': 0, '\u0661': 1, '\u0662': 2, '\u0663': 3, '\u0664': 4,
  '\u0665': 5, '\u0666': 6, '\u0667': 7, '\u0668': 8, '\u0669': 9,
};

// Arabic word to number for lesson/unit ordinals
const ARABIC_WORD_NUM = {
  'أول': 1, 'الأول': 1, 'الأولى': 1,
  'ثّاني': 2, 'الثّاني': 2, 'الثاني': 2, 'الثّانية': 2, 'الثانية': 2,
  'ثّالث': 3, 'ثالث': 3, 'ثالثة': 3,
  'رابع': 4, 'رابعة': 4,
  'خامس': 5, 'خامسة': 5,
  'سادس': 6, 'سادسة': 6,
  'سابع': 7, 'سابعة': 7,
  'ثامن': 8, 'ثامنة': 8,
  'تاسع': 9, 'تاسعة': 9,
  'عاشر': 10, 'عاشرة': 10,
  'حادي عشر': 11, 'ثاني عشر': 12,
};

function parsePageNumber(token) {
  const clean = cleanText(token);
  if (!clean) return null;
  const n = parseInt(clean, 10);
  if (!isNaN(n)) return n;
  let result = '';
  for (const ch of clean) {
    if (ARABIC_NUM_MAP[ch] !== undefined) result += ARABIC_NUM_MAP[ch];
    else if (ch >= '0' && ch <= '9') result += ch;
  }
  if (result === '') return null;
  return parseInt(result, 10);
}

function parseArabicWordNum(word) {
  const clean = cleanText(word);
  return ARABIC_WORD_NUM[clean] !== undefined ? ARABIC_WORD_NUM[clean] : null;
}

// Match "الدرس X" where X can be: digit, Arabic numeral, Arabic word
const LESSON_PATTERN = /الدرس\s*(?:\(?\s*([\u0660-\u0669\d]+)\s*\)?|([\u0621-\u064A]{1,15}))/;

// Match "الوحدة X" where X can be digit, Arabic numeral, Arabic word
const UNIT_PATTERN = /الوحدة(?:\s+النمطية)?\s*:?\s*([\u0660-\u0669\d\u0621-\u064A]{1,20})?/;

// TOC detection keywords
const TOC_KEYWORDS = ["محتوى", "المحتويات", "المحتـويـــات", "الفهرس"];

// Intro/front matter keywords (not lesson starts)
const INTRO_KEYWORDS = ["مقدمة", "تقديم", "فريق التأليف", "الصفحة", "إهداء", "محتويات"];

// ── Infer structure for one book ──
function inferBookStructure(bookId, book, editionDir) {
  const extractedDir = join(editionDir, "extracted");
  const pagesPath = join(extractedDir, "pages.jsonl");
  if (!existsSync(pagesPath)) return null;

  const lines = readFileSync(pagesPath, "utf-8").trim().split("\n");
  const pages = [];
  for (const line of lines) {
    try { pages.push(JSON.parse(line)); } catch { /* skip */ }
  }
  const totalPages = pages.length;

  // ── Step 1: Find lesson start pages ──
  const lessonStarts = [];
  for (const pg of pages) {
    const text = cleanText(pg.text || "");
    // Skip intro/front matter pages
    const isIntro = INTRO_KEYWORDS.some(k => text.includes(k));
    if (isIntro) continue;

    const match = text.match(LESSON_PATTERN);
    if (match) {
      let lessonNum = null;
      if (match[1]) {
        lessonNum = parsePageNumber(match[1]);
      } else if (match[2]) {
        lessonNum = parseArabicWordNum(match[2]);
      }
      // Extract title: text after "الدرس X" on same line
      let title = "";
      const afterMatch = text.substring(match.index + match[0].length).trim();
      if (afterMatch.length > 0) {
        title = afterMatch.split("\n")[0].trim();
      }
      lessonStarts.push({
        page: pg.page,
        lessonNumber: lessonNum,
        title: title,
      });
    }
  }

  // ── Step 2: Find unit start pages ──
  const unitStarts = [];
  for (const pg of pages) {
    const text = cleanText(pg.text || "");
    // Skip TOC pages
    if (TOC_KEYWORDS.some(k => text.includes(k))) continue;
    const match = text.match(UNIT_PATTERN);
    if (match) {
      let unitNum = null;
      if (match[1]) {
        unitNum = parsePageNumber(match[1]);
        if (unitNum === null) unitNum = parseArabicWordNum(match[1]);
      }
      // Unit start pages have competency/learning outcome text
      const hasCompetencies = text.includes("الكفايات") || text.includes("الكفاءات");
      const hasLearningOutcomes = text.includes("يتوقع من الطلبة") || text.includes("مخرجات التعلم");
      // First unit-like page is more lenient
      const isFirstUnit = unitStarts.length === 0;
      if (hasCompetencies || hasLearningOutcomes || isFirstUnit) {
        const titleLines = text.split("\n").filter(l => l.trim());
        const unitTitle = titleLines.length > 0 ? cleanText(titleLines[0]).trim() : "";
        unitStarts.push({
          page: pg.page,
          unitNumber: unitNum,
          title: unitTitle,
        });
      }
    }
  }

  // ── Step 3: Find TOC pages for cross-validation ──
  const tocPages = [];
  const tocTexts = [];
  for (const pg of pages) {
    const text = cleanText(pg.text || "");
    if (TOC_KEYWORDS.some(k => text.includes(k)) && text.includes("الدرس")) {
      tocPages.push(pg);
      tocTexts.push(text);
    }
  }

  // ── Step 4: Build lesson page ranges ──
  lessonStarts.sort((a, b) => a.page - b.page);
  unitStarts.sort((a, b) => a.page - b.page);

  const lessonsWithRanges = [];
  for (let i = 0; i < lessonStarts.length; i++) {
    const lesson = lessonStarts[i];
    let endPage = null;
    if (i + 1 < lessonStarts.length) {
      endPage = lessonStarts[i + 1].page - 1;
    } else {
      endPage = totalPages;
    }
    if (endPage < lesson.page) endPage = lesson.page;

    // Find parent unit
    let parentUnit = null;
    for (const us of unitStarts) {
      if (us.page <= lesson.page) parentUnit = us;
      else break;
    }

    lessonsWithRanges.push({
      page: lesson.page,
      lessonNumber: lesson.lessonNumber,
      title: lesson.title,
      startPage: lesson.page,
      endPage,
      parentUnit: parentUnit ? {
        page: parentUnit.page,
        unitNumber: parentUnit.unitNumber,
        title: parentUnit.title,
      } : null,
    });
  }

  // ── Step 5: Confidence scoring ──
  for (const lesson of lessonsWithRanges) {
    let confidence = "MEDIUM_CONFIDENCE";
    const reasons = ["content_detected"];

    if (lesson.startPage && lesson.endPage && lesson.endPage >= lesson.startPage) {
      reasons.push("valid_page_range");
    } else {
      confidence = "UNRESOLVED";
      reasons.push("invalid_page_range");
    }

    if (lesson.title && lesson.title.length > 0) {
      reasons.push("has_title");
    } else {
      if (confidence !== "UNRESOLVED") confidence = "LOW_CONFIDENCE";
      reasons.push("missing_title");
    }

    if (lesson.parentUnit && lesson.parentUnit.page) {
      reasons.push("has_parent_unit");
    } else {
      reasons.push("missing_parent_unit");
      if (confidence === "MEDIUM_CONFIDENCE") confidence = "LOW_CONFIDENCE";
    }

    if (lesson.lessonNumber !== null) {
      reasons.push("has_lesson_number");
    } else {
      reasons.push("missing_lesson_number");
      if (confidence === "MEDIUM_CONFIDENCE") confidence = "LOW_CONFIDENCE";
    }

    // TOC cross-validation: if lesson title appears in TOC, upgrade confidence
    if (lesson.title && lesson.title.length > 2) {
      const titlePrefix = lesson.title.substring(0, Math.min(20, lesson.title.length));
      const inToc = tocTexts.some(t => t.includes(titlePrefix));
      if (inToc) {
        confidence = "HIGH_CONFIDENCE";
        reasons.push("toc_confirmed");
      }
    }

    lesson.confidence = confidence;
    lesson.confidenceReasons = reasons;
  }

  // ── Step 6: Detect invalid boundaries ──
  const invalidBoundaries = [];
  for (const lesson of lessonsWithRanges) {
    const issues = [];
    if (!lesson.startPage || !lesson.endPage) issues.push("missing_page_range");
    else if (lesson.endPage < lesson.startPage) issues.push("end_before_start");
    else if (lesson.endPage - lesson.startPage > 150) issues.push("suspiciously_large_span");
    if (!lesson.title || lesson.title.length === 0) issues.push("missing_title");
    if (!lesson.parentUnit || !lesson.parentUnit.page) issues.push("missing_parent_unit");
    if (issues.length > 0) {
      invalidBoundaries.push({
        page: lesson.page,
        lessonNumber: lesson.lessonNumber,
        issues,
      });
    }
  }

  // Check for overlapping lessons
  for (let i = 0; i < lessonsWithRanges.length - 1; i++) {
    const a = lessonsWithRanges[i];
    const b = lessonsWithRanges[i + 1];
    if (a.endPage && b.startPage && a.endPage >= b.startPage) {
      invalidBoundaries.push({
        page: a.page,
        lessonNumber: a.lessonNumber,
        issues: ["overlapping_with_next_lesson"],
      });
    }
  }

  return {
    bookId,
    totalPages,
    tocPagesFound: tocPages.length,
    unitStartsCount: unitStarts.length,
    lessonStartsCount: lessonStarts.length,
    matchedLessonsCount: lessonsWithRanges.length,
    units: unitStarts.map(u => ({ page: u.page, unitNumber: u.unitNumber, title: u.title })),
    lessons: lessonsWithRanges,
    invalidBoundaries,
    unitCount: unitStarts.length,
    lessonCount: lessonsWithRanges.length,
  };
}

function main() {
  const tree = JSON.parse(readFileSync(TREE_PATH, "utf-8"));
  const books = tree.books;

  mkdirSync(OUT_DIR, { recursive: true });

  const inventory = JSON.parse(readFileSync(INVENTORY_PATH, "utf-8"));

  const inferredBooks = [];
  let totalLessonsInferred = 0;
  let totalUnitsInferred = 0;
  let totalInvalidBoundaries = 0;

  const confidenceDistribution = {
    HIGH_CONFIDENCE: 0,
    MEDIUM_CONFIDENCE: 0,
    LOW_CONFIDENCE: 0,
    UNRESOLVED: 0,
  };

  for (const bookEntry of inventory.books) {
    const { bookId, grade, bookTitle, currentStatus, fileVerified } = bookEntry;

    if (!bookEntry.hasExtractedPages) continue;

    const editionDir = join(DATA_V2_ROOT, "catalog", "editions", bookId);
    const result = inferBookStructure(bookId, bookEntry, editionDir);

    if (!result) continue;

    for (const lesson of result.lessons) {
      confidenceDistribution[lesson.confidence] = (confidenceDistribution[lesson.confidence] || 0) + 1;
    }

    totalLessonsInferred += result.lessonCount;
    totalUnitsInferred += result.unitCount;
    totalInvalidBoundaries += result.invalidBoundaries.length;

    inferredBooks.push({
      bookId,
      grade,
      bookTitle,
      currentStatus,
      fileVerified,
      totalPages: result.totalPages,
      unitCount: result.unitCount,
      lessonCount: result.lessonCount,
      tocPagesFound: result.tocPagesFound,
      confidenceDistribution: {
        HIGH_CONFIDENCE: result.lessons.filter(l => l.confidence === "HIGH_CONFIDENCE").length,
        MEDIUM_CONFIDENCE: result.lessons.filter(l => l.confidence === "MEDIUM_CONFIDENCE").length,
        LOW_CONFIDENCE: result.lessons.filter(l => l.confidence === "LOW_CONFIDENCE").length,
        UNRESOLVED: result.lessons.filter(l => l.confidence === "UNRESOLVED").length,
      },
      invalidBoundariesCount: result.invalidBoundaries.length,
      units: result.units,
      lessons: result.lessons.map(l => ({
        page: l.page,
        lessonNumber: l.lessonNumber,
        title: l.title,
        startPage: l.startPage,
        endPage: l.endPage,
        confidence: l.confidence,
        confidenceReasons: l.confidenceReasons,
        parentUnit: l.parentUnit,
      })),
      invalidBoundaries: result.invalidBoundaries,
    });
  }

  const output = {
    generatedAt: new Date().toISOString(),
    sourceTree: TREE_PATH,
    dataV2Root: DATA_V2_ROOT,
    totals: {
      booksProcessed: inferredBooks.length,
      totalUnitsInferred: totalUnitsInferred,
      totalLessonsInferred: totalLessonsInferred,
      totalInvalidBoundaries: totalInvalidBoundaries,
    },
    confidenceDistribution,
    books: inferredBooks,
  };

  writeFileSync(join(OUT_DIR, "INFERRED_STRUCTURE.json"), JSON.stringify(output, null, 2));

  console.log("=== STRUCTURE INFERENCE (v3) ===");
  console.log("Books processed:", inferredBooks.length);
  console.log("Total units inferred:", totalUnitsInferred);
  console.log("Total lessons inferred:", totalLessonsInferred);
  console.log("Total invalid boundaries:", totalInvalidBoundaries);
  console.log("");
  console.log("Confidence distribution:");
  for (const [k, v] of Object.entries(confidenceDistribution)) {
    console.log(`  ${k}: ${v}`);
  }
  console.log("");
  console.log("Written to:", join(OUT_DIR, "INFERRED_STRUCTURE.json"));
}

main();
