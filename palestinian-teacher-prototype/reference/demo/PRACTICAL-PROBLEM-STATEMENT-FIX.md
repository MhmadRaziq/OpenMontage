# Practical Training — four visible textbook problems

## Root cause and trace

The retained successful Luna response already contained four main questions, each with a concrete `problemStatement`, three parts and ten marks. The structured-to-artifact adapter flattened the parts into 12 independent questions and thereby discarded the parent problem. The subsequent flat-artifact-to-document adapter also omitted problemStatement. The monthly document builder had the same missing field. The renderer already supported a problem block before the parts and now receives it.

The stuck attempt had also left malformed/duplicated declarations in live-route.ts, debug diagnostics, a branch classifier that treated unrelated four-section academic exams as practical, problemStatement requirements on all nested item types, and an experimental 32,000-token global ceiling. These were cleaned up without a compiler/architecture rewrite. Git cannot supply a tracked baseline: this entire project is untracked in the parent repository; the unrelated parent package-lock edit was untouched. Before-cleanup copies are private under .ai-cache/practical-fix-backup/.

## Final behavior

- Practical monthly defaults: four main questions × 10 marks; each has analysis, algorithm and flowchart parts (3/3/4).
- Missing/generic problem statements, absent source-exercise evidence, foreign-lesson part evidence, extra main questions and wrong main-question marks are blocked.
- Each persisted question retains the exercise concept identity, owning lesson and source pages.
- All four statements render before أ/ب/ج. Twelve parts remain parts, not twelve questions.
- Duplicate detection compares the actual problem along with instructions; identical substantive problems remain blocked. Practical requested-count checks count main questions while independently checking every part.

## One live canary

Saved draft: `756162d6-1d01-4971-8e59-901ae3e366db`.
Open: http://127.0.0.1:5174/app?review=756162d6-1d01-4971-8e59-901ae3e366db

- Terra: 0; both existing VALID lesson packs reused unchanged.
- Luna: 1, gpt-6-luna; no full-document retry or targeted regeneration.
- Actual input/output: 18,990 / 7,055 tokens; cost **$0.0054265**.
- Exactly 4 questions / 40 marks / 3 parts per question / 4 visible problems / 4 exercise links.
- Questions split 2 per lesson; no cross-lesson questions.
- Quality Engine: PASS, 100. Still DRAFT / HUMAN_REVIEW_REQUIRED; no approvals saved.
- The same response was revalidated offline after correcting main-question counting and duplicate-comparison integration. No wording changed; original provider response, generated version and history remain preserved. Only current draft validation metadata was refreshed, with before/after audit in GRADE11-PRACTICAL-PROBLEM-STATEMENT-CANARY.json.
- Full assessment gates complete with non-blocking pedagogical WARNING; strict schema/evidence and marks passed. This warning is not mislabeled as human approval.
- Active reservations after completion: 0.

## Source visual check

All four source exercises were independently checked against the already-rendered PDF pages: Q1 average of three grades (physical 44 / printed 40), Q2 smaller of N1/N2 using MIN (45 / 41), Q3 sum 1–10 with S/M (56 / 52), Q4 rectangle area L×W (53 / 49). Source exercise numbers in the extracted registry are local ordinals, not assertions of official exercise numbering.

## Changed files

- src/assessment-generation/live-route.ts
- src/assessment-generation/compiler/compileAssessmentPrompt.ts
- src/assessment-generation/validators/validatePracticalTraining.ts
- src/assessment-generation/response-gates.ts
- src/assessment-generation/output-budget.ts
- src/assessment-style/school-assessments.ts
- src/types.ts
- src/document-engine/structured-adapter.ts
- src/document-engine/adapter.ts
- src/document-engine/monthly-exam-document.ts
- src/lib/generation-quality.ts
- server/curriculum/assessment-route.ts (remove experimental diagnostics)
- server/local/development-generation.ts (remove experimental diagnostics)
- scripts/grade11-practical-exam-canary.ts (cached packs only, deterministic canary identity, one Luna call)
- scripts/revalidate-practical-problems-offline.ts (offline validation metadata only)
- tests/practical-problem-statement.test.ts
- tests/fixtures/practical-four-scenarios.json (copy of existing response; original untouched)
- reference/demo/GRADE11-PRACTICAL-PROBLEM-STATEMENT-CANARY.json
- this report

## Validation

Focused practical/adapter/schema/monthly/quality regressions pass; lint and TypeScript pass. Browser verified the saved document has 4 question containers, 4 problem blocks, 12 part containers, Grade 11 Practical Training / 40-mark header and no horizontal overflow.

Full suite: 566 tests, 558 pass, 2 skipped, 6 remaining failures: two old exact prompt-size assertions, the old missing-pack Arabic message expectation, the Grade 8 visual-policy expectation and two README/print expectations. These were not bypassed or rewritten to make this canary pass. They are separate from the passing practical source/structure/rendering regressions.
