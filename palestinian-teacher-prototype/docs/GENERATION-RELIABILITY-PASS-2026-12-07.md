# Generation Reliability Pass — 2026-12-07

## Scope and method

Read the eight most recent rows in the local beta teacher generation diagnostics database (six failed, two succeeded) and joined provider-response diagnostics for failures with saved responses. No Terra/Luna network calls were made. Regression coverage uses offline fixtures and fake adapters.

## Recent failed requests

| Request | Failure evidence | Primary category |
|---|---|---|
| f5d84a26… | invalid_assessment_quality; false practical_task_solution_mismatch | PEDAGOGICAL_QUALITY |
| 77d6ed9c… | REQUEST_ALREADY_COMPLETED; no provider attempt recorded | PERSISTENCE |
| fbbb0d57… | Luna NETWORK_ERROR; attempt remained uncertain | ROUTING |
| 6b9ba7fd… | REQUEST_ALREADY_COMPLETED; no provider attempt recorded | PERSISTENCE |
| d7c0c197… | task=worksheet/document_type=null sent the Practical Training request through the generic worksheet path; it then failed invalid_output | ROUTING |
| db5122fe… | REQUEST_ALREADY_COMPLETED while Terra cost hold remained uncertain and no valid pack was recorded | GROUNDING |

Counts: **PERSISTENCE 2, ROUTING 2, GROUNDING 1, PEDAGOGICAL_QUALITY 1**. No recent failed row identified SOURCE, SCHEMA, EVIDENCE, MARKS, or a post-adaptation PERSISTENCE failure as its root cause. The two REQUEST_ALREADY_COMPLETED events without provider attempts are idempotency/replay handling failures; the Terra uncertainty row is counted as GROUNDING because the missing valid pack prevented progress.

## Latest Practical Training failure

- Rule: practical_task_solution_mismatch
- Path: sections[3].questions[0].practicalReference.code
- Severity before fix: FAIL, which made the monthly generation gate return invalid_assessment_quality
- Trigger: the task said to test the area program with “مجموعة أخرى من القيم” (“another set of values”). A substring check for مجموع treated مجموعة as an instruction to calculate a sum, although the Kotlin solution correctly multiplied length by width and printed the area.
- Should this instance block? **No.** It is a lexical false positive, not a task/solution mismatch.
- Fix: match sum-related Arabic terms as complete words or explicit inflections, so مجموعة no longer matches مجموع. The saved response now passes this check offline. A deliberately broken solution still returns a FAIL finding at that question path.

Quality-gate errors now retain structured findings (code, path, severity, and category) in provider-response diagnostics. This preserves the defective question target for future single-question repair. The existing PartialRegenerator contract replaces one identified question and re-runs checks without replacing valid siblings.

## Quality Engine dispositions

The post-adaptation Quality Engine has 50 emitted rule codes. Dispositions below are explicit in qualityRuleDisposition; unlisted future findings default to WARNING until deliberately reviewed.

### BLOCK

Only structural, source-integrity, answer-key, mark, or required-contract failures block:

answer_key_incomplete, answer_not_in_options, assessment_rule_marks_mismatch, broken_or_empty_text, document_subtype_mismatch, duplicate_item_identity, duplicate_section_identity, empty_assessment, evidence_page_mismatch, invalid_mcq_options, invalid_marks, invalid_section_duration, invalid_true_false_answer, item_answer_key_incomplete, item_marks_mismatch, lesson_plan_duration, lesson_plan_roles, lesson_plan_structure, lesson_scope_mismatch, marks_total_mismatch, missing_evidence, missing_page_citations, missing_source_lesson, pack_scope_mismatch, practical_assessment_structure, requested_question_mix_mismatch, source_lesson_mismatch, source_page_not_allowed, unknown_section_question, unsupported_evidence.

Schema validation, unsupported evidence, cross-lesson/source mismatch, forbidden subject question types, invalid total marks, and missing/unusable Practical Training task/reference structure remain blocking in the response gates as well.

### AUTO_FIX

These deterministic edits are local, preserve original content in history, and make no provider call:

- whitespace_normalized
- duplicate_evidence_removed
- answer_option_canonicalized only when there is one uniquely equivalent option
- declared_marks_reconciled only when question marks already sum to the requested total

### WARNING

Warnings remain on the saved DRAFT for teacher review:

answer_semantics_requires_review, arabic_wording_review, assessment_validator_warning, duplicate_question, grade_difficulty_requires_review, grade_readability_review, item_answer_semantics_requires_review, learned_preferences_not_applied, limited_question_diversity, near_duplicate_question, print_font_risk, print_overflow_risk, repeated_concept_demand, requested_approach_mismatch, requested_difficulty_mismatch, requested_duration_mismatch, semantic_grounding_requires_review, unknown_difficulty, unknown_print_break, unsupported_claims_require_source_review.

Response-level quality findings also remain WARNING when they describe repairable/advisory quality: duplicate or near-duplicate questions, Practical Training task repetition, absurd distractors, low concept/evidence/objective/cognitive coverage, concept overconcentration, cognitive imbalance/missing levels, limited type diversity, patterned correct-option positions, overlong prompts, and visual-opportunity misses. Findings retain the affected question path where available. Their warning codes and paths persist to the artifact and appear in the teacher editor's quality details.

## Regression evidence

- Saved failed Luna response: false positive removed offline; one deliberately defective question still produces a question-specific FAIL finding.
- Invalid evidence, malformed answer structure, and wrong marks continue to block.
- Duplicate/near-duplicate and weak-distribution findings are warnings; otherwise-valid documents remain DRAFT / HUMAN_REVIEW_REQUIRED.
- Warning report survives artifact persistence for teacher review.
- Practical Training fake-adapter integration confirms quota increments only after artifact persistence, and replay does not charge twice.
- Provider compiler tests report zero provider calls. API integration used only an in-memory fake Luna adapter; external Terra/Luna calls: **0**.

## Expected first-attempt improvement

In this eight-request observation window, fixing the false-positive Practical Training blocker would convert one failed request into a pass: **1 of 6 failures (16.7%)** or **1 of 8 total requests (12.5 percentage points)**, assuming the same requests and no other failure. This is a small observed sample, not a general success-rate forecast. The other five failures are outside the corrected quality predicate.
