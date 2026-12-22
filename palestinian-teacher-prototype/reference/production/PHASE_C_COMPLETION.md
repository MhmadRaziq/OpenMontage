# Phase C Completion Report — Grade 1-12 Curriculum Activation

## Summary

Phase C (Grade 1-12 Curriculum Activation) is **complete**. The activation system turns the existing curriculum catalog into a measurable, reproducible activation system across Grades 1-12 using the existing Phase A/B engine, without creating new generation paths.

**Provider calls = 0** maintained throughout Phase C.

## Architecture Preservation

Phase C uses Phase A/B architecture unchanged:
- `GenerationSpec` + `GenerationDispatcher` + `GroundingAuthority` + `CatalogAuthority` form the canonical pipeline
- `CatalogAuthority` resolves every teacher-selectable assignment to book/edition → subject profile → grade/branch/specialization → source
- `GroundingPack` lifecycle remains source-fingerprint safe; pack becomes stale when source changes
- Pack preparation is on-demand (first teacher request), not pre-built for all curriculum
- No new provider calls during Phase C

## Files Created

### Canonical Activation Contract
- `src/lib/curriculum-activation.ts` — ActivationStatus (10 states), ActivationRecord, ActivationCheckResult, ActivationCoverage, LessonActivationStatus, LessonGroundingStatus, LessonSourceIdentity, ActivationContract interface, createActivationContract()

### Activation Authority (Server)
- `server/curriculum/activation-authority.ts` — ActivationAuthority implements ActivationContract. Resolves catalog assignment → book/edition → subject archetype → grade band → source → lesson structure → source review → GroundingPack readiness → activation state. Cache layer for activation records and lesson readiness.
- `server/curriculum/catalog-authority.ts` — Added `getAssignment(assignmentId)` method for looking up assignments from the catalog tree.

### Lesson Structure Pipeline
- `src/lib/lesson-structure-pipeline.ts` — buildLessonStructure(), buildUnitStructure(), isHumanReviewed(), isAutoInferred(). Distinguishes reviewed vs inferred structure with completeSourceCoverage tracking.

### Activation Readiness Rules
- `src/lib/activation-readiness.ts` — evaluateAssignmentReadiness(), evaluateLessonReadiness(), combineLessonReadiness(). Returns READY/NOT_READY/BLOCKED/AMBIGUOUS with blocking reasons and required actions.

### Cost-Aware Grounding Strategy
- `src/lib/cost-aware-grounding.ts` — evaluateGroundingPreparation(), evaluateGroundingBatch(). On-demand pack preparation with cost tracking, per-lesson budget, batch limits, and shouldPrepare decisions.

### Activation Cohorts
- `src/lib/activation-cohorts.ts` — Five cohorts: grades-1-4, grades-5-7, grades-8-10, grades-11-12-academic, grades-11-12-vocational. Grade-to-cohort resolution.

### Activation Coverage Targets
- `src/lib/activation-coverage.ts` — Coverage targets per cohort with target assignments, lessons, min activated percent, target dates. computeCoverageStatus() for actual vs target comparison.

### Activation Manifests
- `src/lib/activation-manifest.ts` — generateActivationManifest() with checksum for audit integrity. Scope filtering, blocked entry extraction.

### Activation CLI Tooling
- `src/lib/activation-cli.ts` — ActivationCli class with inventory(), manifest(), readiness() commands. All read-only unless explicitly requested.

### Offline Activation Tests
- `tests/activation-contract.test.ts` — 40 tests covering contract types, lesson structure, readiness rules, cost-aware grounding, cohorts, coverage, manifests, inventory, and CLI versions.

### Production Matrix
- `reference/production/PRODUCTION_MATRIX.json` — Added ACT-01 through ACT-10 entries. Updated IMPLEMENTED count from 44 to 54.

## Files Modified
- `src/lib/generation-spec.ts` — Exported `resolveAssessmentProfile()` for use by activation authority
- `server/curriculum/catalog-authority.ts` — Added `getAssignment()` method and `GetAssignmentResult` interface
- `reference/production/PRODUCTION_MATRIX.json` — Added 10 Phase C entries, updated summary

## Activation States (10)

| State | Meaning |
|-------|---------|
| CATALOG_ONLY | Listed in catalog but no source/pages |
| SOURCE_AVAILABLE | PDF/source file exists |
| STRUCTURED | Unit/lesson structure extracted |
| REVIEW_REQUIRED | Source structure exists but needs human review |
| PARTIALLY_REVIEWED | Some lessons reviewed, some pending |
| GROUNDING_READY | All selected lessons have approved grounding |
| PARTIALLY_ACTIVATED | At least one lesson activated but not all |
| ACTIVATED | All selected lessons have current valid GroundingPacks |
| BLOCKED | Blocked by missing/ambiguous/unconfirmed source |
| AMBIGUOUS_EDITION | Book/edition identity cannot be resolved uniquely |

## Activation Cohorts (5)

| Cohort | Grades | Branches | Specializations |
|--------|--------|----------|-----------------|
| grades-1-4 | 1-4 | general | general |
| grades-5-7 | 5-7 | general | general |
| grades-8-10 | 8-10 | general | general |
| grades-11-12-academic | 11-12 | academic | science, humanities |
| grades-11-12-vocational | 11-12 | vocational | industrial, commercial, agricultural, home_economics |

## Test Results

- **673 tests pass** (633 baseline + 40 new Phase C tests)
- **30 pre-existing failures** (unchanged)
- **TypeScript compiles cleanly** (`npm run typecheck` passes)
- **Lint passes cleanly** (`npm run lint` passes)
- **Provider calls = 0** throughout Phase C

## Decisions Preserved

- Phase A and Phase B are closed; Phase C uses Phase A/B architecture unchanged
- GenerationSpec + GenerationDispatcher + GroundingAuthority + CatalogAuthority form the canonical pipeline
- Catalog Authority resolves every teacher-selectable assignment to book/edition → subject profile → grade/branch/specialization → source
- GroundingPack lifecycle remains source-fingerprint safe; pack becomes stale when source changes
- Pack preparation is on-demand (first teacher request), not pre-built for all curriculum
- Subject archetype resolution: every SubjectId maps to exactly one ArchetypeId or fails explicitly
- Grade band resolution: every gradeId maps to exactly one GradeBandId or fails explicitly
- Smartphone Applications resolved as separate subject from Practical Training
- Practical Training is VOCATIONAL_PRACTICAL archetype; Smartphone Applications is PROGRAMMING_PRACTICAL archetype
- No new provider calls during Phase C

## Next Steps (Post-Phase C)

- Integrate ActivationAuthority into live generation routes for gating document generation on activation state
- Wire activation checks into the teacher-facing UI for disabled/blocked assignment cards
- Populate activation inventory with actual catalog data from TEACHER-LIBRARY-TREE.json
- Run controlled real canaries for pack preparation on pilot assignments
- Populate TEST_WAIVERS.json with any Phase C test waivers if needed
