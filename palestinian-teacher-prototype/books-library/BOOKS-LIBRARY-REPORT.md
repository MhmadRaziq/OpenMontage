# Teacher textbook library

Open **الكتب** within the workspace, or visit `/app/books`. The `/books` alias reaches the same authenticated workspace. Book details use `/app/books/<assignmentId>`. Links preserve the curriculum filters and current reader page.

| Measure | Verified local catalog |
| --- | ---: |
| Grades | 12 |
| Teacher-selectable assignments | 258 |
| Teacher-visible PDF assignments | 258 |
| Teacher-visible textbook editions with PDFs | 230 |
| Distinct physical PDFs backing those editions | 202 |
| Unavailable subject notices in the teacher export | 1 |
| Temporary working copies kept private | 4 |
| Cover thumbnails generated | 202 |

The library reads the teacher-safe publication. The server resolves each published assignment through the canonical edition and checksum-indexed file records in `curriculum-data/`. It checks the publication, official-file and availability flags independently of lesson grounding. A local file outside that scope stays inaccessible through the reader, cover and PDF endpoints. The four private copies include Grade 12 Mobile Applications and the Grade 11 Sharia reading and grammar copy. The latter scope appears as an unavailable subject notice. Other unpublished audit rows remain outside teacher choices.

Grade 8 Science, Semester 1 opens the 108-page official textbook. The details page shows four units and 13 lesson entries. The first lesson links to physical page 8. The reader uses original PDF page rendering with previous/next, page-number entry, zoom and fit-width controls. The standalone HTTP server returned an inline PDF with working byte ranges. The worksheet, exam and lesson-preparation actions remain gated until the pilot has an active reviewed source.

Grade 11 Industrial branch browsing passed against the published catalog. The current teacher export contains no published specializations. Grade 11 and Grade 12 specialization selectors, branch-common inheritance and specialty-specific results were tested with isolated catalog fixtures. Arabic search covers textbook titles, available aliases, subjects, grades, branches and specializations. It normalizes the search terms while displaying the published book title.

## Verification

Lint, typecheck, 61 automated tests, all 17 mock-only Playwright tests and the production build passed. The reader and landing route were verified at desktop size, and the library was checked in RTL at 768 × 1024 and 390 × 844 for horizontal overflow. Playwright also verified that the private copies and out-of-range pages are rejected. No AI calls or curriculum evidence changes were made.

| Screenshot | File |
| --- | --- |
| Library home | [01-books-home.png](screenshots/01-books-home.png) |
| Grade selected | [02-grade-selection.png](screenshots/02-grade-selection.png) |
| Subject books | [03-subject-books.png](screenshots/03-subject-books.png) |
| Book details | [04-book-details.png](screenshots/04-book-details.png) |
| In-app PDF reader | [05-pdf-viewer.png](screenshots/05-pdf-viewer.png) |
| Grade 11 Industrial | [06-grade11-industrial.png](screenshots/06-grade11-industrial.png) |
| Unavailable book | [07-missing-book.png](screenshots/07-missing-book.png) |
| Mobile | [08-mobile.png](screenshots/08-mobile.png) |

The standalone server needs the canonical data mount and Poppler for on-demand page rendering. Cover generation uses Poppler and WebP and caches by SHA-256 in private storage. A second generation pass reused all 202 thumbnails. The workspace is session-gated. The reader endpoints serve the published official allowlist and do not enforce a separate user session. Commercial AI reuse rights remain unverified.

BOOK LIBRARY READY
