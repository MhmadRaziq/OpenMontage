NOT YET COMPLETE

# Palestinian textbook certification V2

The targeted pass raised exact-scope, official-file coverage from **257/356 (72.2%)** to **319/356 (89.6%)**. This is coverage against the same observed official inventory, including provisional vocational entries. The portal's dated vocational table still does not establish a complete 2026–27 roster. [Original certification](FINAL-CERTIFICATION.md) · [Current matrix](current-official-matrix.csv)

| Measure | Result |
| --- | ---: |
| Expected core textbook requirements | 356 |
| Verified exact-scope database matches | 319 |
| Newly ingested official PDFs | 61 |
| Remaining without a verified match | 37 |
| Remaining manual-review requirements | 36 |
| Broken core requirements without a replacement | 1 |
| Remaining reachable PDFs from the original 61-row queue | 0 |
| Official edition conflicts reviewed | 34 |
| Remaining distinct alternate-listing conflicts | 30 |
| Explicitly unresolved production path classifications | 1 |

## Targeted ingestion

The 61 distinct PDFs comprise 50 industrial, six hospitality, three home economics and two agricultural requirements, all in Grade 11. Each passed the PDF signature and page-count checks, was hashed with SHA-256, and was extracted to page-level text in private storage. The database records preserve the listing URL and grade, branch, named specialization where present, semester, subject and resource type. Annual books retain a single assignment with both terms. The official page last updated this list in February 2021. Its exact mappings are verified, and the 61 assignments remain `current_unconfirmed` and excluded from teacher choices pending a current roster. [Official vocational listing](https://elearn.edu.ps/11m/) · [Verified assignments](gap-closure/verified-scopes.json) · [Transfer results](gap-closure/download-results.json)

## Edition decisions

Four alternate URLs had identical SHA-256 checksums. That fully resolved Grade 11 Entrepreneurship Accounting Semester 2 and added one verified match beyond the 61 ingestions. The Grade 12 Industrial Islamic Education, Literary English and Literary Reading Plus aliases each still have a distinct Ministry release. The remaining decisions classified 26 pairs as different releases and four as unresolved. Distinct files and their official source URLs were preserved separately. The Grade 12 Entrepreneurship Arabic alternate has an academic-path cover while the portal assignment is vocational. [All 34 edition decisions](gap-closure/OFFICIAL-EDITION-DECISIONS.csv) · [Ministry textbook listing](https://www.moe.edu.ps/class12/books)

## Remaining gaps

- Of the 37 original manual-review requirements, **one** reached a high-confidence verified match and **36** remain open. Three have no official PDF for the exact scope: Grade 12 Agriculture Semester 1 animal production and plant production, and Grade 12 Sharia annual creed. Remaining review items include competing releases and unclear semester assignments. [Per-requirement review](gap-closure/MANUAL-REVIEW-DECISIONS.csv) · [Remaining requirements](OFFICIAL-MISSING.csv)
- Grade 11 Sharia Semester 2 Arabic reading and grammar remains `OFFICIAL_LINK_BROKEN_NO_REPLACEMENT`. The explicit library URL still returns HTTP 404. The official lessons and Gaza packages checked did not establish a replacement full textbook. Eleven other broken URLs are alternative listings for scopes with validated books. [Playwright evidence](gap-closure/broken-link-evidence.json) · [Broken link decision](gap-closure/BROKEN-CORE-DECISION.json)
- Grade 11 vocational is a duplicate umbrella scope. Grade 12 commercial and unscoped Grade 11 are third-party classifications. Unscoped Grade 10 is a shared-subject category and needs verified named-path mappings for teacher selection. Grade 12 technological is retained as a legacy branch. Grade 12 Home Economics remains the one explicitly unresolved national production path in the applicability table. Grade 12 Hospitality has historical evidence and no certified current national roster. The new scope and edition flags keep these records available for audit while excluding unsupported teacher choices. [Branch applicability](gap-closure/BRANCH-APPLICABILITY.csv) · [Ministry historical branch evidence](https://moe.edu.ps/c/12970)

## Reproduction

From the project root, run the targeted importer only when files need to be fetched or revalidated, then rebuild the local catalog and certification.

```sh
node curriculum-ingestion/gap-close.mjs
npm run curriculum:inventory
npm run curriculum:report
node curriculum-certification/certify.mjs
node curriculum-certification/gap-closure/review.mjs
```

The frozen baseline preserves all original gap rows and the 34 edition conflicts. The comparison PDFs are private evidence and do not count as newly ingested textbooks. The SQL migration stores the scoped assignments and production applicability for configured databases.

## Verification

The final audit recalculated all 61 SHA-256 checksums, checked every extracted page count, and reconciled each assignment to the certification matrix and teacher-catalog exclusion. Lint, typecheck, application tests, 15 curriculum tests, two mock-only Playwright curriculum tests and the build passed. Two imports into temporary PostgreSQL retained exactly 61 scoped assignments and zero current teacher choices for those assignments. No production database was modified.
