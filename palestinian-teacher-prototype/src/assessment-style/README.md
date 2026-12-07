# Palestinian Assessment Style Engine v1

This directory is an offline configuration layer. It decides **how** an assessment should be structured before any AI generation occurs. It does not call OpenAI, Luna, or Terra, and it does not change existing generation identities.

## Flow

```text
Teacher options
+
Grade profile
+
Subject profile
+
Document profile
+
GroundingPack metadata
        ↓
AssessmentBlueprint
        ↓
Luna
        ↓
Generated content
        ↓
Validation
        ↓
Assessment Document Engine
```

`createAssessmentBlueprint()` is the offline handoff object in this flow. A future generation adapter should pass the blueprint to Luna as the structure contract; it must not replace the blueprint with an independent AI decision. This milestone stops at the blueprint and does not modify that adapter.

## Structure

```text
palestinian-school-v1/
  base.ts
  grade-bands/
  document-types/
  subjects/
```

Profiles are structured data: small arrays of conventions, weights, preferences, and guidance. They are not prompt blobs.

## Coverage semantics

Quality is defined by concept coverage, learning-objective coverage, cognitive balance, evidence diversity, and question diversity. Physical-page coverage is diagnostic only (`pageCoveragePolicy.blocking = false`) and must not weaken factual evidence validation.

## Version identity

Every blueprint includes:

- `assessmentStyleVersion: palestinian-school-v1`
- `subjectProfileVersion: <subject>-v1`
- `documentProfileVersion: <type>-v*` (`worksheet-v2`; exams remain `<type>-v1`)
- `gradeBandVersion: <band>-v1`

These are ready for future generation/cache identity but are not wired into existing generation identities in this milestone.
