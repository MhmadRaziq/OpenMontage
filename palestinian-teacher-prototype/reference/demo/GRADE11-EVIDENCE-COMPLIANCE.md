# Grade 11 evidence-reference compliance

## Root cause and registry

The validated pack has 23 citable IDs: 17 namespaced concept IDs and six namespaced fact IDs. Definitions and relationships are supporting context, not independent citation namespaces. The old provider schema allowed any string; the prompt exposed the other collections without an exhaustive registry. The previous response invented four unique definition/relationship IDs across Q5, Q6, Q7, Q8 and Q10 (10 field occurrences across sourceEvidence/answerEvidence). These references remain rejected; neither the old response nor the GroundingPack was rewritten.

## Implementation

`generationEvidenceRegistry` derives the canonical allowlist from exactly the supplied concepts/facts. The prompt supplies that registry, its page/lesson ownership and allowedEvidenceIds. Non-citable collections are labeled explicitly. The strict JSON schema enumerates allowed reference IDs, allowed lesson IDs and physical pages; evidence arrays must be nonempty and bounded. Existing local checks still reject unknown, duplicate, missing, wrong-lesson and page-inconsistent references before persistence.

`repairEvidenceDraft` regenerates only an evidence-invalid question/section. Its response schema permits exactly one component and fixes its type, marks, lesson identity or section timing. Valid siblings and original raw responses remain unchanged. A still-invalid repair stops; IDs are never guessed, dropped or remapped. The original full evidence/document validator and Quality Engine rerun before a document can be saved. Grade 11 enables this bounded repair path; existing one-attempt Grade 8 pilot semantics remain unchanged unless explicitly opted in.

The evidence contract is part of the new request identity, preserving the previous failed canary rather than deleting or retrying it under its old identity.

## One real canary

- Lesson: أساسيات البرمجة في بناء برنامج 1, physical pages 67–94.
- GroundingPack: existing VALID pack reused; source fingerprint unchanged.
- Terra calls: 0.
- Luna full generation calls: 1.
- Targeted repair calls: 0.
- Full-document retries/fallback calls: 0.
- HTTP 200; request ID req_c8d24d48f59d4b5bb3cd0b6487db13d5.
- Input tokens 8,185; output tokens 3,859; actual cost $0.002748.
- Invalid evidence IDs: before 10 occurrences / four unique IDs; after 0.
- Document structure: 10 questions, 13 marks, 4 MCQ / 3 true-false / 3 short answer.
- ID/document validation passed. Full Quality Engine status: BLOCKED; no document persisted.

Exact remaining blocker: Q10 cites pages 67, 68 and 94. Its answerEvidence cites only the valid average_program concept, which supports page 94. The Quality Engine requires answer evidence to support every cited page independently. It rejected questions.9.answerEvidence with evidence_page_mismatch. This is a page-association failure, not an invented-ID failure.

A final offline regression aligned the early evidence validator and targeted-repair detector with that same existing Quality Engine rule, so this case is now caught before the quality stage and can use question-only repair. Prompt wording also explicitly requires independent page support for both fields. No second provider call/canary was made to retest that additional alignment. The recorded canary remains blocked; it is not presented as a successful saved worksheet.

## Validation

63 focused tests passed, including nine new compliance cases: enum schema, missing/unknown/duplicate/foreign refs, single-question repair, invalid repair rejection, unchanged siblings, immutable raw history, single-section timing preservation, real cached-pipeline fake-adapter integration, and independent answer-page support. Lint and TypeScript passed. Tests use fake providers and temporary SQLite stores.

Broader suite run before the final answer-page regression: 508 tests, 500 passed, 6 failed, 2 skipped. Remaining failures are static DEV/exam UI/request-builder expectations, the old cached-pack error-copy expectation, and the two existing print-reference/guidance failures. They were not changed or suppressed in this task.

Evidence schema/allowlist fix: verified. Real canary: blocked by Q10 answer-page consistency. No approvals, source files, pack contents or curriculum statuses changed. Active reservations after the canary: zero.

See GRADE11-EVIDENCE-CANARY-RESULT.json for the precise registry, usage and quality diagnostics.

## Final page-association pass

Superseded canary blocker resolved in the next explicitly authorized task. See GRADE11-PAGE-ASSOCIATION.md: one Luna call, no Terra or repair calls, zero invalid IDs/page mismatches, Quality PASS (100), and validated draft 50d91a70-20cc-4eed-aa2a-41c8c074f48b saved with history. Earlier failed responses and this audit remain preserved.
