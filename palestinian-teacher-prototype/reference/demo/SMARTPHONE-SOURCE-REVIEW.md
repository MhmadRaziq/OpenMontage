# Grade 11 Smartphone Applications source review

Decision: **BLOCKED — not approved for source-grounded generation**.

Review type: assistant source-quality audit requested by the user. This is not a saved HUMAN_REVIEWED decision. No reviewer identity was fabricated.

## Source identity and scope

- Assignment: `official-cef204244380dea6d2`.
- Edition: `ps-edition-e6dc4913be02c0ba8b9c`.
- PDF: `curriculum-data/catalog/files/sha256/f3/f31a73c73775deafe27b8d1b71afac215da29b0e56bacf890ffc0178e4d2aaa3.pdf`.
- SHA256 recomputed and matched: `f31a73c73775deafe27b8d1b71afac215da29b0e56bacf890ffc0178e4d2aaa3`.
- Selected lesson: `final-lesson-8bb347487e4920085671`, أساسيات البرمجة في بناء برنامج 1.
- Boundary visually checked: physical 67 (printed 63) starts the first programming situation; physical 94 (printed 90) concludes its activity/questions; physical 95 (printed 91) explicitly begins programming situation 2. The supported proposed range is 67–94. Catalog pageEnd remains unknown; no catalog record was changed.
- Current-year applicability remains CURRENT_UNCONFIRMED; a readable official archival PDF does not establish 2026/27 assignment.

## Quality findings

Technical scan covered the existing extracted text for all 28 pages, physical 67–94. All 28 pages contain U+FFFD replacement characters: **291 total**. This extraction cannot be approved as a faithful source transcription.

Direct visual comparison in this audit covered physical pages 67, 83, 88, 94 and 95. This is a targeted sample, not a claim of a complete 28-page visual approval.

- Physical 83 / printed 79: the PDF shows intact Kotlin print/println examples. The stored extraction interleaves bidi controls and reverses code punctuation; for example the main signature is stored in the order `{ )>fun main(args: Array<String` with directional controls. It must not be consumed as plain runnable source. The Arabic output-heading also contains a replacement character.
- Physical 88 / printed 84: the PDF arithmetic table and precedence example are legible. Extracted Arabic around parentheses, precedence and execution direction contains replacement characters and detached-looking combining sequences. No deterministic spelling repair has been attempted.
- Physical 94 / printed 90: the concluding programming activity and questions are visible. Their existence supports the boundary, but does not make the damaged extracted text safe.

The original rendered pages remain authoritative. No OCR or AI was run, and no textbook content was sent externally.

## Application blockers confirmed in code

1. `server/local/demo-catalog.ts` exposes this archival outline as AUTO_EXTRACTED with `hasSource:false`; it is a demo catalog preview, not a reviewed grounding source.
2. `server/curriculum/grounding-dev.ts` loads the existing single pilot repository and rejects other edition IDs. Its review endpoint does not currently review this Grade 11 edition.
3. `src/features/TeacherCurriculum.tsx` requires both the pilot book ID and `lesson.hasSource` to enable Next. Saving an unrelated approval or relabeling this outline would not provide a safe Grade 11 generation path.
4. `server/curriculum/textbook.ts` requires fresh approved page records plus explicit title/boundary decisions and a reviewer identity for HUMAN_REVIEWED. This audit did not bypass those requirements.

## Disposition

Source-file checksum: PASS.
Proposed lesson boundary 67–94: PASS (assistant boundary inspection).
Existing extracted-text fidelity: FAIL.
Grade 11 review/runtime source registration: MISSING.
Generation approval: NOT GRANTED.

Next work required: prepare and validate a faithful source for this exact lesson, then connect this edition to the existing review/source eligibility workflow without weakening the Grade 8 gates or claiming current-year applicability. Perform whole-range visual review before saving a final review decision.

Human approvals, catalog state, original PDF, lesson data, provider settings and application code were unchanged. No tests were run because only this audit report and local inspection artifacts were written. Provider calls: 0.

## Per-page extraction audit

| Physical page | Replacement characters |
|---|---:|
| 67 | 19 |
| 68 | 17 |
| 69 | 14 |
| 70 | 9 |
| 71 | 7 |
| 72 | 4 |
| 73 | 4 |
| 74 | 7 |
| 75 | 8 |
| 76 | 4 |
| 77 | 6 |
| 78 | 14 |
| 79 | 11 |
| 80 | 16 |
| 81 | 9 |
| 82 | 12 |
| 83 | 3 |
| 84 | 12 |
| 85 | 30 |
| 86 | 28 |
| 87 | 13 |
| 88 | 9 |
| 89 | 5 |
| 90 | 3 |
| 91 | 2 |
| 92 | 4 |
| 93 | 5 |
| 94 | 16 |
