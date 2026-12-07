# Test B — Exam

**Blocked — AUTHORIZED CONTENT REQUIRED.** No real exam candidate was prepared. No actual lesson IDs, titles, edition, page ranges, source size or review status are available. The table records the reproducible synthetic mock baseline.

| Field | Mock baseline |
| --- | --- |
| Task and scope | Exam, Grade 7 Mathematics, semester 1, unit 2 |
| Lessons | `rational-0` · جمع الأعداد النسبية and `rational-1` · طرح الأعداد النسبية |
| Edition and spans | `synthetic-math7-s1-u2-v1` · `pilot-span-1`, fictional page 24, and `pilot-span-2`, fictional page 25. Two separate source groups. |
| Configuration | Balanced, 45 minutes, 20 marks. 5 multiple-choice × 1, 5 true/false × 1, 2 short-answer × 2, 2 problems × 3. 14 questions. |
| Source size | 686 characters, ~1,308 input tokens including prompt and schema |
| Planning estimate | 1,400–3,400 output tokens for a 14-question paper. Estimate only. |
| Review status | Synthetic spans reviewed for engineering. Real source and lesson review pending. |

The strict JSON schema requires a title, instructions and questions. Each question requires a type, selected lesson ID, prompt, expression or null, options, answer, integer marks and rubric. Local validation checks the question counts, marks and coverage of both selected lessons.

For the actual candidate, source relevance, leakage beyond the two selected lessons, source sufficiency, formula integrity and final input size are **not verified**. The schema and separate source groups are verified with fixtures. Two approved real lessons in the same edition and a reviewed local preview are required.
