# Grade 11 evidence page-association compliance

## Fix

The strict evidence-ID allowlist is unchanged. sourceEvidence and answerEvidence must each independently support every cited physical page. The prompt now tells Luna to choose sourcePages from that intersection and omit background/coverage-padding pages. The old canary instruction encouraging at least 14 cited pages was removed from this final controlled test; supported topic coverage remains required.

A citation-only normalizer can reduce an overbroad page list using the existing exact registry. It cannot add pages, invent/remap IDs, change question text/answers/options/type/marks, or accept missing/duplicate/foreign/unknown IDs. When a page reduction makes an otherwise valid reference irrelevant, that reference can be dropped with an explicit audit entry. Empty intersections remain blocked and use bounded question-only repair. The full unchanged validators and Quality Engine still run afterwards. Citation reductions are retained in generation metadata/history; raw provider responses remain unchanged in diagnostics.

The evidence contract version is evidence-pages-v3. Prior failed attempts remain intact. GroundingPack contents, source fingerprint, rights, current-applicability status and human approvals were not changed. Production eligibility and owner isolation remain in force.

## Offline replay

Previous Q10: cited pages [67,68,94], answerEvidence supported [94]. One mismatched question / two unsupported page associations.

Offline replay reduced citations to [94] and removed the now-irrelevant program_design source reference. Teaching content, answer, options, marks and valid siblings stayed unchanged. Full evidence validation and the unchanged Quality Engine passed. The original failed worksheet was not rewritten or persisted.

66 focused tests passed, including strict rejection, citation-only reduction, empty-intersection refusal, immutable content/siblings, per-question/section repair and a fake-provider cached pipeline reaching Quality PASS without repair calls. Lint and TypeScript passed. Tests made no provider requests.

## Final real canary

Lesson: أساسيات البرمجة في بناء برنامج 1.
Physical source pages: 67–94.
Cached GroundingPack: 9ed730037df71688969834c0182377d7af0b036bdf8ebdb1d9fb30cbec7fb178 (unchanged).
Source fingerprint: fa6b43b25d5e30ac02f2550a14aba5cc45d1f6cc3f1f0932b8955f30a061e8aa (unchanged).

Canary: PASS.
Invalid evidence IDs: 0.
Evidence-page mismatches: 0.
Questions: 10; marks: 13; structure: 4 MCQ, 3 true/false, 3 short answer.
Quality Engine: PASS, score 100. Existing low-confidence informational human-review findings remain informational; no rule was weakened.
Content spot-check: actual Kotlin/Android concepts, var/val, print/println, mathematical functions, comments, input/conversion and averaging. No dummy choice labels or keyword-finder questions. The saved result still requires human educational review.

Luna calls: 1.
Terra calls: 0.
Question/section repair calls: 0.
Full-document retries: 0.
Citation normalizations needed in the new live response: 0 (Luna supplied compliant pages).
Input tokens: 8,297; output tokens: 2,771.
Actual cost: $0.0022152.
Active reservations after completion: 0.

Saved artifact: 50d91a70-20cc-4eed-aa2a-41c8c074f48b.
Owner: local-teacher-1.
State: DRAFT / HUMAN_REVIEW_REQUIRED.
Smart History: one generated version persisted after evidence/document/quality validation.

Read-back independently checked every stored sourceEvidence and answerEvidence ID and its page support. No further provider request or approval was performed.

Machine-readable result: GRADE11-PAGE-CANARY-RESULT.json.
