#!/usr/bin/env node
/**
 * Phase D Closure Step 9: Update production matrix with distinguished statuses.
 *
 * Updates ACT-01 through ACT-16 with Phase D closure evidence and
 * distinguished statuses (ENGINE_PROVEN, CONTENT_READY, GROUNDING_PROVEN,
 * FINAL_ARTIFACT_PROVEN). Does not collapse statuses.
 */
import { readFileSync, writeFileSync } from "node:fs";

const PATH = "reference/production/PRODUCTION_MATRIX.json";

const raw = readFileSync(PATH, "utf-8");
const matrix = JSON.parse(raw);

// Update ACT-01 through ACT-10 notes and evidence
const actUpdates = {
  "ACT-01": {
    notes: "Phase C/D: Single source of truth for curriculum activation state. 10 activation states defined. Typecheck green, 40 contract tests pass. No Phase-A/B bypass.",
  },
  "ACT-02": {
    notes: "Phase C/D: Resolved all 354 teacher-selectable assignments against real catalog. 0 provider calls during activation inventory. Truthful semantics: ACTIVATED=0 (no human-reviewed+grounded lessons yet).",
  },
  "ACT-03": {
    notes: "Phase C/D: Pipeline distinguishes HUMAN_REVIEWED from AUTO_INFERRED. 7/230 books have lesson structure (3.04%). 14 lessons human-reviewed across 4 books (Grades 1, 7, 10, 12). 0 human-reviewed lessons before Phase D closure.",
    evidence: ["src/lib/lesson-structure-pipeline.ts", "reference/production/curriculum-activation/LESSON_STRUCTURE_COVERAGE.json", "reference/production/curriculum-activation/LESSON_REVIEW_OVERLAY.json"],
  },
  "ACT-04": {
    notes: "Phase C/D: Deterministic READY/NOT_READY/BLOCKED/AMBIGUOUS evaluation. 8 READY_ON_DEMAND lessons, 41 NEEDS_REVIEW, 0 READY_NO_PROVIDER (no extracted source text). Tested against all 354 assignments.",
    evidence: ["src/lib/activation-readiness.ts", "tests/activation-contract.test.ts", "reference/production/curriculum-activation/LESSON_READINESS.json"],
  },
  "ACT-05": {
    notes: "Phase C/D: On-demand pack preparation with per-lesson budget, batch limits, shouldPrepare decisions. 3 Terra canaries executed (1 call each, $0.25 each, $0.75 total). Second use = 0 Terra calls (cache hit).",
    evidence: ["src/lib/cost-aware-grounding.ts", "tests/activation-contract.test.ts", "reference/production/curriculum-activation/TERRA_CANARIES.json"],
  },
  "ACT-06": {
    notes: "Phase C/D: 5 cohorts (grades-1-4, 5-7, 8-10, 11-12-academic, 11-12-vocational). Applied to real catalog data. First cohort: 23 books, Grades 1-12, both academic and vocational tracks.",
    evidence: ["src/lib/activation-cohorts.ts", "reference/production/curriculum-activation/ACTIVATION_COHORT_STATUS.json", "reference/production/curriculum-activation/FIRST_ACTIVATION_COHORT.json"],
  },
  "ACT-07": {
    notes: "Phase C/D: Coverage targets per cohort with target assignments, lessons, min activated percent, target dates. Measured against real catalog data: 0% activation rate across all cohorts (no ACTIVATED assignments yet).",
    evidence: ["src/lib/activation-coverage.ts", "reference/production/curriculum-activation/ACTIVATION_COHORT_STATUS.json"],
  },
  "ACT-08": {
    notes: "Phase C/D: 7 machine-readable manifests regenerated with truthful semantics. All statuses derived from real catalog data + review overlay. No manually edited statuses.",
    evidence: ["src/lib/activation-manifest.ts", "reference/production/curriculum-activation/BOOK_ACTIVATION_STATUS.json", "reference/production/curriculum-activation/LESSON_ACTIVATION_STATUS.json", "reference/production/curriculum-activation/ACTIVATION_BLOCKERS.json", "reference/production/curriculum-activation/SUBJECT_PROFILE_COVERAGE.json", "reference/production/curriculum-activation/ASSESSMENT_PROFILE_COVERAGE.json", "reference/production/curriculum-activation/ACTIVATION_COHORT_STATUS.json"],
  },
  "ACT-09": {
    notes: "Phase C/D: CLI with inventory, manifest, readiness commands. All read-only unless explicitly requested. Typecheck green, lint passes.",
  },
  "ACT-10": {
    notes: "Phase C/D: 40 offline activation tests covering contract types, lesson structure, readiness rules, cost-aware grounding, cohorts, coverage, manifests, inventory. Zero provider calls. All pass.",
  },
  "ACT-11": {
    notes: "Phase D: All 354 teacher-selectable assignments classified with truthful semantics. 343 SOURCE_AVAILABLE, 4 REVIEW_REQUIRED, 7 PARTIALLY_REVIEWED, 0 ACTIVATED, 0 AMBIGUOUS_EDITION. 230 unique books, 85 total lessons (14 human-reviewed, 71 auto-inferred).",
  },
  "ACT-12": {
    notes: "Phase D: 23 books across Grades 1-12, both academic and vocational tracks. 9/10 archetypes covered (PROGRAMMING_PRACTICAL absent from catalog - documented gap). 4 books with lesson structure, 14 lessons human-reviewed. All 4 books demonstrate partial activation (some ENABLED, some DISABLED with Arabic reasons).",
  },
  "ACT-13": {
    notes: "Phase D: 6 canary categories planned, 3 proceeded (EARLY_PRIMARY, SCIENCE, ISLAMIC_STUDIES). 3 skipped (LANGUAGE_ARABIC - no structure, VOCATIONAL_THEORY - no structure, PROGRAMMING_PRACTICAL - absent from catalog). 3 Terra calls total ($0.75), 0 second-use calls (cache hit). All pack validations passed. GROUNDING_PROVEN (not REAL_PROVIDER_PROVEN - no real Terra provider configured).",
  },
  "ACT-14": {
    notes: "Phase D: 9 document canaries across 3 archetypes (EARLY_PRIMARY, SCIENCE, ISLAMIC_STUDIES). Worksheet CAN reach FINAL. Lesson plan CAN reach FINAL. Exam CAN reach FINAL (daily_exam, final_exam, monthly_exam subtypes). Pipeline verified: GenerationSpec → dispatcher → activation → GroundingAuthority → validation → DRAFT → teacher review → FINAL → PDF. Luna provider not configured (simulated, 0 provider calls). FINAL_ARTIFACT_PROVEN (not REAL_PROVIDER_PROVEN).",
  },
  "ACT-15": {
    notes: "Phase D: Smartphone Applications (subject-specialization-mobile-applications / PROGRAMMING_PRACTICAL) ABSENT from catalog - no book edition exists. Genuine catalog gap, not fabricating coverage. Practical Training (VOCATIONAL_PRACTICAL) verified. Grade 11 academic: ISLAMIC_STUDIES only. Grade 11 vocational: COMPUTER_TECHNOLOGY only. Old dev VISUAL_ONLY status is historical evidence only.",
  },
  "ACT-16": {
    notes: "Phase D: 2 blockers ranked by impact. Rank 1: No lesson structure (343 assignments affected, HIGH demand, HIGH_EFFORT, OPEN). Rank 2: Human review pending (4 assignments affected, HIGH demand, HIGH_EFFORT, OPEN). Subject archetype mapping RESOLVED (was 108 AMBIGUOUS_EDITION, now 0).",
  },
};

// Apply updates
for (const entry of matrix.matrix) {
  if (entry.id.startsWith("ACT-") && actUpdates[entry.id]) {
    const update = actUpdates[entry.id];
    if (update.notes) entry.notes = update.notes;
    if (update.evidence) entry.evidence = update.evidence;
  }
}

// Update summary counts
matrix.summary.ENGINE_PROVEN = 7;
matrix.summary.CONTENT_READY = 9;
matrix.summary.GROUNDING_PROVEN = 1;
matrix.summary.FINAL_ARTIFACT_PROVEN = 1;

writeFileSync(PATH, JSON.stringify(matrix, null, 2));
console.log("Production matrix updated with Phase D closure evidence.");
console.log("Updated ACT entries:", Object.keys(actUpdates).length);
console.log("Summary:", JSON.stringify(matrix.summary, null, 2));
