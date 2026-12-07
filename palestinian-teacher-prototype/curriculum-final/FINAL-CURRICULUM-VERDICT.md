PRODUCTION CURRICULUM HAS UNRESOLVED GAPS

The current selection tree contains 258 high-confidence, file-verified assignments for the 2026/27 product. One independently confirmed current book is still unavailable. The broader vocational textbook roster requires Ministry confirmation. Coverage in the confirmed subset does not establish completion of the national roster.

| Measure | Result |
|---|---:|
| Grades represented | 12 |
| Official named branches and paths | 14 |
| Official structure including Grades 1–9 general paths | 23/23 (100%) |
| Extended audit structure, including four provisional grade-specific paths | 27/27 |
| Canonical specialization identities | 36 |
| Grade-placed specialization scopes | 46/46 (100% structural) |
| Placed scopes with an exact verified book and term | 32/46 |
| Placed scopes with any validated official book candidate | 33/46 |
| Current-confirmed specialization scopes on school-level evidence | 8, including one with explicit grade in the recent local source |
| Current-unconfirmed specialization scopes | 9, including the unplaced Aluminum and Metal Forming offering |
| Other placed scopes | 6 probable, 24 historical-only |
| Distinct registered validated official PDFs | 295 |
| Exact file coverage against prior observed core requirements | 319/356 (89.6%) |
| Observed core requirements with any verified official file candidate | 349/356 (98.0%) |
| Independently confirmed current book coverage | 258/259 (99.6%) |
| Current applicability among all normalized rows with verified file candidates | 258/351 (73.5%) |
| Current applicability among observed core rows with an exact file/scope match | 258/319 (80.9%) |
| Missing independently confirmed current books | 1 |
| Broken official links on record | 12 overall. Eleven earlier URLs have same-scope alternatives. One has no verified replacement. |
| Unknown grade/branch placements | 1 |
| Prior gap and audit decisions retained | 731 |

The 14 previously absent structural specialization mappings are represented. Thirteen lack a verified file candidate and the fourteenth has a validated Grade 12 Graphic Design pilot edition with no confirmed term. All 14 still need an exact verified textbook assignment. Thirteen unsupported production scope mappings were excluded from normalized selections while their historical evidence remains recorded. The five missing subject scopes now have explicit placements and auditable textbook or term gaps.

Eight school-confirmed rows have evidence of recent named school offerings. National 2026/27 specialization-book assignments for those eight remain unverified. They are excluded from teacher selection.

## Remaining blockers

- Grade 11 Sharia Semester 2 **المطالعة والقواعد والعروض والتعبير**. The official file remains BROKEN_OFFICIAL_NO_REPLACEMENT. [Official subject tab](https://elearn.edu.ps/c11/11re/ar11-re1p2/)
- Official 2026/27 national specialization and textbook assignments for Grades 11–12, including the use of the 2021 vocational editions, Grade 12 Home Economics and Hospitality, and the missing Grade 12 Agricultural subject books.
- Grade 12 Industrial Graphic Design term, Grade 12 Sharia Creed student edition, the current precedence of conflicting Ministry and Portal files, and the Agricultural Technology term.
- The national scope of the current Yatta Aluminum and Metal Forming offering, as well as the status or equivalence of the legacy Grade 12 commercial and technological labels. [Ministry clarification pack](MINISTRY-CLARIFICATION-PACK.md)

Rights for commercial AI use remain unverified. No external model requests or production database writes were made.

## Deliverables

- [Current production tree](CURRENT-PRODUCTION-TREE.json) and [teacher selection tree](TEACHER-SELECTION-TREE.json)
- [Full audit tree](ALL-KNOWN-CURRICULUM-TREE.json)
- [Original gap decisions](GAP-DECISIONS.csv) and [Ministry questions](MINISTRY-UNRESOLVED.csv)
- [Official evidence and health](SOURCE-HEALTH.md)

## Verification

Lint, typecheck, build, 34 unit tests, 15 curriculum tests, and the existing curriculum source-span check passed. Two consecutive imports against disposable PostgreSQL returned identical counts and row checksums for 295 file records, 46 specialization scopes, 361 normalized assignments, and 731 reconciliation decisions. The database visibility view independently selected 258 assignments. The Graphic Design candidate remained hidden, the Agricultural Technology alias used one physical file, the 44 new lesson starts stayed automatically extracted, and the anonymous role could not query the audit view.
