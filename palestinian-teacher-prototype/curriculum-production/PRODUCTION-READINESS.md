# 2026/27 production curriculum readiness

| Measure | Count |
| --- | ---: |
| Distinct validated official PDFs in the local archive | 294 |
| Observed core requirements | 356 |
| Requirements with validated official files at exact scope | 319 |
| Requirements with a validated official candidate file, including unresolved scopes or editions | 349 |
| Current-confirmed book assignments eligible for automatic visibility | 258 |
| Distinct editions in those confirmed assignments | 230 |
| Current-probable assignments requiring admin review | 29 |
| Current-unconfirmed observed assignments | 65 |
| Unknown observed assignments | 3 |
| Broken official core assignment | 1 |
| Historical or legacy-only editions identified in the audit | 10 legacy |
| Ministry clarification export | 98 assignment rows and 8 scope questions |

**File coverage** is **319/356 (89.6%)** at exact scope. **Current-production coverage** is **258/259 (99.6%)** among the independently verified current assignments, including the known broken Grade 11 Sharia requirement in the denominator. The current denominator is the verified subset from the checked official pages. It does not establish the national 2026/27 roster. [Confirmed teacher tree](CURRENT-CURRICULUM-TREE.json) · [Full private audit](ALL-KNOWN-CURRICULUM-TREE.json)

## Current branches

The live Education Portal lists two Grade 10 paths, Academic and Vocational. Grades 11 and 12 each list Scientific, Industrial, Agricultural, Literary, Sharia and Entrepreneurship. Grade 11 مهني is an umbrella landing page that points to the Industrial library and does not establish a seventh Grade 11 branch. Exact Grade 1–12 assignments in the teacher tree have official links, known semester coverage, matching validated files and no unresolved edition conflict. The broader provisional denominator retains its prior audit history. [Education Portal navigation](https://elearn.edu.ps/) · [Grade 11 umbrella page](https://elearn.edu.ps/c11/11-meh/) · [Live verification record](evidence/portal-checks.json)

## Vocational specialties and named schools

All 61 files from the 16 February 2021 vocational listing remain in the audit, with independent flags for file verification and current applicability. Recent school-level evidence confirms eight corresponding specialties across 13 of those assignments: beauty, graphic design, automotive mechatronics, electrical installations, refrigeration and air conditioning, smart building technology, interior design and decoration, and automotive electrical. No school notice establishes national assignment of those PDFs. The Yatta school serves Grades 11 and 12 overall. Kafr Rai expressly identifies Grade 11 beneficiaries for automotive electrical and electrical installations. [Yatta opening](https://www.moe.edu.ps/c/30830) · [Kafr Rai workshop](https://www.moe.edu.ps/c/30826) · [Beit Rima opening](https://www.moe.edu.ps/c/30664) · [Per-file applicability](VOCATIONAL-APPLICABILITY.csv)

Yatta's aluminum and metal forming offering is distinct from the older welding or turning textbook scopes. Jericho's fashion design workshops corroborate a related field, with exact equivalence to the old clothing design specialization held for review. A recent school-wide computer lab or solar installation does not establish a computer maintenance or renewable energy vocational intake. [Yatta opening](https://www.moe.edu.ps/c/30830) · [Jericho workshops](https://www.moe.edu.ps/c/30817) · [School energy agreement](https://www.moe.edu.ps/c/30690)

| Scope | School or program evidence | Grade 11 and 12 applicability |
| --- | --- | --- |
| Home Economics | The Ministry's 2025/26 yearbook counts 1,048 Grade 11 and 837 Grade 12 students in northern directorates. Sinjil confirms a named school workshop. | 2026/27 grade-by-specialization rosters remain unconfirmed. Grade 12 Gaza resources are regional. The notices do not establish current assignment of the 2021 books. |
| Hospitality | The same yearbook counts 167 Grade 11 and 144 Grade 12 students in northern directorates. The Ministry also publishes a Grade 12 hotel management and reception package for Gaza. | Both grades had recent enrollment. Their 2026/27 school and textbook rosters remain unconfirmed and the branch stays outside automatic selection. |

[Ministry yearbook, Table 8](https://www.moe.edu.ps/uploads/2026_book.pdf#page=26) · [Sinjil Home Economics](https://www.moe.edu.ps/c/30580) · [Ramallah school](https://www.moe.edu.ps/c/10774) · [Gaza resources](https://www.moe.edu.ps/gaza/subjects)

## Teacher selection and remaining gaps

The normal teacher catalog fetches `CURRENT-CURRICULUM-TREE.json` and rejects entries missing either verification flag. Teacher setup and account choices use that tree. Prototype fixtures remain available only in explicit local fixture mode. Official book browsing is available, while production resource generation awaits a validated lesson-source integration. The audit and historical editions are retained privately. Probable books need review before they can enter the confirmed tree.

All 36 remaining manual-review requirements were re-evaluated for teacher visibility and remain outside the automatic tree. Grade 11 Sharia Semester 2 Arabic reading and grammar remains `BROKEN_OFFICIAL`. The live lesson page and branch library point to the broken official file. Home Economics, Hospitality and the technological and commercial labels remain on the Ministry clarification list. [Manual decisions](MANUAL-APPLICABILITY.csv) · [Sharia textbook listing](https://elearn.edu.ps/c11/11re/ar11-re1p2/) · [Ministry clarification](MINISTRY-CLARIFICATION.md)

The confirmed-only subset is gated for browsing. A complete 2026/27 release remains blocked on the unconfirmed rosters, unresolved edition decisions and broken official book.

## Verification

Lint, typecheck, application and curriculum tests, two mock-only Playwright tests, and the production build passed. Two local PostgreSQL imports retained all applicability decisions with exactly 258 confirmed rows. The publication check matched every public book and semester reference to a confirmed audit assignment, and the export reconciled all 61 vocational and 36 prior manual-review rows. No Ministry request was sent and no AI provider was called.

NOT YET SAFE FOR PRODUCTION CURRICULUM SELECTION
