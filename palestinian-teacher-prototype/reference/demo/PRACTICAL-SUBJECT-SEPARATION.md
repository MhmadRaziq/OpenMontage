# Grade 11 industrial subject separation

## Correct model — corrected assessment distribution

- Smartphone Applications (`subject-specialization-mobile-applications`): daily 1 **10**, monthly **20**, daily 2 **10**, final **40**, qualitative **20**; total **100**.
- Practical Training (`subject-practical-training`): daily 1 **20**, monthly **40**, daily 2 **20**, final **80**, qualitative **40**; total **200**.
- Qualitative assessment is a non-generated scheme component, never an exam card or accepted generation type. Generated maxima sum to 80 / 160 respectively.
- No branch-wide industrial multiplication: only the Grade 11 Practical Training subject has doubled generated maxima. Both subjects use four generated types, not one 200-mark practical exam.
- Previous distribution and validation notes below are historical; this correction supersedes their assessment-count/mark expectations. Existing artifacts and histories were not rewritten.

## One physical source

Both assignments point to edition `ps-edition-e6dc4913be02c0ba8b9c`, PDF SHA-256 `f31a73c73775deafe27b8d1b71afac215da29b0e56bacf890ffc0178e4d2aaa3`. No PDF, edition, unit or lesson was duplicated. The new operator mapping is recorded in curriculum-data/catalog/subject-book-mappings.json, including the original sourceAssignmentId and OPERATOR_SUBJECT_CLASSIFICATION origin. This is a product subject classification requested by the operator, not a claim of newly discovered Ministry evidence/current applicability. The book remains CURRENT_UNCONFIRMED; commercial rights status is unchanged.

## Subject isolation

Runtime capabilities bind each assignment to its subject and the authenticated teacher's teaching pairs. Spoofing the subject under the other assignment is rejected. Both browsing endpoints resolve the same physical PDF, independently checking owner access. History/snapshots and preference scopes keep the actual selected subject.

GroundingPack identities already include assignment identity; distinct subject assignments therefore produce distinct pack keys and generation request identities while keeping the same book/PDF/page identity. A validated theory pack cannot unlock Practical Training. Practical source preparation has a separate subject cache namespace to avoid overwriting the existing theory source manifest. Existing theory source/cache identities are unchanged.

No real Practical Training GroundingPack was created in this task: practical generation remains blocked until its own validated pack exists. Tests prove its isolated pack can resolve using temporary fixtures; they do not manufacture a real pack or human review.

## Teacher account

local-teacher-1 now teaches both subjects. scripts/add-grade11-practical-subject.ts adds the practical teaching pair idempotently, preserving existing setup and documents. Demo seeding retains both subject assignments without changing seed content. Smartphone Applications remains the account's default context via an explicit local-demo defaultSubjectId; other users are unaffected.

## Validation

88 focused tests passed, including independent subject schemes, shared PDF identity, subject-spoof rejection, theory-only capability rejection, practical pack isolation, Smart History scope and same-subtype preference isolation. Eight desktop/mobile Playwright tests passed, including four Smartphone cards, one 200-mark Practical assessment, matching PDF ETag/file length, API denial of practical assessment under Theory, missing-pack blocking, and refresh persistence. Lint and TypeScript passed.

Full suite: 543 tests, 538 pass, 2 skipped, 3 pre-existing failures (old missing-pack error copy; two unrelated README/print expectations). They were not hidden or changed. Provider calls: 0.

## Corrected scheme validation

- 51 focused assessment/UI-route/subject-isolation tests passed, including rejection of qualitative and obsolete single practical-exam requests.
- 40 focused subject, evidence, Quality Engine and retry regression tests passed after final integration.
- Eight desktop/mobile Playwright tests passed for both subject schemes, non-generated qualitative components, exact configured/request totals, shared PDF and owner isolation.
- Lint and TypeScript passed.
- Full suite: 542 tests, 537 passed, 2 skipped, 3 existing unrelated failures (cached-pack Arabic error text and two README/print expectations).
- No existing documents, reviews, preferences, curriculum records or GroundingPacks were rewritten. Provider calls: 0.
