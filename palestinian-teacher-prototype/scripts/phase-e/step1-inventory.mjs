#!/usr/bin/env node
/**
 * Phase E Step 1: Inventory existing structure evidence.
 *
 * For every one of the 230 books in TEACHER-LIBRARY-TREE.json, inspect what
 * already exists:
 *   - extracted pages (pages.jsonl)
 *   - extracted units/lessons/spans/toc (may be empty)
 *   - metadata (page count, sha256, source URLs)
 *   - audit data (sha256, page-count)
 *   - evidence (official URLs)
 *
 * Produces: reference/production/curriculum-structure/STRUCTURE_SOURCE_INVENTORY.json
 *
 * Zero provider calls — read-only inspection only.
 */
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const TREE_PATH = "curriculum-final/TEACHER-LIBRARY-TREE.json";
const DATA_V2_ROOT = "curriculum-data-v2";
const OUT_DIR = "reference/production/curriculum-structure";

function safeJsonParse(filePath, fallback = null) {
  try {
    if (!existsSync(filePath)) return fallback;
    return JSON.parse(readFileSync(filePath, "utf-8"));
  } catch {
    return fallback;
  }
}

function countLines(filePath) {
  try {
    if (!existsSync(filePath)) return 0;
    const content = readFileSync(filePath, "utf-8");
    return content.trim() ? content.trim().split("\n").length : 0;
  } catch {
    return 0;
  }
}

function main() {
  const tree = JSON.parse(readFileSync(TREE_PATH, "utf-8"));
  const books = tree.books;

  mkdirSync(OUT_DIR, { recursive: true });

  const inventory = {
    generatedAt: new Date().toISOString(),
    sourceTree: TREE_PATH,
    dataV2Root: DATA_V2_ROOT,
    totals: {
      totalBooks: 0,
      booksWithExtractedPages: 0,
      booksWithoutExtractedPages: 0,
      booksWithUnits: 0,
      booksWithLessons: 0,
      booksWithSpans: 0,
      booksWithToc: 0,
      totalPages: 0,
      totalLessonsInTree: 0,
    },
    byGrade: {},
    books: [],
  };

  const treeBookIds = Object.keys(books).filter(bid => bid && bid.trim());

  for (const bookId of treeBookIds) {
    const book = books[bookId];
    const grade = book.grade;

    // Initialize grade bucket
    if (!inventory.byGrade[grade]) {
      inventory.byGrade[grade] = {
        totalBooks: 0,
        booksWithExtractedPages: 0,
        booksWithoutExtractedPages: 0,
        totalPages: 0,
        totalLessons: 0,
        books: [],
      };
    }
    inventory.byGrade[grade].totalBooks++;
    inventory.totals.totalBooks++;

    const editionDir = join(DATA_V2_ROOT, "catalog", "editions", bookId);
    const extractedDir = join(editionDir, "extracted");

    const hasExtractedPages = existsSync(join(extractedDir, "pages.jsonl"));
    const hasUnitsFile = existsSync(join(extractedDir, "units.json"));
    const hasLessonsFile = existsSync(join(extractedDir, "lessons.json"));
    const hasSpansFile = existsSync(join(extractedDir, "spans.json"));
    const hasTocFile = existsSync(join(extractedDir, "toc.json"));

    // Read metadata
    const metadataPath = join(editionDir, "metadata.json");
    const metadata = safeJsonParse(metadataPath, {});

    // Read extracted content
    const pagesCount = countLines(join(extractedDir, "pages.jsonl"));
    const unitsData = safeJsonParse(join(extractedDir, "units.json"), []);
    const lessonsData = safeJsonParse(join(extractedDir, "lessons.json"), []);
    const spansData = safeJsonParse(join(extractedDir, "spans.json"), []);
    const tocData = safeJsonParse(join(extractedDir, "toc.json"), []);

    const unitsCount = Array.isArray(unitsData) ? unitsData.length : 0;
    const lessonsCount = Array.isArray(lessonsData) ? lessonsData.length : 0;
    const spansCount = Array.isArray(spansData) ? spansData.length : 0;
    const tocCount = Array.isArray(tocData) ? tocData.length : 0;

    // Tree lesson count
    let treeLessons = 0;
    for (const unit of book.units || []) {
      treeLessons += (unit.lessons || []).length;
    }

    // Determine evidence level
    let evidenceLevel = "NONE";
    if (hasExtractedPages) evidenceLevel = "PAGES_ONLY";
    if (hasExtractedPages && tocCount > 0) evidenceLevel = "PAGES_AND_TOC";
    if (hasExtractedPages && lessonsCount > 0) evidenceLevel = "PAGES_AND_LESSONS";
    if (hasExtractedPages && unitsCount > 0 && lessonsCount > 0) evidenceLevel = "FULL_STRUCTURE";

    // Determine source health
    const currentStatus = book.current_status || "unknown";
    const fileVerified = book.file_verified === true;
    const sourceHealth = currentStatus === "CURRENT_CONFIRMED" && fileVerified ? "HEALTHY" : currentStatus === "CURRENT_CONFIRMED" ? "UNVERIFIED_FILE" : "UNCONFIRMED";

    const entry = {
      bookId,
      bookTitle: book.title,
      grade,
      editionLabel: book.editionLabel || null,
      currentStatus,
      fileVerified,
      sourceHealth,
      evidenceLevel,
      hasExtractedPages,
      hasUnitsFile,
      hasLessonsFile,
      hasSpansFile,
      hasTocFile,
      pagesCount,
      unitsCount,
      lessonsCount,
      spansCount,
      tocCount,
      treeLessons,
      metadata: {
        pageCount: metadata.pageCount || null,
        sha256: metadata.sha256 || null,
        sourceUrl: metadata.sourceUrl || null,
        officialSourceVerified: metadata.officialSourceVerified || false,
        workingCopyAvailable: metadata.availabilityStatus === "WORKING_COPY_AVAILABLE",
        fullBookAvailable: metadata.fullBookAvailable || false,
        extractionStatus: metadata.extractionStatus || null,
      },
      audit: {
        sha256: safeJsonParse(join(editionDir, "audit", "sha256.json"), null),
        pageCount: safeJsonParse(join(editionDir, "audit", "page-count.json"), null),
      },
      evidence: {
        official: safeJsonParse(join(editionDir, "evidence", "official.json"), []),
      },
    };

    // Update totals
    if (hasExtractedPages) {
      inventory.totals.booksWithExtractedPages++;
      inventory.byGrade[grade].booksWithExtractedPages++;
      inventory.totals.totalPages += pagesCount;
      inventory.byGrade[grade].totalPages += pagesCount;
    } else {
      inventory.totals.booksWithoutExtractedPages++;
      inventory.byGrade[grade].booksWithoutExtractedPages++;
    }

    if (unitsCount > 0) {
      inventory.totals.booksWithUnits++;
      inventory.byGrade[grade].booksWithUnits = (inventory.byGrade[grade].booksWithUnits || 0) + 1;
    }
    if (lessonsCount > 0) {
      inventory.totals.booksWithLessons++;
      inventory.byGrade[grade].booksWithLessons = (inventory.byGrade[grade].booksWithLessons || 0) + 1;
    }
    if (spansCount > 0) inventory.totals.booksWithSpans++;
    if (tocCount > 0) inventory.totals.booksWithToc++;

    inventory.totals.totalLessonsInTree += treeLessons;
    inventory.byGrade[grade].totalLessons += treeLessons;

    inventory.byGrade[grade].books.push(entry);
    inventory.books.push(entry);
  }

  // Sort books by grade then title
  inventory.books.sort((a, b) => {
    const gDiff = a.grade - b.grade;
    if (gDiff !== 0) return gDiff;
    return a.bookTitle.localeCompare(b.bookTitle);
  });

  writeFileSync(join(OUT_DIR, "STRUCTURE_SOURCE_INVENTORY.json"), JSON.stringify(inventory, null, 2));

  console.log("=== STRUCTURE SOURCE INVENTORY ===");
  console.log("Total books:", inventory.totals.totalBooks);
  console.log("Books with extracted pages:", inventory.totals.booksWithExtractedPages);
  console.log("Books without extracted pages:", inventory.totals.booksWithoutExtractedPages);
  console.log("Books with units:", inventory.totals.booksWithUnits);
  console.log("Books with lessons:", inventory.totals.booksWithLessons);
  console.log("Books with spans:", inventory.totals.booksWithSpans);
  console.log("Books with TOC:", inventory.totals.booksWithToc);
  console.log("Total pages extracted:", inventory.totals.totalPages);
  console.log("Total lessons in tree:", inventory.totals.totalLessonsInTree);
  console.log("");
  console.log("=== BY GRADE ===");
  for (const g of Object.keys(inventory.byGrade).sort((a, b) => a - b)) {
    const gb = inventory.byGrade[g];
    console.log(`Grade ${g}: ${gb.totalBooks} books, ${gb.booksWithExtractedPages} with pages, ${gb.totalPages} pages, ${gb.totalLessons} tree lessons`);
  }
  console.log("");
  console.log("Written to:", join(OUT_DIR, "STRUCTURE_SOURCE_INVENTORY.json"));
}

main();
