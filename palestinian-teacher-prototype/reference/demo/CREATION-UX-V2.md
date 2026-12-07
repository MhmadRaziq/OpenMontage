# Creation UX V2

Creation now uses one workspace: tool → subject → selected content → exam type (exams only) → Create.

- Known teacher grade, branch, specialization and unique book resolve from the existing catalog. Multiple teaching contexts remain available through an optional context switch; multiple books/semesters still require a real selection.
- Subject stays editable. Content supports unit/lesson selection, whole units, search, select all/clear and exact page-union summary where boundaries exist. Unselected units collapse; selected/search-matching units expand.
- Switching tools or returning from Tools retains selected content. Explicit configuration remains protected by the existing preference priority.
- Exam cards load the existing subject-specific marks and duration. Additional settings are optional. Theory remains 10/20/10/40; Grade 11 Practical Training remains 20/40/20/80.
- Teachers see ordinary preparation/progress messages, never cache/pack status codes. The existing DEV source disclaimer remains visible.
- One synchronous in-flight guard prevents duplicate submissions. Readiness and source/rights checks remain server-enforced.

## Automatic missing-source preparation

The existing DEV Grade 11 route now calls `prepareDevelopmentLessonPacks` when an eligible lesson has no validated cached pack. It reuses `prepareDevelopmentSource`, source verification, the existing guarded Responses adapter, pack schema/validator, per-lesson identities and durable cache. It does not call a different generation engine. Invalid/unreviewed/unconfirmed sources outside the established DEV authorization remain blocked. No rights override is added. Each missing lesson is prepared separately; a cache hit avoids Terra. Existing failed cache records cannot be force-retried through this helper.

## Verification

`npm run test:e2e:grade11` runs the full isolated fresh Grade 11 journey on 1440×1000 desktop and 390×844 mobile. It uses the real catalog projection with fake adapters and rejects external network traffic. It covers all three tools, both subjects, four exam mark profiles, whole-unit/search/clear, selection retention, cached and missing packs, double submit, editor/history, PDF rendering, refresh and re-login. No real account or provider state is changed.

Focused checks: `node --experimental-strip-types --test tests/creation-preparation.test.ts tests/grade11-fixture.test.ts tests/generation-readiness.test.ts tests/school-assessment-selection.test.ts`.
