# Assessment Prompt + Quality Engine v2

This directory is an offline compiler and validator layer. It stops **before** generation.

```text
Teacher Request + GroundingPack + AssessmentBlueprint
+ Grade / Subject / Document / Palestinian School profiles
        ↓
Prompt Compiler
        ↓
Compact structured request
        ↓  (future, untouched here)
Luna structured response
        ↓
Evidence Validator (existing, strict)
        ↓
Pedagogical Quality Validator
        ↓
Assessment Document Engine
```

## Compiler

`compileAssessmentPrompt()` builds a prompt from structured data. It does not hand-write one giant prompt and does not make network calls.

- `GroundingPack` is the only factual authority.
- Raw PDF images, OCR text and textbook files are never part of the compiled request.
- The `AssessmentBlueprint` is authoritative for section count, marks, cognitive distribution and document structure.
- Question types come from subject, grade, document and blueprint profiles; there is no universal 4/3/3 rule.
- Output is provider-neutral: no credentials, provider names or client implementation details.

## Validators

`validatePedagogicalQuality()` runs after the existing strict evidence validator. It evaluates clarity, duplicates, diversity, concept/objective coverage, cognitive balance, difficulty, answer and rubric completeness, mark arithmetic, MCQ distractors, True/False triviality, and subject/grade fit. It also emits warning-only findings for generic conceptual redundancy at comparable low-order levels, for concentrated lower-order recall in Grade 8-10 Science, and for a strong source-supported visual opportunity left unused. None of these warnings invents content, bans factual questions globally, or weakens evidence validation.

Findings use `PASS`, `WARNING` and `FAIL`. Physical page coverage is always diagnostic; evidence validity is never weakened.

## Versions

- `promptCompilerVersion = palestinian-assessment-prompt-v2`
- `qualityValidatorVersion = palestinian-assessment-quality-v2`

Existing style versions are carried into compiled metadata for future cache identity work. Production cache behavior is unchanged.
