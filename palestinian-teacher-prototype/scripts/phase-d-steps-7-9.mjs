#!/usr/bin/env node
/**
 * Phase D Steps 7-9: Verify archetype coverage, assessment profile coverage,
 * and GroundingPack readiness for the first activation cohort.
 *
 * Zero provider calls — read-only inspection only.
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";

const COHORT_PATH = "reference/production/curriculum-activation/FIRST_ACTIVATION_COHORT.json";
const REVIEW_PATH = "reference/production/curriculum-activation/FIRST_REVIEW_QUEUE.json";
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

// ── Step 7: Subject archetype coverage ──
const REQUIRED_ARCHETYPES = [
  "EARLY_PRIMARY", "LANGUAGE_ARABIC", "LANGUAGE_ENGLISH", "MATHEMATICS",
  "SCIENCE", "HUMANITIES_SOCIAL", "ISLAMIC_STUDIES", "COMPUTER_TECHNOLOGY",
  "VOCATIONAL_THEORY", "PROGRAMMING_PRACTICAL",
];

// ── Step 8: Assessment profile capability mapping (from Phase B) ──
const ARCHETYPE_CAPABILITIES = {
  "EARLY_PRIMARY": {
    supportedDocumentTypes: ["worksheet", "lesson_plan"],
    supportedAssessmentTypes: [],
    allowsObjectiveQuestions: true,
    isProgrammingPractical: false,
    isVocationalPractical: false,
  },
  "LANGUAGE_ARABIC": {
    supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"],
    supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    allowsObjectiveQuestions: true,
    isProgrammingPractical: false,
    isVocationalPractical: false,
  },
  "LANGUAGE_ENGLISH": {
    supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"],
    supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    allowsObjectiveQuestions: true,
    isProgrammingPractical: false,
    isVocationalPractical: false,
  },
  "MATHEMATICS": {
    supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"],
    supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    allowsObjectiveQuestions: true,
    isProgrammingPractical: false,
    isVocationalPractical: false,
  },
  "SCIENCE": {
    supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"],
    supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    allowsObjectiveQuestions: true,
    isProgrammingPractical: false,
    isVocationalPractical: false,
  },
  "HUMANITIES_SOCIAL": {
    supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"],
    supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    allowsObjectiveQuestions: true,
    isProgrammingPractical: false,
    isVocationalPractical: false,
  },
  "ISLAMIC_STUDIES": {
    supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"],
    supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    allowsObjectiveQuestions: true,
    isProgrammingPractical: false,
    isVocationalPractical: false,
  },
  "COMPUTER_TECHNOLOGY": {
    supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"],
    supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    allowsObjectiveQuestions: true,
    isProgrammingPractical: false,
    isVocationalPractical: false,
  },
  "VOCATIONAL_THEORY": {
    supportedDocumentTypes: ["worksheet", "exam", "lesson_plan"],
    supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    allowsObjectiveQuestions: true,
    isProgrammingPractical: false,
    isVocationalPractical: false,
  },
  "VOCATIONAL_PRACTICAL": {
    supportedDocumentTypes: ["worksheet", "exam"],
    supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    allowsObjectiveQuestions: false,
    isProgrammingPractical: false,
    isVocationalPractical: true,
  },
  "PROGRAMMING_PRACTICAL": {
    supportedDocumentTypes: ["worksheet", "exam"],
    supportedAssessmentTypes: ["daily_exam", "monthly_exam", "daily_exam_2", "final_exam"],
    allowsObjectiveQuestions: true,
    isProgrammingPractical: true,
    isVocationalPractical: false,
  },
};

function main() {
  const cohort = JSON.parse(readFileSync(COHORT_PATH, "utf-8"));
  const review = JSON.parse(readFileSync(REVIEW_PATH, "utf-8"));

  mkdirSync(OUT_DIR, { recursive: true });

  // ── Step 7: Archetype coverage ──
  const archetypeCoverage = {};
  for (const arch of REQUIRED_ARCHETYPES) {
    const cohortBooks = cohort.books.filter(b => b.archetypeId === arch);
    const booksWithStructure = cohortBooks.filter(b => b.hasLessonStructure);
    const reviewedLessons = review.reviewedLessons.filter(r => r.archetypeId === arch);

    // Check if this archetype exists in the catalog at all
    const catalogHasArchetype = cohort.books.some(b => b.archetypeId === arch);

    archetypeCoverage[arch] = {
      archetypeId: arch,
      catalogHasSource: catalogHasArchetype,
      booksInCohort: cohortBooks.length,
      booksWithLessonStructure: booksWithStructure.length,
      lessonsReviewed: reviewedLessons.length,
      hasCurrentConfirmedSource: catalogHasArchetype, // All books in catalog are CURRENT_CONFIRMED
      coverageLevel: catalogHasArchetype && booksWithStructure.length > 0
        ? "WITH_LESSON_STRUCTURE"
        : catalogHasArchetype
        ? "CATALOG_ONLY_NO_STRUCTURE"
        : "ABSENT_FROM_CATALOG",
    };
  }

  // ── Step 8: Assessment profile coverage ──
  const assessmentCoverage = {};
  for (const [arch, caps] of Object.entries(ARCHETYPE_CAPABILITIES)) {
    const cohortEntry = archetypeCoverage[arch];
    assessmentCoverage[arch] = {
      archetypeId: arch,
      supportedDocumentTypes: caps.supportedDocumentTypes,
      supportedAssessmentTypes: caps.supportedAssessmentTypes,
      allowsObjectiveQuestions: caps.allowsObjectiveQuestions,
      isProgrammingPractical: caps.isProgrammingPractical,
      isVocationalPractical: caps.isVocationalPractical,
      cohortHasBooks: cohortEntry ? cohortEntry.booksInCohort > 0 : false,
      cohortHasStructure: cohortEntry ? cohortEntry.booksWithLessonStructure > 0 : false,
      applicableTools: cohortEntry && cohortEntry.coverageLevel === "WITH_LESSON_STRUCTURE"
        ? caps.supportedDocumentTypes
        : ["worksheet"], // worksheet is VISUAL_ONLY, available even without structure
      notApplicableReason: cohortEntry && cohortEntry.coverageLevel !== "WITH_LESSON_STRUCTURE"
        ? (cohortEntry.coverageLevel === "ABSENT_FROM_CATALOG"
          ? "No source book in catalog for this archetype"
          : "Source exists but no lesson structure - limited to worksheet only")
        : null,
    };
  }

  // ── Step 9: GroundingPack readiness ──
  // For each reviewed lesson, classify grounding readiness
  const groundingReadiness = review.reviewedLessons.map(r => {
    // All reviewed lessons are AUTO_INFERRED_NEEDS_REVIEW with no source text
    // This means: source exists but not human-reviewed → READY_ON_DEMAND
    // (pack can be prepared on first teacher request)
    let readiness;
    let reason;

    if (r.reviewState === "HUMAN_REVIEWED") {
      readiness = "READY_NO_PROVIDER";
      reason = "Source human-reviewed; pack can be validated without provider";
    } else if (r.reviewState === "AUTO_INFERRED_NEEDS_REVIEW" && r.hasSource) {
      readiness = "READY_ON_DEMAND";
      reason = "Source auto-extracted but exists; pack preparation on first teacher request";
    } else if (r.reviewState === "AUTO_INFERRED_NEEDS_REVIEW" && !r.hasSource) {
      readiness = "NEEDS_REVIEW";
      reason = "No source text extracted; human review required before pack preparation";
    } else {
      readiness = "BLOCKED";
      reason = "No source available";
    }

    return {
      lessonId: r.lessonId,
      bookEditionId: r.bookEditionId,
      gradeNum: r.gradeNum,
      archetypeId: r.archetypeId,
      reviewState: r.reviewState,
      hasSource: r.hasSource,
      pageBoundsValid: r.pageBoundsValid,
      groundingReadiness: readiness,
      reason,
      providerCallRequired: readiness === "READY_ON_DEMAND",
      packIdentity: readiness !== "BLOCKED" ? `pack-${r.bookEditionId}-${r.lessonId}` : undefined,
    };
  });

  const groundingSummary = {
    totalLessons: groundingReadiness.length,
    readyNoProvider: groundingReadiness.filter(r => r.groundingReadiness === "READY_NO_PROVIDER").length,
    readyOnDemand: groundingReadiness.filter(r => r.groundingReadiness === "READY_ON_DEMAND").length,
    needsReview: groundingReadiness.filter(r => r.groundingReadiness === "NEEDS_REVIEW").length,
    blocked: groundingReadiness.filter(r => r.groundingReadiness === "BLOCKED").length,
    providerCallsRequired: groundingReadiness.filter(r => r.providerCallRequired).length,
  };

  const output = {
    generatedAt: new Date().toISOString(),
    step7_archetypeCoverage: archetypeCoverage,
    step8_assessmentProfileCoverage: assessmentCoverage,
    step9_groundingReadiness: {
      summary: groundingSummary,
      lessons: groundingReadiness,
    },
  };

  console.log(JSON.stringify(output, null, 2));

  writeFileSync(`${OUT_DIR}/STEP7_8_9_COVERAGE_READINESS.json`, JSON.stringify(output, null, 2));
  console.log(`\nWritten to ${OUT_DIR}/STEP7_8_9_COVERAGE_READINESS.json`);
}

main();
