# Books and generation integration — 2026-12-02

The teacher app uses `curriculum-final/TEACHER-LIBRARY-TREE.json` and the canonical `curriculum-data/catalog` through authenticated `/api/curriculum/my-books` and `/api/curriculum/books/:assignmentId/*` endpoints. The current published library represents 12 grades and 258 verified official book assignments. Personal teaching scopes filter this library. These counts describe published choices, not all known/historical records.

Books → unit → lesson → Create passes the exact assignment, edition, grade, semester, unit and lesson into the creation wizard. Submission uses `/api/grounding/generate`; the OpenAI route retains its authentication, rights, budget, idempotency, cached-pack, evidence and document validation checks.

## Fixed runtime blocker

The reviewed Grade 8 Science lesson `lesson-01-01` had fresh page/boundary approvals and a durable VALID GroundingPack, but `.ai-cache/nuqta-grounding-source` had been removed. UI availability and generation incorrectly required those disposable Terra input files.

Fresh page/boundary/source-snapshot review checks now have a separate reusable `getLessonReviewReadiness`. Cached generation combines those checks with strict pack identity/schema/validation, independently of disposable OCR/images. Terra grounding readiness still requires its original source descriptor and assets. Full-pilot activation semantics, approvals, rights and cached packs are unchanged.

Runtime check: `lesson-01-01` cached-generation ready; `lesson-01-02` blocked; full-pilot activation false; activeSourceCount 0. No OCR was rebuilt. No provider calls or real budget reservations occurred.

## Limits

A visible textbook is not automatically ready for generation. Unreviewed lessons and missing/invalid/wrong-edition GroundingPacks remain blocked. The existing OpenAI gateway supports worksheets and the controlled monthly-exam route; other exam types and lesson-plan live generation remain subject to existing unsupported/disabled behavior. This pass does not claim every book/tool has live AI coverage.

## Validation

- Provider configuration preflight: PASS (no network; secret values omitted).
- Focused cached-source, provider-readiness and monthly-route tests: 40/40 PASS.
- Additional catalog/library/scope tests passed in the initial focused run.
- Desktop/mobile real Books-to-wizard-to-submission browser checks: 2/2 PASS. Generation intercepted before server execution; no provider calls.
- Lint/typecheck PASS.
- Full unit suite: 409 passed, 2 skipped, 2 failed. Both failures are existing print-preview documentation assertions against README.md (currently the forensic-recorder README): `worksheet-quality-v2.test.ts` and `worksheet-renderer-polish.test.ts`. Unrelated print docs were not edited.
