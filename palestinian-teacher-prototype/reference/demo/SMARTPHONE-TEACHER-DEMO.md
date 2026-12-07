# Grade 11 Smartphone Applications demo

Default local account: `local-teacher-1` (أحمد). The existing local-login action opens this account. No other profile is reassigned.

## Catalog identity

- Grade: `grade-11` / الصف الحادي عشر.
- Branch: `path-d2327ce34bb3ce50` / صناعي.
- Specialization: `specialization-mobile-applications` / تطبيقات الهواتف الذكية.
- Subject: `subject-specialization-mobile-applications`, read from the normalized assignment/subject catalog.
- Assignment: `official-cef204244380dea6d2`.
- Edition: `ps-edition-e6dc4913be02c0ba8b9c` / Ye-SmartPhones.pdf, 248 pages.
- PDF SHA256: `f31a73c73775deafe27b8d1b71afac215da29b0e56bacf890ffc0178e4d2aaa3`.
- Semester: annual, represented as `0 / سنوي — الفصلان` in this local preview, rather than inventing two semester editions.
- Five units and twenty lesson entries are copied from the existing `DATABASE-SEED.json` outline. IDs, titles and known page starts are preserved. Unknown lesson ends and AUTO_EXTRACTED review states are not promoted.

This archival assignment is **CURRENT_UNCONFIRMED**. The demo does not certify its 2026/27 applicability. The production publication, current-book visibility checks, rights status and live-generation gates are unchanged. A development-only, authenticated account-specific preview shows this existing archival book. Non-demo accounts and production sessions cannot receive that preview.

## Seeded work

Five explicitly labeled offline examples from the Human Evaluation plan:

1. Worksheet: Kotlin basics, types, printing and averaging (L08–L12).
2. Worksheet: valid scores, decisions, loops and empty-list handling (L13–L17).
3. Worksheet: Evaluation objects and constructors (L19–L20).
4. Exam: inheritance, overriding, overloading and private records (L21–L24).
5. Lesson plan: Android form calculation versus deliberate in-session saving (L30).

Each has GENERATED → EDITED → FINAL **simulated** save history, but remains DRAFT / HUMAN_REVIEW_REQUIRED. FINAL in these sample histories does not constitute human approval. No original provider output, reviewed GroundingPack or provider evidence IDs are fabricated. Page references point to the book and mapped plan; examples are not certified source-grounded AI results.

The three worksheet examples demonstrate question-count, marks-distribution and difficulty memory using the normal independent-document/lesson/day thresholds. They are marked `demoExample`, scoped to this teacher + worksheet + grade + subject + annual term, and never treated as real observed teacher behavior. Production preference learning still excludes mocks. Explicit choices, disabled flags and deletion tombstones retain priority.

## Commands and checks

- `npm run db:seed-smartphone-demo`: update only the primary local demo, back up both SQLite files and audit non-demo rows/provider accounting.
- `npm run db:seed-dev`: seed the existing development profiles, then configure the primary smartphone demo.
- `npm run test:demo` or `npm run test:fidelity:demo`: isolated SQLite state; desktop 1440×900 and mobile 390×844; external/generation requests blocked.
- `npm run test:fidelity`: run this real-catalog demo first, followed by the existing legacy fixture matrix. Specialized Grade 8 science/engine regressions are retained.
- Browser evidence: `test-results/demo/{desktop,mobile}-{home,book,history}.png`.

Seeding is idempotent: it never overwrites existing sample document content or creates duplicate histories. Other users, original PDFs, human approvals, curriculum applicability, generation payloads and provider budgets are preserved.

## Files changed

- `server/local/demo-catalog.ts`, `server/local/seed-smartphone-demo.ts`, `server/local/session.ts`, `server/local/teacher-preferences.ts`
- `server/curriculum/books.ts`
- `src/data/teacher-curriculum.ts`, `src/lib/teacher-preferences.ts`
- `src/features/BooksLibrary.tsx`, `src/features/TeacherPreferences.tsx`, `src/main.tsx`
- `scripts/local-profile-db.ts`, `scripts/seed-smartphone-demo.ts`
- `vite.config.ts`, `playwright.demo.config.ts`, `package.json`
- `tests/smartphone-demo.test.ts`, `tests/demo/smartphone-teacher.spec.ts`, `tests/fixtures/smartphone-demo-server.ts`
- This report, and the primary demo profile/artifact SQLite stores (backups retained under `data/backups/`).

Validation: lint/typecheck PASS;31 focused tests PASS; desktop/mobile browser checks PASS. Full unit suite:488 passed,2 skipped,2 failed in existing worksheet print-reference tests (missing window.print in the stored preview and missing browser header/footer guidance in README); those unrelated files were not changed. No provider calls.
