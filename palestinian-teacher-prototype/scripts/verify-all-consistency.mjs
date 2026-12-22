#!/usr/bin/env node
/**
 * Comprehensive consistency verification across all activation/structure manifests.
 * Source of truth: TEACHER-LIBRARY-TREE.json
 */

import { readFileSync, existsSync } from 'node:fs';

const TREE_PATH = 'curriculum-final/TEACHER-LIBRARY-TREE.json';
const REF_DIR = 'reference/production';
const errors = [];
const warnings = [];

// Load source catalog
const tree = JSON.parse(readFileSync(TREE_PATH, 'utf-8'));

// Build source-of-truth data
const allBookIds = new Set();
const bookInfoMap = new Map();

for (const grade of tree.grades) {
  for (const branch of grade.branches) {
    for (const semester of branch.semesters) {
      for (const subject of semester.subjects) {
        for (const bookEditionId of subject.bookIds) {
          allBookIds.add(bookEditionId);
          if (bookInfoMap.has(bookEditionId)) continue;
          const book = tree.books[bookEditionId];
          if (!book) continue;
          const lessons = [];
          if (book.units) {
            for (const unit of book.units) {
              if (unit.lessons) {
                for (const lesson of unit.lessons) {
                  lessons.push({ lessonId: lesson.id, review: lesson.review, pageStart: lesson.pageStart, pageEnd: lesson.pageEnd });
                }
              }
            }
          }
          bookInfoMap.set(bookEditionId, { grade: grade.grade, subjectId: subject.subjectId, lessons });
        }
      }
    }
  }
}

const allLessons = [];
for (const info of bookInfoMap.values()) {
  allLessons.push(...info.lessons);
}
const totalLessons = allLessons.length;
const validHRLessons = allLessons.filter(l => l.review === 'HUMAN_REVIEWED' && l.pageEnd && l.pageEnd >= l.pageStart).length;
const invalidLessons = allLessons.filter(l => !l.pageEnd || l.pageEnd < l.pageStart).length;
const booksWithLessons = [...bookInfoMap.values()].filter(b => b.lessons.length > 0).length;

console.log('=== SOURCE OF TRUTH ===');
console.log('Unique books:', allBookIds.size);
console.log('Total lessons:', totalLessons);
console.log('Valid HR lessons:', validHRLessons);
console.log('Invalid page-bound lessons:', invalidLessons);
console.log('Books with lessons:', booksWithLessons);
console.log('');

// ============================================
// Check each manifest file
// ============================================

function checkJSON(name, path, checks) {
  if (!existsSync(path)) {
    warnings.push(name + ': FILE NOT FOUND at ' + path);
    return;
  }
  let d;
  try {
    d = JSON.parse(readFileSync(path, 'utf-8'));
  } catch (e) {
    errors.push(name + ': failed to parse - ' + e.message);
    return;
  }
  for (const [label, fn] of Object.entries(checks)) {
    let result;
    try {
      result = fn(d);
    } catch (e) {
      errors.push(name + ': ' + label + ' - threw error: ' + e.message);
      continue;
    }
    if (result !== true) {
      errors.push(name + ': ' + label + ' - ' + result);
    }
  }
}

// 1. NATIONAL_ACTIVATION_SUMMARY.json
checkJSON('NATIONAL_ACTIVATION_SUMMARY', REF_DIR + '/curriculum-activation/NATIONAL_ACTIVATION_SUMMARY.json', {
  'totalLessons matches source': function(d) {
    return d.totals.totalLessons === totalLessons ? true : 'got ' + d.totals.totalLessons + ', expected ' + totalLessons;
  },
  'humanReviewedLessons matches source': function(d) {
    return d.totals.humanReviewedLessons === validHRLessons ? true : 'got ' + d.totals.humanReviewedLessons + ', expected ' + validHRLessons;
  },
  'autoInferredLessons = total - HR': function(d) {
    return d.totals.autoInferredLessons === (totalLessons - validHRLessons) ? true : 'got ' + d.totals.autoInferredLessons + ', expected ' + (totalLessons - validHRLessons);
  },
  'ACTIVATED is 0': function(d) {
    return d.activationStateDistribution.ACTIVATED === 0 ? true : 'got ' + d.activationStateDistribution.ACTIVATED;
  },
  'errors array is empty': function(d) {
    return d.errors.length === 0 ? true : 'got ' + d.errors.length + ' errors';
  },
});

// 2. LESSON_STRUCTURE_STATUS.json
checkJSON('LESSON_STRUCTURE_STATUS', REF_DIR + '/curriculum-structure/LESSON_STRUCTURE_STATUS.json', {
  'totalLessons matches source': function(d) {
    return d.totalLessons === totalLessons ? true : 'got ' + d.totalLessons + ', expected ' + totalLessons;
  },
  'humanReviewedLessons matches source': function(d) {
    return d.humanReviewedLessons === validHRLessons ? true : 'got ' + d.humanReviewedLessons + ', expected ' + validHRLessons;
  },
  'lesson count matches totalLessons': function(d) {
    return d.lessons.length === d.totalLessons ? true : 'got ' + d.lessons.length + ' lessons, expected ' + d.totalLessons;
  },
  'lesson IDs are unique': function(d) {
    const ids = d.lessons.map(function(l) { return l.lessonId; });
    return new Set(ids).size === ids.length ? true : 'duplicate IDs: ' + (ids.length - new Set(ids).size);
  },
  'HR lessons have audit records': function(d) {
    const hr = d.lessons.filter(function(l) { return l.reviewState === 'HUMAN_REVIEWED'; });
    const noAudit = hr.filter(function(l) { return !l.auditRecord; });
    return noAudit.length === 0 ? true : noAudit.length + ' HR lessons without audit record';
  },
  'no invalid lessons marked HR': function(d) {
    const invalidHR = d.lessons.filter(function(l) { return (!l.endPage || l.endPage < l.startPage) && l.reviewState === 'HUMAN_REVIEWED'; });
    return invalidHR.length === 0 ? true : invalidHR.length + ' invalid lessons marked HR';
  },
});

// 3. INFERRED_STRUCTURE.json
checkJSON('INFERRED_STRUCTURE', REF_DIR + '/curriculum-structure/INFERRED_STRUCTURE.json', {
  'totalLessonsInferred matches source': function(d) {
    return d.totals.totalLessonsInferred === totalLessons ? true : 'got ' + d.totals.totalLessonsInferred + ', expected ' + totalLessons;
  },
  'books count': function(d) {
    return d.books.length === allBookIds.size ? true : 'got ' + d.books.length + ' books, expected ' + allBookIds.size;
  },
  'all lesson IDs defined': function(d) {
    let undefinedCount = 0;
    for (const b of d.books) {
      for (const l of b.lessons) {
        if (!l.lessonId) undefinedCount++;
      }
    }
    return undefinedCount === 0 ? true : undefinedCount + ' lessons with undefined ID';
  },
});

// 4. STRUCTURE_CONFIDENCE.json
checkJSON('STRUCTURE_CONFIDENCE', REF_DIR + '/curriculum-structure/STRUCTURE_CONFIDENCE.json', {
  'HUMAN_REVIEWED matches source': function(d) {
    return d.distribution.HUMAN_REVIEWED === validHRLessons ? true : 'got ' + d.distribution.HUMAN_REVIEWED + ', expected ' + validHRLessons;
  },
  'total distribution sums to total lessons': function(d) {
    const sum = Object.values(d.distribution).reduce(function(a, b) { return a + b; }, 0);
    return sum === totalLessons ? true : 'sum=' + sum + ', expected=' + totalLessons;
  },
});

// 5. UPDATED_ACTIVATION_SUMMARY.json
checkJSON('UPDATED_ACTIVATION_SUMMARY', REF_DIR + '/curriculum-structure/UPDATED_ACTIVATION_SUMMARY.json', {
  'totalLessons matches source': function(d) {
    return d.totals.totalLessons === totalLessons ? true : 'got ' + d.totals.totalLessons + ', expected ' + totalLessons;
  },
  'humanReviewedLessons matches source': function(d) {
    return d.totals.humanReviewedLessons === validHRLessons ? true : 'got ' + d.totals.humanReviewedLessons + ', expected ' + validHRLessons;
  },
});

// 6. BOOK_STRUCTURE_STATUS.json
checkJSON('BOOK_STRUCTURE_STATUS', REF_DIR + '/curriculum-structure/BOOK_STRUCTURE_STATUS.json', {
  'totalBooks matches unique books': function(d) {
    return d.totalBooks === allBookIds.size ? true : 'got ' + d.totalBooks + ', expected ' + allBookIds.size;
  },
  'books array length matches totalBooks': function(d) {
    return d.books.length === d.totalBooks ? true : 'got ' + d.books.length + ', expected ' + d.totalBooks;
  },
});

// 7. LESSON_ACTIVATION_STATUS.json
checkJSON('LESSON_ACTIVATION_STATUS', REF_DIR + '/curriculum-activation/LESSON_ACTIVATION_STATUS.json', {
  'totalLessons matches source': function(d) {
    return d.totalLessons === totalLessons ? true : 'got ' + d.totalLessons + ', expected ' + totalLessons;
  },
  'lessons array length matches totalLessons': function(d) {
    return d.lessons.length === d.totalLessons ? true : 'got ' + d.lessons.length + ', expected ' + d.totalLessons;
  },
});

// 8. LESSON_READINESS.json
checkJSON('LESSON_READINESS', REF_DIR + '/curriculum-activation/LESSON_READINESS.json', {
  'totalLessons matches source': function(d) {
    return d.summary.totalLessons === totalLessons ? true : 'got ' + d.summary.totalLessons + ', expected ' + totalLessons;
  },
  'readyOnDemand <= humanReviewed': function(d) {
    return d.summary.readyOnDemand <= validHRLessons ? true : 'readyOnDemand=' + d.summary.readyOnDemand + ' > HR=' + validHRLessons;
  },
});

// 9. STRUCTURE_SOURCE_INVENTORY.json
checkJSON('STRUCTURE_SOURCE_INVENTORY', REF_DIR + '/curriculum-structure/STRUCTURE_SOURCE_INVENTORY.json', {
  'totalBooks matches source': function(d) {
    return d.totals.totalBooks === allBookIds.size ? true : 'got ' + d.totals.totalBooks + ', expected ' + allBookIds.size;
  },
});

// ============================================
// Cross-file consistency checks
// ============================================
console.log('=== CROSS-FILE CONSISTENCY ===');

const nas = JSON.parse(readFileSync(REF_DIR + '/curriculum-activation/NATIONAL_ACTIVATION_SUMMARY.json', 'utf-8'));
const lss = JSON.parse(readFileSync(REF_DIR + '/curriculum-structure/LESSON_STRUCTURE_STATUS.json', 'utf-8'));
const sc = JSON.parse(readFileSync(REF_DIR + '/curriculum-structure/STRUCTURE_CONFIDENCE.json', 'utf-8'));
const uas = JSON.parse(readFileSync(REF_DIR + '/curriculum-structure/UPDATED_ACTIVATION_SUMMARY.json', 'utf-8'));

// NAS vs LSS
if (nas.totals.totalLessons !== lss.totalLessons) {
  errors.push('Cross-file: NAS totalLessons !== LSS totalLessons');
} else {
  console.log('✓ NAS totalLessons === LSS totalLessons: ' + nas.totals.totalLessons);
}
if (nas.totals.humanReviewedLessons !== lss.humanReviewedLessons) {
  errors.push('Cross-file: NAS humanReviewedLessons !== LSS humanReviewedLessons');
} else {
  console.log('✓ NAS humanReviewedLessons === LSS humanReviewedLessons: ' + nas.totals.humanReviewedLessons);
}

// NAS vs SC
if (nas.totals.humanReviewedLessons !== sc.distribution.HUMAN_REVIEWED) {
  errors.push('Cross-file: NAS humanReviewedLessons !== SC HUMAN_REVIEWED');
} else {
  console.log('✓ NAS humanReviewedLessons === SC HUMAN_REVIEWED: ' + sc.distribution.HUMAN_REVIEWED);
}

// NAS vs UAS
if (nas.totals.totalLessons !== uas.totals.totalLessons) {
  errors.push('Cross-file: NAS totalLessons !== UAS totalLessons');
} else {
  console.log('✓ NAS totalLessons === UAS totalLessons: ' + nas.totals.totalLessons);
}
if (nas.totals.humanReviewedLessons !== uas.totals.humanReviewedLessons) {
  errors.push('Cross-file: NAS humanReviewedLessons !== UAS humanReviewedLessons');
} else {
  console.log('✓ NAS humanReviewedLessons === UAS humanReviewedLessons: ' + uas.totals.humanReviewedLessons);
}

// ============================================
// Summary
// ============================================
console.log('');
console.log('=== VERIFICATION SUMMARY ===');
if (errors.length === 0 && warnings.length === 0) {
  console.log('ALL CHECKS PASSED');
} else {
  if (errors.length > 0) {
    console.log(errors.length + ' ERRORS:');
    for (const e of errors) console.log('  - ' + e);
  }
  if (warnings.length > 0) {
    console.log(warnings.length + ' WARNINGS:');
    for (const w of warnings) console.log('  - ' + w);
  }
}
process.exit(errors.length > 0 ? 1 : 0);