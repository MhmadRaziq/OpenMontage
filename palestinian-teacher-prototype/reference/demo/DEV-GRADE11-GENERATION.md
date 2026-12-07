# Grade 11 real grounded generation

The previous development-source-mock path was removed. No keywords, dummy choices, synthetic question templates or mock fallback are used for manual testing.

The DEV-only, authenticated local-teacher-1 exception still allows selecting the archived Smartphone Applications assignment without changing CURRENT_UNCONFIRMED, rights status, source approvals or production eligibility. Other owners remain blocked. The warning badge remains visible.

## Source

Selected lesson: final-lesson-8bb347487e4920085671 / أساسيات البرمجة في بناء برنامج 1.
Edition: ps-edition-e6dc4913be02c0ba8b9c.
PDF SHA256: f31a73c73775deafe27b8d1b71afac215da29b0e56bacf890ffc0178e4d2aaa3.
Physical pages: 67–94 inclusive, 28 original rendered images, balanced-1536.
Authority: rendered PDF pages. Damaged extraction and OCR text are excluded, rather than repaired or treated as approved. No human approval is fabricated. Prepared source manifest and per-image hashes are stored privately under .ai-cache/grade11-smartphone-source/<pdf-sha>/<lesson-id>/source.json.

## Runtime gates

Selection → exact PDF/edition/lesson/pages → VALID GroundingPack with strict validatePack → guarded Luna Responses adapter → existing evidence/document checks → Quality Engine → Smart History.

The teacher endpoint only consumes a preexisting validated pack; it never invokes Terra as an automatic fallback. Missing, invalid, cross-edition or wrong-page packs produce cached_grounding_pack_missing, shown as المصدر غير جاهز للتوليد بعد. Live credentials and explicit external-use authorization are still required. No API key is forwarded to browser code. The guarded SDK enforces reservations, leases, reconciliation and single-attempt idempotency. Existing Grade 8 pilot gates remain unchanged.

Grade 11 uses the existing request-specific marks/count/evidence/document/quality checks. The optional Grade 8-only universal 4/3/3 worksheet check remains enabled by default for existing callers; this generic route does not apply that fixed mix to every exam and lesson plan. Explicit request choices and Teacher Preference Memory still enter through the existing UI configuration merge. Successful artifacts enter the existing history store as DRAFT/HUMAN_REVIEW_REQUIRED.

## Single real canary result

Terra: one call, machine-valid pack persisted, 17 concepts and six facts, covering pages 67–94. Input 62,811 tokens; output 4,089; actual cost $0.083256.

Luna: one call, HTTP 200; input 4,524 tokens; output 4,205; actual cost $0.0025549. Returned 10 questions / 13 marks, but strict evidence validation rejected the response. No worksheet was persisted and the document did not pass the complete Quality Engine pipeline.

First diagnostic: question 5 cited final-lesson-8bb347487e4920085671:definition:التعليقات in sourceEvidence. That reference does not exist in the supplied concept/fact evidence registry. The valid concept reference alongside it does not legitimize the invented reference. The response was not edited, repaired, accepted or retried. Exact offline reference audit is in GRADE11-CANARY-RESULT.json.

Canary cost: $0.0858109 (ledger rounded to micro-USD). Pilot cumulative actual: $0.181268. Active reservations: zero. The pack is reusable; the failed Luna attempt/response/validation diagnostics remain auditable. No second canary was attempted.

## Validation

60 focused grounding/cache/evidence/quality/history/preference tests passed; lint/typecheck passed. Desktop/mobile browser tests prove all three document types block on missing validated packs, show the requested message, and deny another owner. Tests used temporary data and fake adapters, with zero real provider calls during tests.

Real provider totals for this task: Terra 1, Luna 1. Final state: GroundingPack VALID; worksheet canary BLOCKED by unsupported evidence.

## Evidence-compliance follow-up

See GRADE11-EVIDENCE-COMPLIANCE.md. The next single Luna canary returned zero invented IDs after an enum/registry fix, but was correctly blocked by the Quality Engine for Q10 answer-page inconsistency. No worksheet was saved; no full-document retry or Terra call occurred.

## Per-lesson generation readiness

The configuration screen now calls the authenticated, same-origin metadata-only `POST /api/grounding/readiness`. It displays every selected lesson's title, unit and exact PDF page ranges, with READY, MISSING_GROUNDING_PACK, INVALID_PACK, SOURCE_UNREVIEWED or BOOK_UNCONFIRMED. A missing cache table is missing grounding, not an invalid pack. No cache database is created by inspection.

The effective selection is rechecked immediately before generation. All-ready selections continue through existing generation guards; blocked selections do not call the generation endpoint. The server still independently validates the actual packs. DEV permission remains restricted to local-teacher-1 and its configured assignment/subject pairs; it overrides only existing book/source-review applicability restrictions, never missing/invalid packs. Shared-PDF subjects cannot borrow each other's packs.

The exam header preview uses the current resolved grade, subject and semester instead of hard-coded Grade 8 science labels.

Validation: 37 focused tests and 10 desktop/mobile Playwright tests passed; lint and TypeScript passed. Full suite: 551 tests, 546 passed, 2 skipped, 3 previously recorded unrelated failures (cached-pack error-copy expectation and two README/print expectations). Provider calls: 0. No curriculum, approvals, pack payloads or existing document/history records changed.

### Failed-cache payload regression

A real Practical Training readiness request returned 503/book_unavailable because an unrelated historical cache row had SQL NULL payload; JSON parsing yielded null and the scanner accessed assignmentId outside its guarded validation. The scanner now rejects non-object payloads safely, ignoring unrelated failed records and reporting INVALID_PACK for a failed record matching the selected identity. No failed cache history was modified.

Live Practical Training check now reports MISSING_GROUNDING_PACK separately for algorithms (physical pages 37–49) and flowcharts (50–62), unit التفكير المنطقي. The Grade 11 Practical Training monthly preview correctly shows 40 marks. Validation: 25 focused tests, 10 desktop/mobile tests, lint and TypeScript passed. Provider calls: 0.
