# Source isolation report

Retrieval resolves the anchor lesson to a unit and edition, checks the grade, subject and semester, then matches each requested lesson ID and its exact edition against the private source dataset. It rejects missing, empty, retired or out-of-scope sources and rejects draft spans on the generation path. The local inspector can show draft spans for review.

| Check | Expected result |
| --- | --- |
| A alone, B alone | Only that lesson's text and source page |
| B then A | Two separate groups in request order |
| Two spans for A | Both remain under A with separate provenance |
| Grade 8 inside Grade 7 | Rejected |
| A real record in a test-only Semester 2 | Works in its own scope and is rejected in Semester 1 |
| Same lesson ID with another edition's span, wrong unit, duplicate request | Rejected |
| Invalid catalog references, duplicated orders or IDs, reversed page range, empty reviewed source | Rejected at import |
| Artifact after generation | Snapshot has lesson IDs, edition IDs, source span IDs, pages and checksums. Lesson text is absent. |
| Large context | Warning appears with the full supplied text intact |
| Math line cleanup | Five Arabic and math cases retain exact expression order |

The browser tests cover both developer pages, exact sample text and page references, private file restrictions, a real Books-to-mock workflow and persistence of the generated provenance snapshot.

## Verification results

- `npm run curriculum:check` passed for four spans.
- `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` passed. All 23 unit tests passed. The adapter contract test uses a fake transport and asserts that the preview payload matches the adapter payload.
- `E2E_MOCK_ONLY=1 npm run test:e2e` passed all three mock scenarios using the locally installed Chrome executable. Both attempted direct requests for source files returned HTTP 403. The browser recorded zero generation or model requests during the curriculum scenario.
- The built frontend was checked for all four private text passages and the developer views. It contains the public catalog and provenance metadata.
