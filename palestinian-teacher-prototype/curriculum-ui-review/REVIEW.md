# Verified curriculum integration review

The normal app reads a lazy-loaded publication of the finalized teacher selection tree. Build-time publication checks every assignment against the current production tree and attaches only official links, provenance, review metadata, and usage rights for those published editions. The Grade 11 Sharia exception is exported as an unavailable notice with no PDF, edition ID, or substitute. Full audit data stays in the development inspector.

| Publication measure | Count |
|---|---:|
| Grades | 12 |
| Named branches | 14 |
| Paths including Grades 1–9 general | 23 |
| Teacher-selectable specializations | 0 |
| Assignments | 258 |
| Editions | 230 |
| Audit assignments excluded from selection | 103, including 1 unavailable notice |
| Indexed units | 29 |
| Indexed lesson titles | 49 |
| Human-reviewed lesson spans | 0 |

Playwright MCP verified Grade 7 Math for both semesters, Grade 10 Academic and Vocational, Grade 11 Scientific Physics, Grade 11 Industrial common Mathematics, Grade 12 Agricultural selection, the unavailable Sharia book, verified search, onboarding, Settings, and Home shortcuts. Captures use local test authentication with fixture curriculum disabled. All screenshot views fit the viewport. The network observation recorded zero requests to the generation endpoint or OpenAI.

| Viewport | Captures |
|---|---|
| 1440 × 900 | 01–05, 08–09, 11 |
| 768 × 1024 | 06–07 |
| 390 × 844 | 10, 12 |

The published tree contains no human-reviewed lesson spans. Official books remain browsable and source-linked. Worksheet, Exam, and Lesson Preparation stop before generation. The rights flag remains unverified for commercial AI use.

## Local setup and release

- Regenerate the static publication with `npm run curriculum:publish`. The production build also runs this step.
- Apply `supabase/migrations/202611240008_teacher_curriculum_paths.sql` to the target Supabase database before deploying the updated app. The migration preserves existing rows and RLS. It was exercised only on disposable PostgreSQL for this phase.
- Use `VITE_AUTH_TEST_MODE=1 VITE_GENERATION_MODE=mock npm run dev` for local test authentication with the verified curriculum. Explicit synthetic curriculum requires the separate dev-only `VITE_CURRICULUM_FIXTURE_MODE=1` flag.
- Creation links accept stable IDs, for example `/app/create/worksheet?grade=7&semester=1&subject=mathematics` or `/app/create/exam?grade=11&branch=scientific&semester=1&subject=physics`.

## Verification results

Lint, typecheck, 38 unit tests, the 16 browser tests in mock-only mode, and the production build passed. The browser suite used the installed Chrome executable because the bundled Playwright browser was unavailable. A second Playwright MCP pass checked all seven teacher journeys at each of the three widths and observed zero generation requests.

Disposable PostgreSQL verification preserved a preexisting grade/subject row, saved two copies of a subject in different branches, removed only the intended branch, and blocked cross-account reads and writes.
