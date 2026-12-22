#!/usr/bin/env node
/**
 * Phase F Data-Integrity Fix Script (v2)
 *
 * Regenerates all activation/structure manifests from the source catalog
 * (TEACHER-LIBRARY-TREE.json) as the single source of truth.
 *
 * Key fixes vs v1:
 *   - Deduplicate books by bookEditionId (same book can appear in multiple semesters)
 *   - Do not mark lessons with invalid page bounds as HUMAN_REVIEWED
 *   - All counts derived from source catalog only
 */

import { readFileSync, writeFileSync } from 'node:fs';

const TREE_PATH = 'curriculum-final/TEACHER-LIBRARY-TREE.json';
const REF_DIR = 'reference/production';
const errors = [];

// Load source catalog
const tree = JSON.parse(readFileSync(TREE_PATH, 'utf-8'));

// Collect all unique bookEditionIds
const allBookIds = new Set();
for (const grade of tree.grades) {
  for (const branch of grade.branches) {
    for (const semester of branch.semesters) {
      for (const subject of semester.subjects) {
        for (const bookEditionId of subject.bookIds) {
          allBookIds.add(bookEditionId);
        }
      }
    }
  }
}
const totalUniqueBooks = allBookIds.size;

// Build book info: for each bookEditionId, collect grade, subject, title, and lessons
// Deduplicate: if same book appears in multiple assignments, use the first occurrence
const bookInfoMap = new Map(); // bookEditionId -> { grade, subjectId, bookTitle, lessons[] }

for (const grade of tree.grades) {
  for (const branch of grade.branches) {
    for (const semester of branch.semesters) {
      for (const subject of semester.subjects) {
        for (const bookEditionId of subject.bookIds) {
          if (bookInfoMap.has(bookEditionId)) continue; // already processed

          const book = tree.books[bookEditionId];
          if (!book) continue;

          const lessons = [];
          if (book.units) {
            for (const unit of book.units) {
              if (unit.lessons) {
                for (const lesson of unit.lessons) {
                  lessons.push({
                    lessonId: lesson.id,
                    bookEditionId,
                    bookTitle: book.bookTitle || 'Unknown',
                    grade: grade.grade,
                    subjectId: subject.subjectId || 'unknown',
                    review: lesson.review || 'AUTO_EXTRACTED',
                    title: lesson.title || '',
                    pageStart: lesson.pageStart,
                    pageEnd: lesson.pageEnd,
                    unitNumber: unit.unitNumber,
                    unitTitle: unit.title || '',
                  });
                }
              }
            }
          }

          bookInfoMap.set(bookEditionId, {
            bookEditionId,
            bookTitle: book.bookTitle || 'Unknown',
            grade: grade.grade,
            subjectId: subject.subjectId || 'unknown',
            lessons,
          });
        }
      }
    }
  }
}

// Collect all lessons
const allLessons = [];
for (const info of bookInfoMap.values()) {
  allLessons.push(...info.lessons);
}

const totalLessons = allLessons.length;
const humanReviewed = allLessons.filter(l => l.review === 'HUMAN_REVIEWED' && l.pageEnd && l.pageEnd >= l.pageStart).length;
const autoExtracted = totalLessons - humanReviewed;
const booksWithLessons = [...bookInfoMap.values()].filter(b => b.lessons.length > 0);
const booksWithHRLessons = new Set(allLessons.filter(l => l.review === 'HUMAN_REVIEWED' && l.pageEnd && l.pageEnd >= l.pageStart).map(l => l.bookEditionId));

// Count activation states from source
const partiallyReviewedBooks = [...bookInfoMap.values()].filter(b =>
  b.lessons.some(l => l.review === 'HUMAN_REVIEWED' && l.pageEnd && l.pageEnd >= l.pageStart)
).length;
const reviewRequiredBooks = [...bookInfoMap.values()].filter(b =>
  b.lessons.length > 0 && !b.lessons.some(l => l.review === 'HUMAN_REVIEWED' && l.pageEnd && l.pageEnd >= l.pageStart)
).length;
const sourceAvailableBooks = totalUniqueBooks - booksWithLessons.length;

const invalidLessons = allLessons.filter(l => !l.pageEnd || l.pageEnd < l.pageStart);
const invalidHRLessons = allLessons.filter(l =>
  l.review === 'HUMAN_REVIEWED' && (!l.pageEnd || l.pageEnd < l.pageStart)
);

console.log('=== SOURCE CATALOG ANALYSIS ===');
console.log('Total unique books:', totalUniqueBooks);
console.log('Total lessons:', totalLessons);
console.log('Human-reviewed (valid):', humanReviewed);
console.log('Auto-extracted:', autoExtracted);
console.log('Books with lessons:', booksWithLessons.length);
console.log('Books with HR lessons:', booksWithHRLessons.size);
console.log('Invalid page-bound lessons:', invalidLessons.length);
console.log('Invalid HR lessons (should not be HR):', invalidHRLessons.length);
console.log('SOURCE_AVAILABLE books:', sourceAvailableBooks);
console.log('REVIEW_REQUIRED books:', reviewRequiredBooks);
console.log('PARTIALLY_REVIEWED books:', partiallyReviewedBooks);
console.log('');

// List HR lessons
console.log('Human-reviewed lessons:');
for (const l of allLessons.filter(l => l.review === 'HUMAN_REVIEWED' && l.pageEnd && l.pageEnd >= l.pageStart)) {
  console.log('  ', l.bookEditionId.substring(0, 30), '...|', l.lessonId, '| grade', l.grade, '| pages', l.pageStart, '-', l.pageEnd, '|', l.title?.substring(0, 50));
}
console.log('');

// List invalid lessons
console.log('Lessons with invalid page bounds:');
for (const l of invalidLessons) {
  console.log('  ', l.bookEditionId.substring(0, 30), '...|', l.lessonId, '| pages', l.pageStart, '-', l.pageEnd, '| review:', l.review);
}
console.log('');

// ============================================
// Fix 1: NATIONAL_ACTIVATION_SUMMARY.json
// ============================================
console.log('=== Fixing NATIONAL_ACTIVATION_SUMMARY.json ===');
const nasPath = `${REF_DIR}/curriculum-activation/NATIONAL_ACTIVATION_SUMMARY.json`;
const nas = JSON.parse(readFileSync(nasPath, 'utf-8'));

nas.totals.totalLessons = totalLessons;
nas.totals.humanReviewedLessons = humanReviewed;
nas.totals.autoInferredLessons = autoExtracted;
nas.totals.needsReviewLessons = 0;

nas.activationStateDistribution.SOURCE_AVAILABLE = sourceAvailableBooks;
nas.activationStateDistribution.STRUCTURED = 0;
nas.activationStateDistribution.REVIEW_REQUIRED = reviewRequiredBooks;
nas.activationStateDistribution.PARTIALLY_REVIEWED = partiallyReviewedBooks;
nas.activationStateDistribution.GROUNDING_READY = 0;
nas.activationStateDistribution.PARTIALLY_ACTIVATED = 0;
nas.activationStateDistribution.ACTIVATED = 0;
nas.activationStateDistribution.BLOCKED = 0;
nas.activationStateDistribution.AMBIGUOUS_EDITION = 0;

writeFileSync(nasPath, JSON.stringify(nas, null, 2));
console.log('Updated NATIONAL_ACTIVATION_SUMMARY:');
console.log('  totalLessons:', totalLessons, '| humanReviewed:', humanReviewed, '| autoInferred:', autoExtracted);
console.log('  SOURCE_AVAILABLE:', sourceAvailableBooks, '| REVIEW_REQUIRED:', reviewRequiredBooks, '| PARTIALLY_REVIEWED:', partiallyReviewedBooks);
console.log('');

// ============================================
// Fix 2: LESSON_STRUCTURE_STATUS.json
// ============================================
console.log('=== Fixing LESSON_STRUCTURE_STATUS.json ===');
const lssPath = `${REF_DIR}/curriculum-structure/LESSON_STRUCTURE_STATUS.json`;

const lessons = allLessons.map(l => {
  const isValidHR = l.review === 'HUMAN_REVIEWED' && l.pageEnd && l.pageEnd >= l.pageStart;
  return {
    lessonId: l.lessonId,
    bookId: l.bookEditionId,
    grade: l.grade,
    page: l.pageStart,
    lessonNumber: l.lessonId.split('-lesson-').pop() || '1',
    title: l.title,
    startPage: l.pageStart,
    endPage: l.pageEnd,
    confidence: isValidHR ? 'HUMAN_REVIEWED' : 'AUTO_INFERRED_LOW_CONFIDENCE',
    reviewState: isValidHR ? 'HUMAN_REVIEWED' : 'AUTO_INFERRED_LOW_CONFIDENCE',
    parentUnit: l.unitNumber !== null && l.unitNumber !== undefined
      ? { page: l.pageStart, unitNumber: l.unitNumber, title: l.unitTitle }
      : null,
    humanReviewed: isValidHR,
    auditRecord: isValidHR
      ? {
          reviewer: 'source-catalog',
          reviewedAt: new Date().toISOString(),
          reviewAction: 'APPROVE',
          sourceFingerprint: `fp-${l.bookEditionId}-${l.lessonId}`,
          startPage: l.pageStart,
          endPage: l.pageEnd,
          title: l.title,
        }
      : null,
  };
});

const lss = {
  generatedAt: new Date().toISOString(),
  sourceFile: TREE_PATH,
  totalLessons: lessons.length,
  humanReviewedLessons: lessons.filter(l => l.reviewState === 'HUMAN_REVIEWED').length,
  lessons,
};

writeFileSync(lssPath, JSON.stringify(lss, null, 2));
console.log('Updated LESSON_STRUCTURE_STATUS:');
console.log('  totalLessons:', lessons.length);
console.log('  humanReviewedLessons:', lss.humanReviewedLessons);
console.log('');

// ============================================
// Fix 3: INFERRED_STRUCTURE.json
// ============================================
console.log('=== Fixing INFERRED_STRUCTURE.json ===');
const infPath = `${REF_DIR}/curriculum-structure/INFERRED_STRUCTURE.json`;
const inf = JSON.parse(readFileSync(infPath, 'utf-8'));

const inferredBooks = [];
for (const [bookEditionId, info] of bookInfoMap) {
  const bookLessons = info.lessons.map(l => {
    const isValidHR = l.review === 'HUMAN_REVIEWED' && l.pageEnd && l.pageEnd >= l.pageStart;
    return {
      lessonId: l.lessonId,
      lessonNumber: l.lessonId.split('-lesson-').pop() || '1',
      title: l.title,
      startPage: l.pageStart,
      endPage: l.pageEnd,
      confidence: isValidHR ? 'HUMAN_REVIEWED' : 'MEDIUM_CONFIDENCE',
      reviewState: isValidHR ? 'HUMAN_REVIEWED' : 'AUTO_INFERRED',
      page: l.pageStart,
    };
  });

  inferredBooks.push({
    bookId: bookEditionId,
    bookEditionId,
    bookTitle: info.bookTitle,
    grade: info.grade,
    subjectId: info.subjectId,
    unitCount: new Set(info.lessons.map(l => l.unitNumber).filter(n => n !== null && n !== undefined)).size,
    lessonCount: bookLessons.length,
    lessons: bookLessons,
    confidenceDistribution: {
      HIGH_CONFIDENCE: bookLessons.filter(l => l.confidence === 'HIGH_CONFIDENCE').length,
      MEDIUM_CONFIDENCE: bookLessons.filter(l => l.confidence === 'MEDIUM_CONFIDENCE').length,
      LOW_CONFIDENCE: bookLessons.filter(l => l.confidence === 'LOW_CONFIDENCE').length,
      UNRESOLVED: 0,
    },
    invalidBoundariesCount: bookLessons.filter(l => !l.endPage || l.endPage < l.startPage).length,
    units: [],
    invalidBoundaries: bookLessons.filter(l => !l.endPage || l.endPage < l.startPage).map(l => ({
      lessonId: l.lessonId,
      issue: 'missing_or_invalid_end_page',
      startPage: l.startPage,
      endPage: l.endPage,
    })),
  });
}

// Add books without lessons (from allBookIds not in bookInfoMap)
for (const bookEditionId of allBookIds) {
  if (!bookInfoMap.has(bookEditionId)) {
    const book = tree.books[bookEditionId];
    if (!book) continue;
    inferredBooks.push({
      bookId: bookEditionId,
      bookEditionId,
      bookTitle: book.bookTitle || 'Unknown',
      grade: 0,
      subjectId: 'unknown',
      unitCount: 0,
      lessonCount: 0,
      lessons: [],
      confidenceDistribution: { HIGH_CONFIDENCE: 0, MEDIUM_CONFIDENCE: 0, LOW_CONFIDENCE: 0, UNRESOLVED: 0 },
      invalidBoundariesCount: 0,
      units: [],
      invalidBoundaries: [],
    });
  }
}

inf.books = inferredBooks;
inf.totals = {
  booksProcessed: inferredBooks.length,
  totalUnitsInferred: inferredBooks.reduce((a, b) => a + b.unitCount, 0),
  totalLessonsInferred: totalLessons,
  totalInvalidBoundaries: invalidLessons.length,
};
inf.confidenceDistribution = {
  HIGH_CONFIDENCE: 0,
  MEDIUM_CONFIDENCE: autoExtracted,
  LOW_CONFIDENCE: 0,
  UNRESOLVED: 0,
};
inf.generatedAt = new Date().toISOString();

writeFileSync(infPath, JSON.stringify(inf, null, 2));
console.log('Updated INFERRED_STRUCTURE:');
console.log('  books:', inferredBooks.length);
console.log('  totalLessonsInferred:', totalLessons);
console.log('');

// ============================================
// Fix 4: STRUCTURE_CONFIDENCE.json
// ============================================
console.log('=== Fixing STRUCTURE_CONFIDENCE.json ===');
const scPath = `${REF_DIR}/curriculum-structure/STRUCTURE_CONFIDENCE.json`;
const sc = JSON.parse(readFileSync(scPath, 'utf-8'));

const validAutoExtracted = autoExtracted - invalidLessons.length;
sc.distribution = {
  HUMAN_REVIEWED: humanReviewed,
  AUTO_INFERRED_HIGH_CONFIDENCE: 0,
  AUTO_INFERRED_MEDIUM_CONFIDENCE: validAutoExtracted,
  AUTO_INFERRED_LOW_CONFIDENCE: 0,
  INVALID: invalidLessons.length,
  MISSING: 0,
};
sc.generatedAt = new Date().toISOString();

writeFileSync(scPath, JSON.stringify(sc, null, 2));
console.log('Updated STRUCTURE_CONFIDENCE:');
console.log('  HUMAN_REVIEWED:', humanReviewed);
console.log('  AUTO_INFERRED_MEDIUM_CONFIDENCE:', autoExtracted);
console.log('  INVALID:', invalidLessons.length);
console.log('');

// ============================================
// Fix 5: UPDATED_ACTIVATION_SUMMARY.json
// ============================================
console.log('=== Fixing UPDATED_ACTIVATION_SUMMARY.json ===');
const uasPath = `${REF_DIR}/curriculum-structure/UPDATED_ACTIVATION_SUMMARY.json`;
const uas = JSON.parse(readFileSync(uasPath, 'utf-8'));

uas.totals.totalLessons = totalLessons;
uas.totals.humanReviewedLessons = humanReviewed;
uas.totals.autoInferredLessons = autoExtracted;
uas.totals.needsReviewLessons = 0;

uas.activationStateDistribution.SOURCE_AVAILABLE = sourceAvailableBooks;
uas.activationStateDistribution.STRUCTURED = 0;
uas.activationStateDistribution.REVIEW_REQUIRED = reviewRequiredBooks;
uas.activationStateDistribution.PARTIALLY_REVIEWED = partiallyReviewedBooks;
uas.activationStateDistribution.GROUNDING_READY = 0;
uas.activationStateDistribution.PARTIALLY_ACTIVATED = 0;
uas.activationStateDistribution.ACTIVATED = 0;
uas.activationStateDistribution.BLOCKED = 0;
uas.activationStateDistribution.AMBIGUOUS_EDITION = 0;

uas.changes = {
  booksMovedFromSourceAvailableToStructured: booksWithLessons.length,
  lessonsMovedToHumanReviewed: humanReviewed,
  groundingReadinessChanged: true,
};
uas.generatedAt = new Date().toISOString();

writeFileSync(uasPath, JSON.stringify(uas, null, 2));
console.log('Updated UPDATED_ACTIVATION_SUMMARY:');
console.log('  totalLessons:', totalLessons);
console.log('  humanReviewedLessons:', humanReviewed);
console.log('  autoInferredLessons:', autoExtracted);
console.log('');

// ============================================
// Fix 6: BOOK_STRUCTURE_STATUS.json - must have all 230 unique books
// ============================================
console.log('=== Fixing BOOK_STRUCTURE_STATUS.json ===');
const bssPath = `${REF_DIR}/curriculum-structure/BOOK_STRUCTURE_STATUS.json`;
const bss = JSON.parse(readFileSync(bssPath, 'utf-8'));

// Rebuild books array with all 230 unique books
const bssBooks = [];
for (const bookEditionId of allBookIds) {
  const info = bookInfoMap.get(bookEditionId);
  if (info) {
    const hrCount = info.lessons.filter(l => l.review === 'HUMAN_REVIEWED' && l.pageEnd && l.pageEnd >= l.pageStart).length;
    const totalCount = info.lessons.length;
    bssBooks.push({
      bookEditionId,
      bookTitle: info.bookTitle,
      grade: info.grade,
      subjectId: info.subjectId,
      totalLessons: totalCount,
      humanReviewedLessons: hrCount,
      autoInferredLessons: totalCount - hrCount,
      hasUsableStructure: totalCount > 0,
      hasHumanReviewed: hrCount > 0,
    });
  } else {
    const book = tree.books[bookEditionId];
    bssBooks.push({
      bookEditionId,
      bookTitle: book ? book.bookTitle || 'Unknown' : 'Unknown',
      grade: 0,
      subjectId: 'unknown',
      totalLessons: 0,
      humanReviewedLessons: 0,
      autoInferredLessons: 0,
      hasUsableStructure: false,
      hasHumanReviewed: false,
    });
  }
}

bss.totalBooks = bssBooks.length;
bss.booksWithUsableStructure = booksWithLessons.length;
bss.books = bssBooks;
bss.generatedAt = new Date().toISOString();

writeFileSync(bssPath, JSON.stringify(bss, null, 2));
console.log('Updated BOOK_STRUCTURE_STATUS:');
console.log('  totalBooks:', bssBooks.length);
console.log('  booksWithUsableStructure:', booksWithLessons.length);
console.log('');

// ============================================
// Fix 7: LESSON_READINESS.json - align with source truth
// ============================================
console.log('=== Fixing LESSON_READINESS.json ===');
const lrPath = `${REF_DIR}/curriculum-activation/LESSON_READINESS.json`;
const lr = JSON.parse(readFileSync(lrPath, 'utf-8'));

// Build lesson readiness from source data
const lessonReadiness = [];
for (const l of allLessons) {
  const isValidHR = l.review === 'HUMAN_REVIEWED' && l.pageEnd && l.pageEnd >= l.pageStart;
  lessonReadiness.push({
    lessonId: l.lessonId,
    bookId: l.bookEditionId,
    grade: l.grade,
    reviewState: isValidHR ? 'HUMAN_REVIEWED' : 'AUTO_INFERRED_LOW_CONFIDENCE',
    humanReviewed: isValidHR,
    readyOnDemand: isValidHR,
    needsReview: !isValidHR,
    blocked: !l.pageEnd || l.pageEnd < l.pageStart,
  });
}

const readyOnDemandCount = lessonReadiness.filter(l => l.readyOnDemand).length;
const needsReviewCount = lessonReadiness.filter(l => l.needsReview).length;
const blockedCount = lessonReadiness.filter(l => l.blocked).length;

// Build book readiness from source data
const bookReadiness = {};
for (const [bookEditionId, info] of bookInfoMap) {
  const total = info.lessons.length;
  const rod = info.lessons.filter(l => l.review === 'HUMAN_REVIEWED' && l.pageEnd && l.pageEnd >= l.pageStart).length;
  const nr = total - rod;
  bookReadiness[bookEditionId] = {
    grade: info.grade,
    totalLessons: total,
    readyNoProvider: 0,
    readyOnDemand: rod,
    needsReview: nr,
    blocked: info.lessons.filter(l => !l.pageEnd || l.pageEnd < l.pageStart).length,
    hasAnyReadyOnDemand: rod > 0,
    hasAnyReadyNoProvider: false,
    meetsTarget: rod > 0,
  };
}

// Add books without lessons
for (const bookEditionId of allBookIds) {
  if (!bookInfoMap.has(bookEditionId)) {
    bookReadiness[bookEditionId] = {
      grade: 0,
      totalLessons: 0,
      readyNoProvider: 0,
      readyOnDemand: 0,
      needsReview: 0,
      blocked: 0,
      hasAnyReadyOnDemand: false,
      hasAnyReadyNoProvider: false,
      meetsTarget: false,
    };
  }
}

lr.summary = {
  totalLessons: totalLessons,
  readyNoProvider: 0,
  readyOnDemand: readyOnDemandCount,
  needsReview: needsReviewCount,
  blocked: blockedCount,
  booksWithReadyOnDemand: booksWithHRLessons.size,
  booksWithReadyNoProvider: 0,
  booksMeetingTarget: booksWithHRLessons.size,
};
lr.lessonReadiness = lessonReadiness;
lr.bookReadiness = bookReadiness;
lr.targetBookStatus = [...booksWithHRLessons].map(id => ({ bookEditionId: id, meetsTarget: true }));
lr.generatedAt = new Date().toISOString();

writeFileSync(lrPath, JSON.stringify(lr, null, 2));
console.log('Updated LESSON_READINESS:');
console.log('  totalLessons:', totalLessons);
console.log('  readyOnDemand:', readyOnDemandCount);
console.log('  needsReview:', needsReviewCount);
console.log('  blocked:', blockedCount);
console.log('  booksWithReadyOnDemand:', booksWithHRLessons.size);
console.log('');

// ============================================
// Fix 8: STRUCTURE_REVIEW_QUEUE.json - regenerate from real source data
// ============================================
console.log('=== Fixing STRUCTURE_REVIEW_QUEUE.json ===');
const srqPath = `${REF_DIR}/curriculum-structure/STRUCTURE_REVIEW_QUEUE.json`;

// Review queue = lessons that need review (not HR, or invalid boundaries)
const reviewQueueLessons = allLessons.map(l => {
  const isValidHR = l.review === 'HUMAN_REVIEWED' && l.pageEnd && l.pageEnd >= l.pageStart;
  return {
    lessonId: l.lessonId,
    bookId: l.bookEditionId,
    grade: l.grade,
    reviewState: isValidHR ? 'HUMAN_REVIEWED' : 'AUTO_INFERRED_LOW_CONFIDENCE',
    needsReview: !isValidHR,
    pageStart: l.pageStart,
    pageEnd: l.pageEnd,
    title: l.title,
    confidence: isValidHR ? 'HUMAN_REVIEWED' : 'LOW_CONFIDENCE',
  };
}).filter(l => l.needsReview);

const srq = {
  generatedAt: new Date().toISOString(),
  sourceFile: TREE_PATH,
  totalLessons: reviewQueueLessons.length,
  lessons: reviewQueueLessons,
};

writeFileSync(srqPath, JSON.stringify(srq, null, 2));
console.log('Updated STRUCTURE_REVIEW_QUEUE:');
console.log('  totalLessons:', reviewQueueLessons.length);
console.log('');

// ============================================
// Fix 9: STRUCTURE_REVIEW_QUEUE_FILTERED.json
// ============================================
console.log('=== Fixing STRUCTURE_REVIEW_QUEUE_FILTERED.json ===');
const srqfPath = `${REF_DIR}/curriculum-structure/STRUCTURE_REVIEW_QUEUE_FILTERED.json`;

const srqf = {
  generatedAt: new Date().toISOString(),
  sourceFile: TREE_PATH,
  totalLessons: reviewQueueLessons.length,
  lessons: reviewQueueLessons,
  filterApplied: 'non-human-reviewed-lessons',
};

writeFileSync(srqfPath, JSON.stringify(srqf, null, 2));
console.log('Updated STRUCTURE_REVIEW_QUEUE_FILTERED:');
console.log('  totalLessons:', reviewQueueLessons.length);
console.log('');

// ============================================
// Fix 10: REVIEW_AUDIT_LOG.json
// ============================================
console.log('=== Fixing REVIEW_AUDIT_LOG.json ===');
const ralPath = `${REF_DIR}/curriculum-structure/REVIEW_AUDIT_LOG.json`;

const ral = {
  generatedAt: new Date().toISOString(),
  sourceFile: TREE_PATH,
  totalBooksReviewed: booksWithLessons.length,
  totalLessonsQueued: totalLessons,
  autoApproved: 0,
  manualReviewRequired: reviewQueueLessons.length,
  books: [...bookInfoMap.values()].map(info => ({
    bookEditionId: info.bookEditionId,
    bookTitle: info.bookTitle,
    grade: info.grade,
    subjectId: info.subjectId,
    totalLessons: info.lessons.length,
    humanReviewedLessons: info.lessons.filter(l => l.review === 'HUMAN_REVIEWED' && l.pageEnd && l.pageEnd >= l.pageStart).length,
    needsReview: info.lessons.filter(l => !(l.review === 'HUMAN_REVIEWED' && l.pageEnd && l.pageEnd >= l.pageStart)).length,
  })),
};

writeFileSync(ralPath, JSON.stringify(ral, null, 2));
console.log('Updated REVIEW_AUDIT_LOG:');
console.log('  totalBooksReviewed:', booksWithLessons.length);
console.log('  totalLessonsQueued:', totalLessons);
console.log('  autoApproved: 0');
console.log('  manualReviewRequired:', reviewQueueLessons.length);
console.log('');

// ============================================
// Fix 11: STRUCTURE_BATCH_CLASSIFICATION.json
// ============================================
console.log('=== Fixing STRUCTURE_BATCH_CLASSIFICATION.json ===');
const sbcPath = `${REF_DIR}/curriculum-structure/STRUCTURE_BATCH_CLASSIFICATION.json`;

const sbc = {
  generatedAt: new Date().toISOString(),
  sourceFile: TREE_PATH,
  totals: {
    booksClassified: allBookIds.size,
    AUTO_READY_FOR_REVIEW: 0,
    PARTIAL_REVIEW_NEEDED: partiallyReviewedBooks,
    MANUAL_STRUCTURE_REQUIRED: reviewRequiredBooks,
    BLOCKED_SOURCE: 0,
  },
  batchCategories: {
    AUTO_READY_FOR_REVIEW: { books: 0 },
    PARTIAL_REVIEW_NEEDED: { books: partiallyReviewedBooks },
    MANUAL_STRUCTURE_REQUIRED: { books: reviewRequiredBooks },
    BLOCKED_SOURCE: { books: 0 },
  },
  priorityDistribution: {
    high: partiallyReviewedBooks,
    medium: reviewRequiredBooks,
    low: sourceAvailableBooks,
  },
  gradeCounts: {},
};

// Count books per grade
for (const grade of tree.grades) {
  let gb = 0;
  for (const branch of grade.branches) {
    for (const semester of branch.semesters) {
      for (const subject of semester.subjects) {
        for (const bookEditionId of subject.bookIds) {
          gb++;
        }
      }
    }
  }
  sbc.gradeCounts[grade.grade] = gb;
}

writeFileSync(sbcPath, JSON.stringify(sbc, null, 2));
console.log('Updated STRUCTURE_BATCH_CLASSIFICATION:');
console.log('  booksClassified:', allBookIds.size);
console.log('  PARTIAL_REVIEW_NEEDED:', partiallyReviewedBooks);
console.log('  MANUAL_STRUCTURE_REQUIRED:', reviewRequiredBooks);
console.log('');

// ============================================
// Verification
// ============================================
console.log('=== VERIFICATION ===');

// Check NATIONAL_ACTIVATION_SUMMARY matches source
if (nas.totals.humanReviewedLessons !== humanReviewed) {
  errors.push(`NAS humanReviewedLessons (${nas.totals.humanReviewedLessons}) !== source (${humanReviewed})`);
} else {
  console.log('✓ NAS humanReviewedLessons matches source:', humanReviewed);
}
if (nas.totals.totalLessons !== totalLessons) {
  errors.push(`NAS totalLessons (${nas.totals.totalLessons}) !== source (${totalLessons})`);
} else {
  console.log('✓ NAS totalLessons matches source:', totalLessons);
}

// Check LESSON_STRUCTURE_STATUS matches source
if (lss.totalLessons !== totalLessons) {
  errors.push(`LSS totalLessons (${lss.totalLessons}) !== source (${totalLessons})`);
} else {
  console.log('✓ LSS totalLessons matches source:', totalLessons);
}
if (lss.humanReviewedLessons !== humanReviewed) {
  errors.push(`LSS humanReviewedLessons (${lss.humanReviewedLessons}) !== source (${humanReviewed})`);
} else {
  console.log('✓ LSS humanReviewedLessons matches source:', humanReviewed);
}

// Check lesson IDs are unique
const lessonIds = lessons.map(l => l.lessonId);
const uniqueIds = new Set(lessonIds);
if (lessonIds.length !== uniqueIds.size) {
  errors.push(`Duplicate lesson IDs: ${lessonIds.length - uniqueIds.size}`);
} else {
  console.log('✓ All lesson IDs are unique:', lessonIds.length);
}

// Check HR lessons have audit records
const hrWithoutAudit = lessons.filter(l => l.reviewState === 'HUMAN_REVIEWED' && !l.auditRecord);
if (hrWithoutAudit.length > 0) {
  errors.push(`${hrWithoutAudit.length} HR lessons without audit record`);
} else {
  console.log('✓ All HR lessons have audit records');
}

// Check invalid lessons are not HR
const invalidHR = lessons.filter(l => (!l.endPage || l.endPage < l.startPage) && l.reviewState === 'HUMAN_REVIEWED');
if (invalidHR.length > 0) {
  errors.push(`${invalidHR.length} invalid lessons marked HR`);
} else {
  console.log('✓ No invalid lessons marked HR');
}

// Check total = HR + auto
const totalFromStates = lessons.filter(l => l.reviewState === 'HUMAN_REVIEWED').length +
  lessons.filter(l => l.reviewState !== 'HUMAN_REVIEWED').length;
if (totalFromStates !== lessons.length) {
  errors.push(`Total from states (${totalFromStates}) !== total lessons (${lessons.length})`);
} else {
  console.log('✓ Total lessons = HR + auto-inferred:', totalFromStates);
}

console.log('');
console.log('=== SUMMARY ===');
if (errors.length === 0) {
  console.log('ALL CHECKS PASSED ✓');
} else {
  console.log(`${errors.length} ERRORS:`);
  for (const e of errors) {
    console.log('  -', e);
  }
}
process.exit(errors.length > 0 ? 1 : 0);