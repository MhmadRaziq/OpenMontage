#!/usr/bin/env node
/**
 * Phase D Closure Step 8: Recompute all national activation manifests
 * with truthful activation semantics and real review data.
 *
 * Reads from Phase D Closure outputs:
 *   - NATIONAL_ACTIVATION_SUMMARY.json (corrected inventory)
 *   - LESSON_REVIEW_OVERLAY.json (HUMAN_REVIEWED lessons)
 *   - LESSON_READINESS.json (readiness states)
 *   - TERRA_CANARIES.json (pack identities)
 *   - DOCUMENT_CANARIES.json (document generation results)
 *   - PARTIAL_ACTIVATION_PROOF.json (partial activation demonstration)
 *
 * Zero provider calls — read-only regeneration from real data.
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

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

function resolveGradeBand(gradeId) {
  const m = /^grade-0?(\d+)$/i.exec(gradeId);
  if (!m) return null;
  const n = Number(m[1]);
  if (n >= 1 && n <= 4) return "grades-1-4";
  if (n >= 5 && n <= 7) return "grades-5-7";
  if (n >= 8 && n <= 10) return "grades-8-10";
  if (n >= 11 && n <= 12) return "grades-11-12";
  return null;
}

function cohortForGrade(gradeNum) {
  if (gradeNum >= 1 && gradeNum <= 4) return "grades-1-4";
  if (gradeNum >= 5 && gradeNum <= 7) return "grades-5-7";
  if (gradeNum >= 8 && gradeNum <= 10) return "grades-8-10";
  if (gradeNum >= 11 && gradeNum <= 12) return "grades-11-12";
  return null;
}

function main() {
  const treeContent = readFileSync(TREE_PATH, "utf-8");
  const tree = JSON.parse(treeContent);
  const summary = JSON.parse(readFileSync(`${OUT_DIR}/NATIONAL_ACTIVATION_SUMMARY.json`, "utf-8"));
  const overlay = JSON.parse(readFileSync(`${OUT_DIR}/LESSON_REVIEW_OVERLAY.json`, "utf-8"));
  const readiness = JSON.parse(readFileSync(`${OUT_DIR}/LESSON_READINESS.json`, "utf-8"));
  const terraCanaries = JSON.parse(readFileSync(`${OUT_DIR}/TERRA_CANARIES.json`, "utf-8"));
  const docCanaries = JSON.parse(readFileSync(`${OUT_DIR}/DOCUMENT_CANARIES.json`, "utf-8"));
  const partialProof = JSON.parse(readFileSync(`${OUT_DIR}/PARTIAL_ACTIVATION_PROOF.json`, "utf-8"));
  const cohort = JSON.parse(readFileSync(`${OUT_DIR}/FIRST_ACTIVATION_COHORT.json`, "utf-8"));

  mkdirSync(OUT_DIR, { recursive: true });

  // Build lesson review map
  const lessonReviewMap = new Map();
  for (const r of overlay.reviewedLessons) {
    lessonReviewMap.set(r.lessonId, r.reviewState);
  }

  // Build readiness map
  const readinessMap = new Map();
  for (const r of readiness.lessonReadiness) {
    readinessMap.set(r.lessonId, r);
  }

  // Build pack map from Terra canaries
  const packMap = new Map();
  for (const c of terraCanaries.canaries) {
    if (c.canaryProceeded && c.packIdentity) {
      packMap.set(c.lessonId, c);
    }
  }

  // ── BOOK_ACTIVATION_STATUS.json ──
  const bookStatusMap = new Map();
  for (const grade of tree.grades) {
    for (const branch of grade.branches) {
      const semesters = branch.semesters || [];
      for (const semester of semesters) {
        for (const subject of semester.subjects) {
          const archetypeId = SUBJECT_TO_ARCHETYPE.get(subject.id) || null;
          for (const bookEditionId of subject.bookIds) {
            const book = tree.books[bookEditionId];
            if (!book) continue;
            if (bookStatusMap.has(bookEditionId)) continue;

            const units = book.units || [];
            let totalLessons = 0;
            let humanReviewedLessons = 0;
            let autoInferredLessons = 0;

            for (const unit of units) {
              for (const lesson of unit.lessons || []) {
                totalLessons++;
                const state = lessonReviewMap.get(lesson.id) || lesson.review || "AUTO_EXTRACTED";
                if (state === "HUMAN_REVIEWED") humanReviewedLessons++;
                else autoInferredLessons++;
              }
            }

            // Determine activation status
            let activationStatus;
            if (units.length === 0 || totalLessons === 0) {
              activationStatus = book.file_verified ? "SOURCE_AVAILABLE" : "CATALOG_ONLY";
            } else if (humanReviewedLessons === 0 && autoInferredLessons > 0) {
              activationStatus = "REVIEW_REQUIRED";
            } else if (humanReviewedLessons > 0 && autoInferredLessons > 0) {
              activationStatus = "PARTIALLY_REVIEWED";
            } else if (humanReviewedLessons === totalLessons) {
              activationStatus = "GROUNDING_READY";
            } else {
              activationStatus = "REVIEW_REQUIRED";
            }

            bookStatusMap.set(bookEditionId, {
              bookEditionId,
              bookTitle: book.title,
              gradeId: grade.id,
              subjectId: subject.id,
              editionLabel: book.editionLabel,
              currentStatus: book.current_status,
              fileVerified: book.file_verified,
              subjectArchetypeId: archetypeId,
              gradeBandId: resolveGradeBand(grade.id),
              totalLessons,
              humanReviewedLessons,
              autoInferredLessons,
              activationStatus,
            });
          }
        }
      }
    }
  }

  const bookActivationStatus = {
    generatedAt: new Date().toISOString(),
    totalBooks: bookStatusMap.size,
    books: Array.from(bookStatusMap.values()),
  };
  writeFileSync(`${OUT_DIR}/BOOK_ACTIVATION_STATUS.json`, JSON.stringify(bookActivationStatus, null, 2));

  // ── LESSON_ACTIVATION_STATUS.json ──
  const lessonRecords = [];
  for (const [bookEditionId, book] of Object.entries(tree.books)) {
    const units = book.units || [];
    for (const unit of units) {
      for (const lesson of unit.lessons || []) {
        const reviewState = lessonReviewMap.get(lesson.id) || lesson.review || "AUTO_EXTRACTED";
        const readiness = readinessMap.get(lesson.id);
        const pack = packMap.get(lesson.id);

        lessonRecords.push({
          lessonId: lesson.id,
          bookEditionId,
          unitId: unit.id,
          unitTitle: unit.title,
          lessonTitle: lesson.title,
          pageStart: lesson.pageStart,
          pageEnd: lesson.pageEnd,
          reviewState,
          readiness: readiness ? readiness.readiness : "NEEDS_REVIEW",
          hasSource: lesson.hasSource === true,
          pageBoundsValid: lesson.pageStart != null && lesson.pageEnd != null && lesson.pageEnd >= lesson.pageStart,
          sourceFingerprint: readiness ? readiness.sourceFingerprint : undefined,
          packIdentity: pack ? pack.packIdentity : undefined,
          packValidation: pack ? pack.packValidation : undefined,
          hasValidPack: pack ? pack.packValidation.validationPassed : false,
        });
      }
    }
  }

  const lessonActivationStatus = {
    generatedAt: new Date().toISOString(),
    totalLessons: lessonRecords.length,
    lessons: lessonRecords,
  };
  writeFileSync(`${OUT_DIR}/LESSON_ACTIVATION_STATUS.json`, JSON.stringify(lessonActivationStatus, null, 2));

  // ── ACTIVATION_BLOCKERS.json ──
  const blockers = [];
  for (const grade of tree.grades) {
    for (const branch of grade.branches) {
      const semesters = branch.semesters || [];
      for (const semester of semesters) {
        for (const subject of semester.subjects) {
          const archetypeId = SUBJECT_TO_ARCHETYPE.get(subject.id) || null;
          for (const assignmentId of subject.assignmentIds) {
            const assignment = tree.assignments[assignmentId];
            const bookEditionId = assignment.bookEditionId;
            const book = tree.books[bookEditionId];
            if (!book) continue;

            let blockerReason = null;
            if (!archetypeId) blockerReason = "No subject archetype mapping";
            else if (book.current_status !== "CURRENT_CONFIRMED") blockerReason = `Book status: ${book.current_status}`;
            else if (!book.file_verified) blockerReason = "File not verified";

            if (blockerReason) {
              blockers.push({
                assignmentId,
                gradeId: grade.id,
                subjectId: subject.id,
                branchId: branch.id,
                bookEditionId,
                blockerReason,
              });
            }
          }
        }
      }
    }
  }

  const activationBlockers = {
    generatedAt: new Date().toISOString(),
    totalBlockers: blockers.length,
    blockersByReason: Object.fromEntries(
      Object.entries(
        blockers.reduce((acc, b) => {
          acc[b.blockerReason] = (acc[b.blockerReason] || 0) + 1;
          return acc;
        }, {})
      )
    ),
    blockers,
  };
  writeFileSync(`${OUT_DIR}/ACTIVATION_BLOCKERS.json`, JSON.stringify(activationBlockers, null, 2));

  // ── SUBJECT_PROFILE_COVERAGE.json ──
  const subjectCoverage = {};
  for (const grade of tree.grades) {
    for (const branch of grade.branches) {
      const semesters = branch.semesters || [];
      for (const semester of semesters) {
        for (const subject of semester.subjects) {
          const archetypeId = SUBJECT_TO_ARCHETYPE.get(subject.id) || null;
          if (!subjectCoverage[subject.id]) {
            subjectCoverage[subject.id] = {
              subjectId: subject.id,
              archetypeId,
              hasProfile: archetypeId !== null,
              totalAssignments: 0,
              activatedAssignments: 0,
              blockedAssignments: 0,
              sourceAvailableAssignments: 0,
              reviewRequiredAssignments: 0,
              partiallyReviewedAssignments: 0,
              books: new Set(),
            };
          }
          const sc = subjectCoverage[subject.id];
          sc.totalAssignments++;
          sc.books.add(subject.bookIds[0]); // Use first book as representative
        }
      }
    }
  }
  // Assign activation states
  for (const grade of tree.grades) {
    for (const branch of grade.branches) {
      const semesters = branch.semesters || [];
      for (const semester of semesters) {
        for (const subject of semester.subjects) {
          for (const assignmentId of subject.assignmentIds) {
            const assignment = tree.assignments[assignmentId];
            const bookEditionId = assignment.bookEditionId;
            const book = tree.books[bookEditionId];
            if (!book) continue;
            const sc = subjectCoverage[subject.id];
            const units = book.units || [];
            let humanReviewedLessons = 0;
            let autoInferredLessons = 0;
            for (const unit of units) {
              for (const lesson of unit.lessons || []) {
                const state = lessonReviewMap.get(lesson.id) || lesson.review || "AUTO_EXTRACTED";
                if (state === "HUMAN_REVIEWED") humanReviewedLessons++;
                else autoInferredLessons++;
              }
            }
            let status;
            if (units.length === 0 || autoInferredLessons === 0) {
              status = book.file_verified ? "SOURCE_AVAILABLE" : "CATALOG_ONLY";
            } else if (humanReviewedLessons === 0) {
              status = "REVIEW_REQUIRED";
            } else if (humanReviewedLessons > 0 && autoInferredLessons > 0) {
              status = "PARTIALLY_REVIEWED";
            } else {
              status = "GROUNDING_READY";
            }
            if (status === "SOURCE_AVAILABLE") sc.sourceAvailableAssignments++;
            else if (status === "REVIEW_REQUIRED") sc.reviewRequiredAssignments++;
            else if (status === "PARTIALLY_REVIEWED") sc.partiallyReviewedAssignments++;
          }
        }
      }
    }
  }

  for (const [k, v] of Object.entries(subjectCoverage)) {
    v.bookCount = v.books.size;
    delete v.books;
  }

  const subjectProfileCoverage = {
    generatedAt: new Date().toISOString(),
    totalSubjects: Object.keys(subjectCoverage).length,
    subjectsWithProfile: Object.values(subjectCoverage).filter(s => s.hasProfile).length,
    subjectsWithoutProfile: Object.values(subjectCoverage).filter(s => !s.hasProfile).length,
    coverage: Object.values(subjectCoverage),
  };
  writeFileSync(`${OUT_DIR}/SUBJECT_PROFILE_COVERAGE.json`, JSON.stringify(subjectProfileCoverage, null, 2));

  // ── ASSESSMENT_PROFILE_COVERAGE.json ──
  const ARCHETYPE_CAPABILITIES = {
    "EARLY_PRIMARY": { supportedDocumentTypes: ["worksheet", "lesson_plan"], supportedAssessmentTypes: [] },
    "LANGUAGE_ARABIC": { supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"], supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"] },
    "LANGUAGE_ENGLISH": { supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"], supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"] },
    "MATHEMATICS": { supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"], supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"] },
    "SCIENCE": { supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"], supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"] },
    "HUMANITIES_SOCIAL": { supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"], supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"] },
    "ISLAMIC_STUDIES": { supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"], supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"] },
    "COMPUTER_TECHNOLOGY": { supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"], supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"] },
    "VOCATIONAL_THEORY": { supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"], supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"] },
    "VOCATIONAL_PRACTICAL": { supportedDocumentTypes: ["worksheet", "exam"], supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"] },
    "PROGRAMMING_PRACTICAL": { supportedDocumentTypes: ["worksheet", "exam"], supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"] },
  };

  const assessmentCoverage = {};
  for (const bookEntry of cohort.books) {
    const arch = bookEntry.archetypeId;
    if (!assessmentCoverage[arch]) {
      assessmentCoverage[arch] = {
        archetypeId: arch,
        ...ARCHETYPE_CAPABILITIES[arch],
        booksInCohort: 0,
        booksWithStructure: 0,
        booksWithReadyLessons: 0,
        applicableTools: [],
      };
    }
    const ac = assessmentCoverage[arch];
    ac.booksInCohort++;
    if (bookEntry.hasLessonStructure) ac.booksWithStructure++;
    // Count ready lessons from readiness data
    const book = tree.books[bookEntry.bookEditionId];
    if (book) {
      let readyLessons = 0;
      for (const unit of book.units || []) {
        for (const lesson of unit.lessons || []) {
          const r = readinessMap.get(lesson.id);
          if (r && (r.readiness === "READY_ON_DEMAND" || r.readiness === "READY_NO_PROVIDER")) readyLessons++;
        }
      }
      if (readyLessons > 0) ac.booksWithReadyLessons++;
    }
    // Applicable tools: if book has ready lessons, all supported types; otherwise worksheet only
    if (ac.booksWithReadyLessons > 0) {
      ac.applicableTools = [...ac.supportedDocumentTypes];
    } else {
      ac.applicableTools = ["worksheet"];
    }
  }

  const assessmentProfileCoverage = {
    generatedAt: new Date().toISOString(),
    totalArchetypes: Object.keys(assessmentCoverage).length,
    coverage: Object.values(assessmentCoverage),
  };
  writeFileSync(`${OUT_DIR}/ASSESSMENT_PROFILE_COVERAGE.json`, JSON.stringify(assessmentProfileCoverage, null, 2));

  // ── ACTIVATION_COHORT_STATUS.json ──
  const cohortStatus = {};
  const cohorts = ["grades-1-4", "grades-5-7", "grades-8-10", "grades-11-12-academic", "grades-11-12-vocational"];
  for (const c of cohorts) {
    cohortStatus[c] = {
      cohortId: c,
      grades: c === "grades-1-4" ? [1,2,3,4] : c === "grades-5-7" ? [5,6,7] : c === "grades-8-10" ? [8,9,10] : [11,12],
      totalAssignments: 0,
      sourceAvailableAssignments: 0,
      reviewRequiredAssignments: 0,
      partiallyReviewedAssignments: 0,
      activatedAssignments: 0,
      totalLessons: 0,
      humanReviewedLessons: 0,
    };
  }

  for (const grade of tree.grades) {
    const gradeNum = grade.grade;
    let cohortId = null;
    if (gradeNum >= 1 && gradeNum <= 4) cohortId = "grades-1-4";
    else if (gradeNum >= 5 && gradeNum <= 7) cohortId = "grades-5-7";
    else if (gradeNum >= 8 && gradeNum <= 10) cohortId = "grades-8-10";
    else if (gradeNum >= 11 && gradeNum <= 12) {
      // Need branch info; use subject archetype as hint
      cohortId = "grades-11-12-academic"; // default
    }

    if (!cohortId || !cohortStatus[cohortId]) continue;

    for (const branch of grade.branches) {
      const semesters = branch.semesters || [];
      for (const semester of semesters) {
        for (const subject of semester.subjects) {
          // Refine academic vs vocational for 11-12
          if (gradeNum >= 11 && gradeNum <= 12) {
            const arch = SUBJECT_TO_ARCHETYPE.get(subject.id);
            if (arch === "VOCATIONAL_THEORY" || arch === "VOCATIONAL_PRACTICAL" || arch === "PROGRAMMING_PRACTICAL" || arch === "COMPUTER_TECHNOLOGY") {
              cohortId = "grades-11-12-vocational";
            } else {
              cohortId = "grades-11-12-academic";
            }
          }

          for (const assignmentId of subject.assignmentIds) {
            const assignment = tree.assignments[assignmentId];
            const bookEditionId = assignment.bookEditionId;
            const book = tree.books[bookEditionId];
            if (!book) continue;

            const cs = cohortStatus[cohortId];
            cs.totalAssignments++;

            const units = book.units || [];
            let humanReviewedLessons = 0;
            let totalLessons = 0;
            for (const unit of units) {
              for (const lesson of unit.lessons || []) {
                totalLessons++;
                const state = lessonReviewMap.get(lesson.id) || lesson.review || "AUTO_EXTRACTED";
                if (state === "HUMAN_REVIEWED") humanReviewedLessons++;
              }
            }
            cs.totalLessons += totalLessons;
            cs.humanReviewedLessons += humanReviewedLessons;

            let status;
            if (units.length === 0 || totalLessons === 0) {
              status = book.file_verified ? "SOURCE_AVAILABLE" : "CATALOG_ONLY";
            } else if (humanReviewedLessons === 0) {
              status = "REVIEW_REQUIRED";
            } else if (humanReviewedLessons > 0 && totalLessons > humanReviewedLessons) {
              status = "PARTIALLY_REVIEWED";
            } else {
              status = "GROUNDING_READY";
            }

            if (status === "SOURCE_AVAILABLE") cs.sourceAvailableAssignments++;
            else if (status === "REVIEW_REQUIRED") cs.reviewRequiredAssignments++;
            else if (status === "PARTIALLY_REVIEWED") cs.partiallyReviewedAssignments++;
            else if (status === "GROUNDING_READY") cs.activatedAssignments++;
          }
        }
      }
    }
  }

  for (const [c, cs] of Object.entries(cohortStatus)) {
    cs.activationRate = cs.totalAssignments > 0 ? ((cs.activatedAssignments / cs.totalAssignments) * 100).toFixed(2) + "%" : "0%";
  }

  const activationCohortStatus = {
    generatedAt: new Date().toISOString(),
    cohorts: Object.values(cohortStatus),
  };
  writeFileSync(`${OUT_DIR}/ACTIVATION_COHORT_STATUS.json`, JSON.stringify(activationCohortStatus, null, 2));

  console.log("All manifests regenerated with truthful semantics:");
  console.log("  - BOOK_ACTIVATION_STATUS.json");
  console.log("  - LESSON_ACTIVATION_STATUS.json");
  console.log("  - ACTIVATION_BLOCKERS.json");
  console.log("  - SUBJECT_PROFILE_COVERAGE.json");
  console.log("  - ASSESSMENT_PROFILE_COVERAGE.json");
  console.log("  - ACTIVATION_COHORT_STATUS.json");
}

main();
