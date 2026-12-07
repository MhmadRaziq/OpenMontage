# Palestinian curriculum ingestion

The snapshot covers observed catalogs for Grades 1–12. Its official coverage is partial. Use [the completeness report](reports/COMPLETENESS.md) to distinguish a missing official book from an index-only listing, unverified semester, or inaccessible source.

## Use the snapshot

- [Master expected inventory](master-expected-catalog.csv) records source observations. [Book editions](master-catalog.csv) group identical reader identities and official document URLs.
- [Completeness matrix](completeness-matrix.csv) breaks coverage down by grade, track, semester, and subject.
- [Versioned JSON](curriculum-master.json) stores the hierarchy and a separate edition dictionary. Both terms can reference the same edition. The unknown term has its own section.
- The local developer route `/dev/curriculum` has **عرض الفهرس الرئيسي**. It shows checksums, source URLs, rights, and extraction status. Teachers can open **الفهرس الفلسطيني** in the Books view to browse officially validated book metadata. The existing synthetic lessons remain separate and continue to power generation.

## Run from the project directory

Use Node, local Chrome or Playwright Chromium, and Poppler (`pdfinfo` and `pdftotext`). macOS also supports PDF outline extraction through Swift and PDFKit. Playwright discovery opens a visible browser.

```sh
npm run curriculum:discover -- --dry-run
npm run curriculum:outline
npm run curriculum:download
npm run curriculum:validate
npm run curriculum:parse
npm run curriculum:report
npm run curriculum:test
```

Discovery writes a checkpoint after each page. It follows observed public links and consumes existing evidence by default. The dry run writes inventory metadata and makes no PDF transfers. Pass `--retry` to recheck failed work. `--source moe|eschool|ibnsina|nerd`, `--grade 7`, `--track scientific`, and `--semester 1` narrow the relevant stage or inventory count. The shared inventory always retains prior observations. Because term filters require metadata, semester filtering does not prevent the browser from opening a shared grade or source index page.

The downloader uses two workers, waits between transfers, backs off on transient server responses, and rejects redirects that leave the approved government hosts. Each valid PDF receives a SHA-256 checksum, verified page count, original filename, private storage path, and commercial AI rights status. Parse stores page-level JSONL and retains separate printed and PDF page numbers. It checks candidate offsets against page folios and extracts spans only when both boundaries are supported. OCR is flagged from text density. Saved index outline titles and page references are provenance metadata and never serve as generation text.

## PostgreSQL

Apply [the migration](../supabase/migrations/202611240002_curriculum_catalog.sql) as a database owner. The normalized tables are in the private `curriculum` schema, compatible with PostgreSQL 14 and Supabase. Set `CURRICULUM_DATABASE_URL` outside version control and run `npm run curriculum:ingest`. The transaction UPSERTs catalog metadata, file references, hierarchy, crawl events, and source observations. Run [the SQL checks](../supabase/tests/curriculum.sql) against an imported development database.

The release snapshot omits private file paths and content. When cataloging on this development machine, original files and extracted text are in ignored `curriculum-storage/`, and transfer state is in ignored `curriculum-ingestion/.state/`. Do not publish either directory. Source URLs on official Ministry pages and public availability do not establish commercial AI reuse rights. The published frontend payload contains titles and hierarchy metadata only.

## Coverage limits

The working Grade 12 Ministry listing published usable files under five branches. The ministry-wide textbook index returned HTTP 500 during discovery and E-School returned HTTP 403. The Ministry’s Gaza packages showed additional program labels. Those packages are evidence of programs and are recorded separately from textbook evidence. IbnSina’s public shelves yielded 216 reader IDs against its published count of 217. Index-only versions and candidate duplicates are kept pending verification. They do not fill official gaps.

[Catalog statistics](reports/MASTER-CATALOG.md) · [Crawl evidence](reports/CRAWL-SUMMARY.md) · [Rights status](reports/RIGHTS-STATUS.md)

## Official-source recovery

The Phase 4 evidence comes from public textbook tabs on the Ministry-linked Palestinian Education Portal. The portal's named Azure textbook namespace is trusted only for downloads explicitly published on those official pages. Use `npm run curriculum:recover` to replay the six batches from the captured links, or pass a batch such as `npm run curriculum:recover -- 7-9`. Each transfer refreshes the completeness matrix. Each batch then validates the files, extracts page-aware text, and writes its report. The stored book files, text and outline helper are local.

Apply `202611240003_official_recovery.sql` after the base catalog migration when importing the recovery snapshot. The reporting export distinguishes exact verified scope, official metadata, index-only evidence, and boundaries that still need review. The [official coverage report](../official-recovery/FINAL-OFFICIAL-COVERAGE.md) explains the fixed 427-row benchmark and the expanded scope counts.
