import { seedFinalCurriculum } from "./final-seed.mjs";
import { csv, gradeId, gradeLabel, id, json, key, load, rights, root, semesterId, semesters, write } from "./catalog.mjs";
import { scopePolicy } from "./scope-policy.mjs";

const grades = Array.from({ length: 12 }, (_, i) => ({ id: gradeId(i + 1), number: i + 1, label: gradeLabel(i + 1) }));
const terms = [{ id: semesterId(1), number: 1, label: "الفصل الأول" }, { id: semesterId(2), number: 2, label: "الفصل الثاني" }];
const table = (fields, rows) => [
  "| " + fields.join(" | ") + " |", "| " + fields.map(() => "---").join(" | ") + " |",
  ...rows.map((row) => "| " + row.map((value) => String(value ?? "—").replace(/\|/g, "\\|")).join(" | ") + " |"),
].join("\n");

const summarizeBooks = (books) => ({
  unique_books: books.length, official: books.filter((book) => book.downloadable).length,
  validated: books.filter((book) => book.file).length, text_parsed: books.filter((book) => book.file?.textStatus === "parsed").length,
  needs_ocr: books.filter((book) => book.file?.needsOcr).length,
  with_units: books.filter((book) => book.units.length).length,
  with_lessons: books.filter((book) => book.unassignedLessons.length || book.units.some((unit) => unit.lessons?.length)).length,
});
const labels = { 1: "الفصل الأول", 2: "الفصل الثاني", unknown: "الفصل غير محدد" };

function publicBook(book) {
  const file = book.file && {
    checksum: book.file.checksum, pageCount: book.file.pageCount, textStatus: book.file.textStatus,
    originalFilename: book.file.originalFilename, needsOcr: book.file.needsOcr ?? false,
  };
  const units = book.units.map((unit) => ({
    ...unit, lessons: unit.lessons.map(({ source, ...lesson }) => ({ ...lesson, hasSource: Boolean(source) })),
  }));
  return { ...book, file, units };
}

const publicationPath = "curriculum-production/CURRENT-CURRICULUM-TREE.json";
const auditPath = "curriculum-production/ALL-KNOWN-CURRICULUM-TREE.json";
const confirmedBookIds = () => new Set(Object.entries(load(publicationPath, {}).books ?? {})
  .filter(([, book]) => book.current_status === "CURRENT_CONFIRMED" && book.file_verified && book.current_applicability_verified)
  .map(([id]) => id));

export function report(data, pages, files, runs) {
  const isCurrent = confirmedBookIds();
  const books = Object.fromEntries(data.books.map((book) => [book.id, { ...publicBook(book), isCurrent: isCurrent.has(book.id) }]));
  const trackLabels = Object.fromEntries(data.tracks.map((track) => [track.id, track.label]));
  const byGrade = (number) => data.matrix.filter((row) => row.grade === number);
  const hierarchy = grades.map((grade) => ({
    ...grade,
    tracks: [...new Set([null, ...data.gradeTracks.filter((entry) => entry.grade === grade.number).map((entry) => entry.track),
      ...byGrade(grade.number).map((entry) => entry.track)])].map((track) => ({
      id: track, label: trackLabels[track] ?? "عام",
      semesters: [1, 2, "unknown"].map((semester) => ({
        number: semester, label: labels[semester],
        subjects: byGrade(grade.number).filter((row) => row.track === track && row.semester === semester).map((row) => ({
          id: row.subject, bookIds: row.books, status: row.status, expected: row.expected,
          recoveryStatus: row.recovery_status,
        })),
      })),
    })),
  }));
  const metadata = { schemaVersion: 1, version: id("catalog", data.books.map((book) => [
    book.id, book.status, book.semesterScope, book.file?.textStatus, book.units, book.unassignedLessons, book.scopeAssignments,
  ]), data.matrix), hierarchy, books, subjects: data.subjects, tracks: data.tracks,
    gradeTracks: data.gradeTracks, scopePolicy, academicYears: [], snapshotAt: pages.map((p) => p.seenAt).sort().at(-1) ?? null };
  json(root + "/curriculum-master.json", metadata);
  const official = data.books.filter((book) => book.file && book.official);
  const expected = data.matrix.filter((row) => row.expected);
  const missing = expected.filter((row) => !row.official_found);
  const broken = [
    ...pages.filter((page) => page.error).map((page) => ({ url: page.job.url, final_url: page.finalUrl, source: page.job.source, http_status: page.status, error: page.error, kind: "navigation" })),
    ...Object.values(files).filter((file) => file.status === "broken").map((file) => ({ url: file.url, final_url: file.finalUrl, source: "official", http_status: file.httpStatus, error: file.error, kind: "download" })),
  ];
  const catalog = data.books.map((book) => ({
    book_id: book.id, grade: book.grade, tracks: book.trackIds, semester: book.semesterScope, subject_id: book.subjectId,
    title: book.title, edition_label: book.editionLabel, academic_year: book.academicYearId, canonical_url: book.canonicalUrl,
    rights: book.rights, status: book.status, resource_type: book.resourceType, metadata_source: book.metadataSource, sha256: book.file?.checksum, pages: book.file?.pageCount,
    unit_count: book.units.length, lesson_count: book.unassignedLessons.length + book.units.reduce((n, unit) => n + (unit.lessons?.length ?? 0), 0),
  }));
  csv(root + "/master-catalog.csv", catalog, Object.keys(catalog[0]));
  csv(root + "/completeness-matrix.csv", data.matrix, Object.keys(data.matrix[0]));
  csv(root + "/missing-books.csv", missing.map((row) => ({ ...row, candidate_titles: row.books.map((bookId) => books[bookId].title) })), [...Object.keys(data.matrix[0]), "candidate_titles"]);
  csv(root + "/duplicates.csv", data.duplicates, ["kind", "checksum", "books"]);
  csv(root + "/source-conflicts.csv", data.conflicts, ["grade", "track", "subject", "book_id", "kind", "evidence"]);
  csv(root + "/broken-links.csv", broken, ["kind", "source", "url", "final_url", "http_status", "error"]);

  const shelfIds = new Set(data.books.filter((book) => book.bookId).map((book) => book.bookId));
  const stats = {
    grades: new Set(data.rows.map((row) => row.grade)).size,
    tracks: data.tracks.length, subjects: data.subjects.length,
    expectation_evidence_rows: data.rows.length,
    expected_scope_rows: expected.length, ibnsina_shelf_ids: shelfIds.size, ibnsina_advertised: 217,
    ibnsina_reconciliation_gap: 217 - shelfIds.size,
    ...summarizeBooks(data.books),
    official_with_units: data.books.filter((book) => book.official && book.units.length).length,
    official_with_lessons: data.books.filter((book) => book.official && book.units.some((unit) => unit.lessons.length)).length,
    private_lesson_spans: data.books.reduce((n, book) => n + book.units.flatMap((unit) => unit.lessons).filter((lesson) => lesson.source).length, 0),
    unique_pdf_files: new Set(data.books.flatMap((book) => book.file ? [book.file.checksum] : [])).size,
    exact_duplicate_groups: data.duplicates.filter((row) => row.kind === "exact_duplicate").length,
    probable_duplicate_groups: data.duplicates.filter((row) => row.kind === "probable_duplicate").length,
    different_edition_groups: data.duplicates.filter((row) => row.kind === "different_edition").length,
    expected_rows_without_official_sources: missing.length, blocked_or_broken_navigation: pages.filter((page) => page.error).length,
    broken_official_download_links: broken.filter((entry) => entry.kind === "download").length,
    manual_review_books: data.books.filter((book) => book.status === "manual_review" || book.semesterScope === "unknown").length,
    coverage_status: expected.every((row) => row.status === "complete_official") && !broken.length ? "complete_official" : "partial",
  };
  json(root + "/statistics.json", stats);
  const summary = Object.entries(stats).map(([name, value]) => [name.replace(/_/g, " "), value]);
  const make = (name, body) => write(root + "/reports/" + name + ".md", body.trim() + "\n");
  const indexNote = "IbnSina advertises 217 textbooks. The number below counts distinct public shelf reader identities actually discovered. Nerd entries often point to grade-level lists, so its advertised books remain candidate records until edition equivalence is verified.";
  make("MASTER-CATALOG", `# Master curriculum catalog

${table(["Metric", "Count or status"], summary)}

${indexNote}

Expected book counts cannot be inferred from the union of index listings alone. The 12 grade records are present, while official book coverage is partial. Each entry retains its source, source terminology, and semester evidence. A checksum identifies verified PDF bytes. The catalog and CSVs contain metadata rather than book text or private file paths.

[Expected catalog](../master-expected-catalog.csv) · [Catalog](../master-catalog.csv) · [Machine-readable snapshot](../curriculum-master.json)

## Source catalogs

- [Ministry Grade 12 textbook listing](https://www.moe.edu.ps/class12/books)
- [Ministry catalog](https://moe.edu.ps/pal-books)
- [Ministry Gaza learning packages](https://www.moe.edu.ps/gaza/subjects)
- [E-School](https://www.eschool.edu.ps/)
- [IbnSina](https://ibnsina.ps/ar/grades)
- [Nerd](https://nerd.ps/)`);
  make("CRAWL-SUMMARY", `# Crawl summary

${table(["Source", "Pages", "Errors", "Book observations"], [...new Set(pages.map((page) => page.job.source))].map((source) => {
    const group = pages.filter((page) => page.job.source === source);
    return [source, group.length, group.filter((page) => page.error).length, group.reduce((n, page) => n + (page.books?.length ?? 0), 0)];
  }))}

${runs.length} CLI crawl run records. Browser discovery used Playwright MCP and visible grade, track, book, and subject links. The Grade 12 selector was changed in the browser to read each visible branch. The Gaza learning packages informed track discovery and remain separate from standard textbook evidence. Blocked pages were recorded in the crawl and skipped.

[Discovery observations](../discovery-evidence.json) · [Official observations](../official-evidence.json)`);
  const counts = (match) => {
    const set = data.matrix.filter(match);
    const known = set.filter((row) => row.expected);
    return [known.length, known.filter((row) => row.official_found).length, known.filter((row) => row.status === "complete_official").length,
      new Set(known.flatMap((row) => row.books)).size];
  };
  make("COMPLETENESS", `# Completeness

**${stats.coverage_status}**

${table(["Grade", "Expected semester 1", "Expected semester 2", "Unknown scope", "Official rows", "Candidates"], grades.map(({ number }) => [
    number, counts((r) => r.grade === number && r.semester === 1)[0], counts((r) => r.grade === number && r.semester === 2)[0],
    counts((r) => r.grade === number && r.semester === "unknown")[0], counts((r) => r.grade === number)[1], counts((r) => r.grade === number)[3],
  ]))}

${table(["Grade", "Track", "Semester", "Expected rows", "Official rows", "Complete official", "Candidates"],
    [...new Map(data.matrix.map((r) => [key(r.grade,r.track,r.semester),r])).values()].map((r) =>
      [r.grade, r.track ?? "general", r.semester, ...counts((item) => item.grade === r.grade && item.track === r.track && item.semester === r.semester)]))}

A semester with no observed listing remains unconfirmed. Unknown scope has its own bucket. Only explicit full-year evidence places one edition in both semesters.

[Completeness matrix](../completeness-matrix.csv)`);
  make("MISSING-BOOKS", `# Unresolved official book coverage

${missing.length} evidence-backed offerings or unknown-scope entries lack a mapped official textbook for the same scope. These rows may have index candidates. They must not be counted as verified government editions.

[Missing and index-only rows](../missing-books.csv)`);
  make("DUPLICATES", `# Duplicate candidates

${stats.exact_duplicate_groups} exact checksum groups, ${stats.probable_duplicate_groups} potential duplicate groups, and ${stats.different_edition_groups} different-edition groups. A shared reader ID or public textbook URL retains one catalog identity across tracks. Different observed URLs and index identities remain separate pending review. Identical PDF bytes share one physical copy.

[Duplicate comparison](../duplicates.csv)`);
  make("SOURCE-CONFLICTS", `# Source conflicts

${data.conflicts.length} disagreement records, including scope discrepancies, title variants for the same official file, and identity conflicts. The report retains source labels and scope evidence side by side. An unknown Ministry scope is left unresolved. A generic title or provider attribution cannot identify a specific edition.

[Source conflict evidence](../source-conflicts.csv)`);
  make("BROKEN-LINKS", `# Broken and blocked links

${broken.length} navigation and download failures. Navigation errors can represent an unavailable catalog or denied access. Download errors identify the attempted canonical PDF.

${table(["Kind", "Source", "Status", "URL"], broken.map((entry) => [entry.kind, entry.source, entry.http_status ?? entry.error, entry.url]))}

[Download and navigation failures](../broken-links.csv)`);
  make("OCR-NEEDED", `# OCR needed

${stats.needs_ocr} validated editions crossed the low-text threshold. The pipeline used PDF text extraction and did not run OCR.

${table(["Book", "Pages", "Readable pages"], data.books.filter((book) => book.file?.needsOcr).map((book) => [book.title, book.file.pageCount, book.file.readablePages]))}`);
  make("UNIT-LESSON-PARSING", `# Unit and lesson parsing

${stats.with_units} editions have unit metadata and ${stats.with_lessons} have lessons. PDF outlines can supply PDF page numbers. Printed table-of-contents and index page numbers remain separate from PDF offsets. Uncertain ranges require review. Index tables of contents are metadata evidence and never provide AI text. Automatic parsing never assigns human-reviewed status.

${table(["Book", "Units", "Lessons", "Evidence"], data.books.filter((book) => book.units.length || book.unassignedLessons.length).map((book) => [
    book.title, book.units.length, book.unassignedLessons.length + book.units.reduce((n,u) => n+(u.lessons?.length ?? 0),0),
    [...new Set([...book.units, ...book.unassignedLessons].map((unit) => unit.extraction))].join(", "),
  ]))}`);
  make("RIGHTS-STATUS", `# Rights status

All ${data.books.length} records carry \`${rights}\`. The original PDF and extracted text live under ignored local storage. The snapshot contains metadata and public source URLs only. No actual-book generation capability is enabled. Confirm commercial AI rights and review sources before enabling that capability.`);
  console.log(JSON.stringify(stats, null, 2));
}

export function sqlSeed(data, pages, files, runs, { includeFinalCurriculum = false } = {}) {
  const statements = ["begin;", "set local standard_conforming_strings = on;"];
  const current = confirmedBookIds();
  const literal = (value) => {
    if (value == null) return "null";
    if (typeof value === "boolean" || typeof value === "number") return String(value);
    if (typeof value === "object") return literal(JSON.stringify(value));
    return "'" + value.replace(/'/g, "''") + "'";
  };
  const upsert = (name, row, keyFields) => {
    const columns = Object.keys(row);
    const changes = columns.filter((column) => !keyFields.includes(column)).map((column) => `${column}=excluded.${column}`);
    statements.push(`insert into curriculum.${name} (${columns.join(",")}) values (${Object.values(row).map(literal).join(",")}) on conflict (${keyFields.join(",")}) do ${changes.length ? "update set " + changes.join(",") : "nothing"};`);
  };
  for (const grade of grades) upsert("grades", { id: grade.id, number: grade.number, label_ar: grade.label }, ["id"]);
  for (const track of data.tracks) upsert("tracks", { id: track.id, label_ar: track.label }, ["id"]);
  for (const subject of data.subjects) upsert("subjects", { id: subject.id, label_ar: subject.label, official_label_ar: subject.officialLabel }, ["id"]);
  for (const term of terms) upsert("semesters", { id: term.id, number: term.number, label_ar: term.label }, ["id"]);
  for (const entry of data.gradeTracks) upsert("grade_track_sources", {
    grade_id: gradeId(entry.grade), track_id: entry.track, source_url: entry.source,
    source_label_ar: entry.label, textbook_listing: entry.textbookListing,
  }, ["grade_id", "track_id", "source_url"]);
  for (const entry of scopePolicy) upsert("scope_applicability", {
    grade_id:gradeId(entry.grade), branch_key:entry.branch ?? "", classification:entry.classification,
    is_current:entry.isCurrent, official_evidence:entry.source,
  }, ["grade_id", "branch_key"]);
  for (const run of runs) upsert("crawl_runs", {
    id: run.id, source: run.source, started_at: run.startedAt, finished_at: run.finishedAt,
    status: run.status, pages_visited: run.pagesVisited, books_discovered: run.booksDiscovered,
    books_downloaded: run.booksDownloaded, errors: run.errors,
  }, ["id"]);
  for (const page of pages) {
    const event = id("discovery", page.job.url, page.seenAt);
    upsert("ingestion_events", { id: event, stage: "discover", status: page.error ? "failed" : "visited",
      recorded_at: page.seenAt, details: { source: page.job.source, url: page.job.url, final: page.finalUrl, status: page.status, error: page.error } }, ["id"]);
  }
  for (const file of Object.values(files)) {
    if (!file.checksum) continue;
    upsert("book_files", { checksum_sha256: file.checksum, storage_path: file.path,
      size_bytes: file.bytes, page_count: file.pageCount, original_filename: file.originalFilename, content_type: file.contentType,
      pages_storage_path: file.pagePath, text_status: file.textStatus, needs_ocr: file.needsOcr ?? false }, ["checksum_sha256"]);
  }
  for (const book of data.books) {
    upsert("book_editions", {
      id: book.id, grade_id: gradeId(book.grade), track_id: book.trackIds.length === 1 ? book.trackIds[0] : null,
      subject_id: book.subjectId, title_ar: book.title, title_en: book.titleEn, edition_label: book.editionLabel,
      academic_year_id: book.academicYearId, publisher: book.publisher, source_organization: book.organization,
      canonical_source_url: book.canonicalUrl, rights_status: book.rights, status: book.status, semester_scope: book.semesterScope,
      resource_type: book.resourceType ?? "student_textbook", metadata_source: book.metadataSource ?? "third_party_index",
      is_current: current.has(book.id),
    }, ["id"]);
    if (book.file) upsert("book_edition_files", { book_edition_id: book.id, checksum_sha256: book.file.checksum }, ["book_edition_id", "checksum_sha256"]);
    for (const track of book.trackIds) upsert("book_tracks", { book_edition_id: book.id, track_id: track }, ["book_edition_id", "track_id"]);
    for (const scope of book.scopeAssignments ?? []) upsert("book_scope_assignments", {
      requirement_id:scope.id, book_edition_id:book.id, grade_id:gradeId(scope.grade), track_id:scope.branch,
      specialization_ar:scope.specialization, semester_scope:scope.semester, subject_label_ar:scope.subject,
      resource_type:scope.resourceType, official_page:scope.sourcePage, canonical_url:scope.canonicalUrl,
      production_status:scope.productionStatus, is_current:scope.isCurrent,
    }, ["requirement_id", "book_edition_id"]);
    for (const term of semesters(book.semesterScope)) upsert("book_semesters", { book_edition_id: book.id, semester_id: semesterId(term) }, ["book_edition_id", "semester_id"]);
    for (const source of book.sources) {
      upsert("source_urls", { id: source.id, book_edition_id: book.id, source_type: source.type, source_url: source.url,
        discovered_from: source.from, final_url: source.finalUrl, is_official: source.official, is_canonical: source.canonical, http_status: source.status,
        content_type: source.contentType, first_seen_at: source.seenAt, last_verified_at: source.verifiedAt }, ["id"]);
      if (source.verifiedAt) upsert("ingestion_events", {
        id: id("transfer", book.id, source.id, source.verifiedAt), book_edition_id: book.id, stage: "download",
        status: book.status, recorded_at: source.verifiedAt, details: { url: source.url, httpStatus: source.status, error: files[source.url]?.error, checksum: book.file?.checksum },
      }, ["id"]);
    }
    for (const entry of book.unassignedLessons) upsert("unassigned_outline_entries", {
      id: id("outline-entry", book.id, entry.order), book_edition_id: book.id, title_ar: entry.title,
      order_index: entry.order, source_url: entry.url, printed_page_start: entry.printedPageStart, printed_page_end: entry.printedPageEnd,
    }, ["id"]);
    for (const unit of book.units) {
      const unitId = id("unit", book.id, unit.order);
      upsert("units", { id: unitId, book_edition_id: book.id, title_ar: unit.title, order_index: unit.order,
        page_start: unit.pageStart, page_end: unit.pageEnd, source_url: unit.url,
        printed_page_start: unit.printedPageStart, printed_page_end: unit.printedPageEnd, extraction_status: unit.extraction, review_status: unit.review }, ["id"]);
      for (const lesson of unit.lessons ?? []) {
        const lessonId = id("lesson", unitId, lesson.order);
        upsert("lessons", { id: lessonId, unit_id: unitId, book_edition_id: book.id, title_ar: lesson.title, order_index: lesson.order,
          page_start: lesson.pageStart, page_end: lesson.pageEnd, source_url: lesson.url,
          printed_page_start: lesson.printedPageStart, printed_page_end: lesson.printedPageEnd, extraction_status: lesson.extraction, review_status: lesson.review }, ["id"]);
        if (lesson.source) upsert("lesson_sources", {
          id: id("span", lessonId, lesson.source.checksum), lesson_id: lessonId, book_edition_id: book.id,
          page_start: lesson.pageStart, page_end: lesson.pageEnd, text_storage_path: lesson.source.path,
          source_type: "textbook", checksum_sha256: lesson.source.checksum, review_status: lesson.review,
        }, ["id"]);
      }
    }
  }
  const knownEditions = new Set(data.books.map((book) => book.id));
  const officialMap = load("curriculum-map/DATABASE-RELATIONS.json", {});
  for (const { grade, branch_key, ...row } of officialMap.branches ?? [])
    upsert("map_branches", { ...row, grade_id:gradeId(grade), branch_key:branch_key ?? "" }, ["id"]);
  for (const { grade: _grade, ...row } of officialMap.specializations ?? [])
    upsert("map_specializations", row, ["id"]);
  for (const row of officialMap.courses ?? []) upsert("map_courses", row, ["id"]);
  for (const { book_id, ...row } of officialMap.resource_assignments ?? [])
    upsert("map_resource_assignments", { ...row, book_edition_id:knownEditions.has(book_id) ? book_id : null }, ["id"]);
  if (includeFinalCurriculum) seedFinalCurriculum(upsert, knownEditions);
  const applicability = load(auditPath, {});
  for (const row of applicability.assignments ?? []) {
    if (row.book_id && !knownEditions.has(row.book_id)) continue;
    upsert("book_assignment_applicability", {
      academic_year: applicability.academicYear, assignment_id: row.assignment_id,
      book_edition_id: row.book_id, grade_id: gradeId(row.grade), branch_key: row.branch ?? "",
      specialization_ar: row.specialization, semester_scope: row.semester, subject_label_ar: row.subject,
      file_verified: row.file_verified, current_applicability_verified: row.current_applicability_verified,
      current_status: row.current_status, evidence: {
        scopeOrigin: row.scope_origin, officialPage: row.official_page, officialPdfUrl: row.official_pdf_url,
        sourceListingYear: row.source_listing_year, recentEvidenceUrl: row.recent_evidence_url,
        recentEvidenceDate: row.recent_evidence_date, recentEvidenceScope: row.recent_evidence_scope,
        specializationCurrent: row.specialization_current, confidence: row.confidence, reason: row.reason,
      },
    }, ["academic_year", "assignment_id"]);
  }
  for (const row of data.rows) upsert("book_observations", {
    id: id("observation", row.source, row.grade, row.track_id, row.subject_id, row.semester, row.book_title, row.source_url, row.discovered_from),
    book_edition_id: row.book_id, grade_id: gradeId(row.grade), track_id: row.track_id, subject_id: row.subject_id,
    source_type: row.source, observed_title: row.book_title, observed_subject: row.subject_label_ar,
    observed_track: row.track_label_ar, observed_semester: row.semester, source_url: row.source_url, discovered_from: row.discovered_from,
    resource_type: row.resource_type ?? "student_textbook", metadata_source: row.metadata_source ?? "third_party_index",
  }, ["id"]);
  for (const row of data.matrix) {
    if (row.semester === "unknown") continue;
    upsert("offerings", { id: row.id, grade_id: gradeId(row.grade), track_id: row.track,
      subject_id: row.subject, semester_id: semesterId(row.semester),
      status: row.status, source_confidence: row.official_found ? "official" : row.book_count ? "index" : "unresolved",
      recovery_status: row.recovery_status, recovery_confidence: row.recovery_confidence, preferred_canonical_url: row.preferred_canonical_url,
    }, ["id"]);
    for (const book of row.books) upsert("offering_books", { offering_id: row.id, book_edition_id: book }, ["offering_id", "book_edition_id"]);
  }
  return statements.join("\n") + "\ncommit;\n";
}
