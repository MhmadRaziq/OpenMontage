import assert from "node:assert/strict";
import { test } from "node:test";

// --- Activation Contract Types ---
import {
  activationPolicyVersion,
  type ActivationStatus,
  activationContractVersion,
} from "../src/lib/curriculum-activation.ts";

// --- Lesson Structure Pipeline ---
import {
  buildLessonStructure,
  buildUnitStructure,
  isHumanReviewed,
  isAutoInferred,
  lessonStructurePipelineVersion,
} from "../src/lib/lesson-structure-pipeline.ts";

// --- Activation Readiness ---
import {
  evaluateAssignmentReadiness,
  evaluateLessonReadiness,
  combineLessonReadiness,
} from "../src/lib/activation-readiness.ts";

// --- Cost-Aware Grounding ---
import {
  evaluateGroundingPreparation,
  evaluateGroundingBatch,
  defaultGroundingBudget,
  costAwareGroundingVersion,
} from "../src/lib/cost-aware-grounding.ts";

// --- Activation Cohorts ---
import {
  activationCohorts,
  resolveCohortForGrade,
  getCohort,
  gradeInCohort,
  activationCohortsVersion,
} from "../src/lib/activation-cohorts.ts";

// --- Activation Coverage ---
import {
  getCoverageTarget,
  computeCoverageStatus,
  activationCoverageTargets,
  activationCoverageTargetsVersion,
} from "../src/lib/activation-coverage.ts";

// --- Activation Manifest ---
import {
  generateActivationManifest,
  filterEntriesByStatus,
  getBlockedEntries,
  activationManifestVersion,
  type ActivationManifestEntry,
} from "../src/lib/activation-manifest.ts";

// --- Activation Inventory ---
import {
  activationInventoryVersion,
} from "../src/lib/activation-inventory.ts";

// --- Activation CLI ---
import { activationCliVersion } from "../src/lib/activation-cli.ts";

test("activation policy version is defined", () => {
  assert.equal(activationPolicyVersion, "curriculum-activation-v1");
});

test("activation status type includes all required states", () => {
  const statuses: ActivationStatus[] = [
    "CATALOG_ONLY",
    "SOURCE_AVAILABLE",
    "STRUCTURED",
    "REVIEW_REQUIRED",
    "PARTIALLY_REVIEWED",
    "GROUNDING_READY",
    "PARTIALLY_ACTIVATED",
    "ACTIVATED",
    "BLOCKED",
    "AMBIGUOUS_EDITION",
  ];
  assert.ok(statuses.length === 10);
});

test("activation contract version is defined", () => {
  assert.equal(activationContractVersion, "curriculum-activation-v1");
});

test("lesson structure pipeline version is defined", () => {
  assert.equal(lessonStructurePipelineVersion, "lesson-structure-pipeline-v1");
});

test("buildLessonStructure creates reviewed vs inferred distinction", () => {
  const result = buildLessonStructure(
    "lesson-1",
    "unit-1",
    "book-ed-1",
    [
      {
        startPage: 10,
        endPage: 15,
        pdfFingerprint: "abc123",
        sourceSnapshotVersion: "v1",
        provenance: "human_reviewed",
        reviewState: "HUMAN_REVIEWED",
      },
      {
        startPage: 16,
        endPage: 20,
        pdfFingerprint: "abc123",
        sourceSnapshotVersion: "v1",
        provenance: "auto_inferred",
        reviewState: "AUTO_INFERRED",
      },
    ]
  );

  assert.equal(result.lessonId, "lesson-1");
  assert.equal(result.unitId, "unit-1");
  assert.equal(result.sourceSpans.length, 2);
  assert.equal(result.reviewedVsInferred.reviewedLessons, 1);
  assert.equal(result.reviewedVsInferred.inferredLessons, 1);
  assert.equal(result.reviewedVsInferred.unreviewedLessons, 0);
  assert.equal(result.completeSourceCoverage, false);
});

test("isHumanReviewed returns true when all lessons reviewed", () => {
  const result = buildLessonStructure(
    "lesson-1",
    "unit-1",
    "book-ed-1",
    [
      {
        startPage: 10,
        endPage: 15,
        pdfFingerprint: "abc123",
        sourceSnapshotVersion: "v1",
        provenance: "human_reviewed",
        reviewState: "HUMAN_REVIEWED",
      },
    ]
  );
  assert.ok(isHumanReviewed(result));
});

test("isAutoInferred returns true when no lessons reviewed", () => {
  const result = buildLessonStructure(
    "lesson-1",
    "unit-1",
    "book-ed-1",
    [
      {
        startPage: 10,
        endPage: 15,
        pdfFingerprint: "abc123",
        sourceSnapshotVersion: "v1",
        provenance: "auto_inferred",
        reviewState: "AUTO_INFERRED",
      },
    ]
  );
  assert.ok(isAutoInferred(result));
});

test("buildUnitStructure returns structure for all lessons", () => {
  const results = buildUnitStructure("unit-1", "book-ed-1", [
    {
      lessonId: "lesson-1",
      spans: [
        {
          startPage: 1,
          endPage: 5,
          pdfFingerprint: "fp1",
          sourceSnapshotVersion: "v1",
          reviewState: "HUMAN_REVIEWED",
        },
      ],
    },
    {
      lessonId: "lesson-2",
      spans: [
        {
          startPage: 6,
          endPage: 10,
          pdfFingerprint: "fp1",
          sourceSnapshotVersion: "v1",
          reviewState: "NEEDS_REVIEW",
        },
      ],
    },
  ]);

  assert.equal(results.length, 2);
  assert.equal(results[0].lessonId, "lesson-1");
  assert.equal(results[1].lessonId, "lesson-2");
});

test("evaluateAssignmentReadiness returns READY for ACTIVATED status", () => {
  const result = evaluateAssignmentReadiness("ACTIVATED", []);
  assert.equal(result.readiness, "READY");
  assert.ok(result.canGenerate);
  assert.equal(result.blockingReasons.length, 0);
});

test("evaluateAssignmentReadiness returns NOT_READY for SOURCE_AVAILABLE", () => {
  const result = evaluateAssignmentReadiness("SOURCE_AVAILABLE", []);
  assert.equal(result.readiness, "NOT_READY");
  assert.ok(!result.canGenerate);
  assert.ok(result.blockingReasons.length > 0);
});

test("evaluateAssignmentReadiness returns BLOCKED for BLOCKED status", () => {
  const result = evaluateAssignmentReadiness("BLOCKED", []);
  assert.equal(result.readiness, "BLOCKED");
  assert.ok(!result.canGenerate);
});

test("evaluateAssignmentReadiness returns AMBIGUOUS for AMBIGUOUS_EDITION", () => {
  const result = evaluateAssignmentReadiness("AMBIGUOUS_EDITION", []);
  assert.equal(result.readiness, "AMBIGUOUS");
  assert.ok(!result.canGenerate);
});

test("evaluateLessonReadiness returns READY for valid grounding", () => {
  const result = evaluateLessonReadiness({
    lessonId: "lesson-1",
    status: "ACTIVATED",
    groundingStatus: { lessonId: "lesson-1", packKey: "pack-1", status: "valid_current" },
    reviewState: "HUMAN_REVIEWED",
    sourceReviewed: true,
    groundable: true,
  });
  assert.equal(result.readiness, "READY");
  assert.ok(result.canGenerate);
});

test("evaluateLessonReadiness returns NOT_READY for missing grounding", () => {
  const result = evaluateLessonReadiness({
    lessonId: "lesson-1",
    status: "BLOCKED",
    groundingStatus: { lessonId: "lesson-1", packKey: undefined, status: "missing" },
    reviewState: "NEEDS_REVIEW",
    sourceReviewed: false,
    groundable: false,
    blocker: "No grounding pack",
  });
  assert.equal(result.readiness, "BLOCKED");
  assert.ok(!result.canGenerate);
});

test("combineLessonReadiness returns READY when all are READY", () => {
  const result = combineLessonReadiness([
    { readiness: "READY", reasons: [], canGenerate: true, blockingReasons: [], requiredActions: [] },
    { readiness: "READY", reasons: [], canGenerate: true, blockingReasons: [], requiredActions: [] },
  ]);
  assert.equal(result.readiness, "READY");
  assert.ok(result.canGenerate);
});

test("combineLessonReadiness returns NOT_READY when some are NOT_READY", () => {
  const result = combineLessonReadiness([
    { readiness: "READY", reasons: [], canGenerate: true, blockingReasons: [], requiredActions: [] },
    { readiness: "NOT_READY", reasons: ["missing"], canGenerate: false, blockingReasons: ["missing"], requiredActions: ["add"] },
  ]);
  assert.equal(result.readiness, "NOT_READY");
  assert.ok(!result.canGenerate);
});

test("costAwareGroundingVersion is defined", () => {
  assert.equal(costAwareGroundingVersion, "cost-aware-grounding-v1");
});

test("evaluateGroundingPreparation returns shouldPrepare=false for valid pack", () => {
  const result = evaluateGroundingPreparation(
    "lesson-1",
    { lessonId: "lesson-1", packKey: "pack-1", status: "valid_current" },
    defaultGroundingBudget
  );
  assert.ok(!result.shouldPrepare);
  assert.equal(result.reason, "Grounding pack already valid and current");
});

test("evaluateGroundingPreparation returns shouldPrepare=true for missing pack within budget", () => {
  const result = evaluateGroundingPreparation(
    "lesson-1",
    { lessonId: "lesson-1", packKey: undefined, status: "missing" },
    defaultGroundingBudget,
    0.25
  );
  assert.ok(result.shouldPrepare);
  assert.ok(result.withinBudget);
});

test("evaluateGroundingPreparation returns withinBudget=false when over per-lesson budget", () => {
  const result = evaluateGroundingPreparation(
    "lesson-1",
    { lessonId: "lesson-1", packKey: undefined, status: "missing" },
    defaultGroundingBudget,
    1.00 // exceeds maxCostPerLessonUsd of 0.50
  );
  assert.ok(!result.withinBudget);
  assert.ok(!result.shouldPrepare);
});

test("evaluateGroundingBatch returns lessons to prepare", () => {
  const result = evaluateGroundingBatch(
    ["lesson-1", "lesson-2"],
    [
      { lessonId: "lesson-1", packKey: undefined, status: "missing" },
      { lessonId: "lesson-2", packKey: "pack-2", status: "valid_current" },
    ],
    defaultGroundingBudget
  );
  assert.equal(result.results.length, 2);
  assert.equal(result.lessonsToPrepare.length, 1);
  assert.equal(result.lessonsToPrepare[0], "lesson-1");
});

test("activationCohortsVersion is defined", () => {
  assert.equal(activationCohortsVersion, "activation-cohorts-v1");
});

test("activationCohorts contains all 5 cohorts", () => {
  assert.equal(activationCohorts.length, 5);
  const ids = activationCohorts.map(c => c.id);
  assert.ok(ids.includes("grades-1-4"));
  assert.ok(ids.includes("grades-5-7"));
  assert.ok(ids.includes("grades-8-10"));
  assert.ok(ids.includes("grades-11-12-academic"));
  assert.ok(ids.includes("grades-11-12-vocational"));
});

test("resolveCohortForGrade resolves grade-1 to grades-1-4", () => {
  assert.equal(resolveCohortForGrade("grade-1"), "grades-1-4");
  assert.equal(resolveCohortForGrade("grade-4"), "grades-1-4");
});

test("resolveCohortForGrade resolves grade-5 to grades-5-7", () => {
  assert.equal(resolveCohortForGrade("grade-5"), "grades-5-7");
  assert.equal(resolveCohortForGrade("grade-7"), "grades-5-7");
});

test("resolveCohortForGrade resolves grade-11 to grades-11-12-academic", () => {
  assert.equal(resolveCohortForGrade("grade-11"), "grades-11-12-academic");
});

test("resolveCohortForGrade returns null for invalid grade", () => {
  assert.equal(resolveCohortForGrade("invalid"), null);
});

test("gradeInCohort returns true for grade in cohort", () => {
  assert.ok(gradeInCohort("grade-3", "grades-1-4"));
  assert.ok(!gradeInCohort("grade-8", "grades-1-4"));
});

test("getCohort returns cohort definition", () => {
  const cohort = getCohort("grades-1-4");
  assert.ok(cohort);
  assert.equal(cohort!.label, "Grades 1–4 (Primary)");
});

test("activationCoverageTargetsVersion is defined", () => {
  assert.equal(activationCoverageTargetsVersion, "activation-coverage-targets-v1");
});

test("activationCoverageTargets contains 5 targets", () => {
  assert.equal(activationCoverageTargets.length, 5);
});

test("getCoverageTarget returns target for cohort", () => {
  const target = getCoverageTarget("grades-1-4");
  assert.ok(target);
  assert.equal(target!.targetAssignments, 200);
  assert.equal(target!.minActivatedPercent, 80);
});

test("computeCoverageStatus calculates percentage correctly", () => {
  const status = computeCoverageStatus("grades-1-4", 100, 80, 1000, 800);
  assert.equal(status.activatedPercent, 80);
  assert.ok(status.targetMet);
});

test("computeCoverageStatus returns false when below target", () => {
  const status = computeCoverageStatus("grades-1-4", 100, 50, 1000, 500);
  assert.equal(status.activatedPercent, 50);
  assert.ok(!status.targetMet);
});

test("activationManifestVersion is defined", () => {
  assert.equal(activationManifestVersion, "activation-manifest-v1");
});

test("generateActivationManifest creates manifest with checksum", () => {
  const entries: readonly ActivationManifestEntry[] = [
    {
      assignmentId: "a1",
      gradeId: "grade-1",
      subjectId: "mathematics",
      branchId: "general",
      specializationId: undefined,
      semester: 1,
      bookEditionId: "book-ed-1",
      activationStatus: "ACTIVATED",
      lastUpdated: "2026-12-08T00:00:00Z",
    },
    {
      assignmentId: "a2",
      gradeId: "grade-1",
      subjectId: "arabic",
      branchId: "general",
      specializationId: undefined,
      semester: 1,
      bookEditionId: "book-ed-2",
      activationStatus: "BLOCKED",
      blockedReason: "No source file",
      lastUpdated: "2026-12-08T00:00:00Z",
    },
  ];

  const manifest = generateActivationManifest("grade", "grade-1", entries, {
    "No source file": 1,
  });

  assert.equal(manifest.scope, "grade");
  assert.equal(manifest.scopeId, "grade-1");
  assert.equal(manifest.totalAssignments, 2);
  assert.equal(manifest.activatedAssignments, 1);
  assert.equal(manifest.blockedAssignments, 1);
  assert.ok(manifest.checksum);
  assert.ok(manifest.checksum.length > 0);
});

test("filterEntriesByStatus filters by activation status", () => {
  const entries: readonly ActivationManifestEntry[] = [
    {
      assignmentId: "a1",
      gradeId: "grade-1",
      subjectId: "mathematics",
      branchId: "general",
      specializationId: undefined,
      semester: 1,
      bookEditionId: "book-ed-1",
      activationStatus: "ACTIVATED",
      lastUpdated: "2026-12-08T00:00:00Z",
    },
    {
      assignmentId: "a2",
      gradeId: "grade-1",
      subjectId: "arabic",
      branchId: "general",
      specializationId: undefined,
      semester: 1,
      bookEditionId: "book-ed-2",
      activationStatus: "BLOCKED",
      lastUpdated: "2026-12-08T00:00:00Z",
    },
  ];

  const activated = filterEntriesByStatus(entries, "ACTIVATED");
  assert.equal(activated.length, 1);
  assert.equal(activated[0].assignmentId, "a1");

  const blocked = filterEntriesByStatus(entries, "BLOCKED");
  assert.equal(blocked.length, 1);
  assert.equal(blocked[0].assignmentId, "a2");
});

test("getBlockedEntries returns blocked and ambiguous entries", () => {
  const entries: readonly ActivationManifestEntry[] = [
    {
      assignmentId: "a1",
      gradeId: "grade-1",
      subjectId: "mathematics",
      branchId: "general",
      specializationId: undefined,
      semester: 1,
      bookEditionId: "book-ed-1",
      activationStatus: "ACTIVATED",
      lastUpdated: "2026-12-08T00:00:00Z",
    },
    {
      assignmentId: "a2",
      gradeId: "grade-1",
      subjectId: "arabic",
      branchId: "general",
      specializationId: undefined,
      semester: 1,
      bookEditionId: "book-ed-2",
      activationStatus: "BLOCKED",
      lastUpdated: "2026-12-08T00:00:00Z",
    },
    {
      assignmentId: "a3",
      gradeId: "grade-1",
      subjectId: "science",
      branchId: "general",
      specializationId: undefined,
      semester: 1,
      bookEditionId: "book-ed-3",
      activationStatus: "AMBIGUOUS_EDITION",
      lastUpdated: "2026-12-08T00:00:00Z",
    },
  ];

  const blocked = getBlockedEntries(entries);
  assert.equal(blocked.length, 2);
  assert.ok(blocked.some(e => e.assignmentId === "a2"));
  assert.ok(blocked.some(e => e.assignmentId === "a3"));
});

test("activationInventoryVersion is defined", () => {
  assert.equal(activationInventoryVersion, "activation-inventory-v1");
});

test("activationCliVersion is defined", () => {
  assert.equal(activationCliVersion, "activation-cli-v1");
});
