# Assessment creation update

> Correction: Practical Training is now a separate subject, not an assessment type under Smartphone Applications. See PRACTICAL-SUBJECT-SEPARATION.md. The earlier practical-type description below is superseded.

## Assessment configuration

`src/assessment-style/school-assessments.ts` is the common configuration model. Rules can match path, grade, branch, subject, specialization, and assessment type. Exact grade/subject/specialization settings take precedence over broad defaults.

- Academic daily/monthly/daily 2/final: 10/20/10/40 marks.
- Corrected Grade 11 model: Smartphone Applications uses 10/20/10/40 plus 20 qualitative (total 100). Only the separate Practical Training subject uses 20/40/20/80 plus 40 qualitative (total 200). Qualitative assessment is outside generation. There is no automatic industrial-specialization-wide multiplier.
- Vocational practical training: 200 marks.
- Academic subjects within an industrial branch retain the standard scale; the industrial rule requires both industrial scope and a specialization subject. Practical is unavailable to academic paths/academic subjects.
- Existing monthly planner/reconciliation remains in place. New daily/final/practical types use the existing guarded cached-pack generator with explicit subtype metadata and normal Quality Engine/history persistence. Practical instructions require source-supported execution tasks and observable rubrics, or safe insufficiency failure.
- Existing saved artifacts and curriculum status are unchanged. New source requests require real per-lesson packs; there is no mock or direct-extraction fallback for the new assessment paths.

## Content selection

The book picker now shows grouped unit/lesson checkboxes, whole-unit toggles with partial state, Select all, Clear, and search. Summary counts distinct selected units/lessons and a union of known page ranges. Unit ends cap inferred next-lesson boundaries; unknown page boundaries are labeled unknown rather than fabricated. Known test examples: two units/three lessons = 59 pages; the full programming unit = 81 pages.

Selections are held in parent state, survive the configuration/back flow, and are explicitly carried into config.lessonIds. An anchor is kept inside the selected lessons. Source scopes validate all selected IDs against the book; per-lesson PDF/page ownership, evidence namespaces, sourceLessonId and strict independent answer evidence remain intact. Eighty lessons is the bounded request maximum; source/context size guards remain active. Lesson-plan selection stays single-lesson to preserve its existing contract.

Explicit content choices and type-default target/rows are protected against learned-preference overrides. Learned/history/calibration subtype identification now recognizes the school-assessment metadata. No preference learning thresholds changed.

## Files changed

Model/contracts/routing:
- src/assessment-style/school-assessments.ts
- src/lib/generation-contract.ts
- src/lib/exam-types.ts
- src/lib/creation-route.ts
- src/lib/generation-request.ts
- src/types.ts
- src/data/teacher-curriculum.ts

Picker/UI/rendering:
- src/features/ContentPicker.tsx
- src/features/TeacherCurriculum.tsx
- src/lib/content-selection.ts
- src/content-picker.css
- src/main.tsx
- src/components.tsx

Server/source/history integration:
- server/service.ts
- server/curriculum/school-assessments.ts
- server/curriculum/books.ts
- server/curriculum/assessment-route.ts
- server/curriculum/cached-openai.ts
- server/local/demo-catalog.ts
- server/local/visual-artifacts.ts
- src/lib/edit-signal-audit.ts

Tests:
- tests/school-assessment-selection.test.ts
- tests/demo/assessment-selection.spec.ts
- tests/demo/development-generation.spec.ts
- tests/exam-builder-ui.test.ts
- tests/monthly-exam-live-ui-route.test.ts
- playwright.assessment-selection.config.ts

## Validation

- 86 focused school-assessment/monthly/request/evidence/preference regression tests passed.
- 6 isolated Playwright tests passed at desktop 1440×900 and mobile 390×844: single/multiple/cross-unit/whole-unit/search/clear/deselect/back, exact scope/page counts, worksheet + daily/monthly/daily 2/final/practical, explicit request IDs, exact mark totals, owner isolation and missing-pack blocking.
- Tests intercept generation or use fake adapters/temporary SQLite; real provider calls = 0.
- Lint and TypeScript passed.
- Full unit suite: 536 total, 531 passed, 2 skipped, 3 pre-existing failures: old cached-pack Arabic error-copy expectation; offline-improved-preview README/window.print expectation; README browser-print guidance expectation. These unrelated expectations were not suppressed or changed.
- Live local UI spot check: Grade 11 industrial final shows 80 marks, correct selected subtype, no horizontal overflow or console errors. No generation was executed.
