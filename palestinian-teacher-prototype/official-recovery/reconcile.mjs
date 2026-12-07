import { readFileSync } from "node:fs";
import { csv, id, json, key, load, normalize, resourceType, semesters, write } from "../curriculum-ingestion/catalog.mjs";

export const location = "official-recovery";
export const groups = [[1, 3], [4, 6], [7, 9], [10, 10], [11, 11], [12, 12]];
const labels = {
  official_verified: "Official verified", official_metadata_only: "Official metadata only",
  official_unavailable: "Official unavailable", third_party_index_only: "Third-party index only",
  probable_duplicate: "Probable duplicate", manual_review: "Manual review", unresolved: "Unresolved",
};
const officialSource = (source) => source === "official_moe" || source === "official_eschool";
const textbook = (kind) => !["teacher_guide", "supplement"].includes(kind);
const matchKey = (row) => key(row.grade, row.track_id ?? row.track ?? null, row.subject_id ?? row.subject);
const includesSemester = (scope, term) => term === "unknown" ? scope === "unknown" : semesters(scope).includes(Number(term));
const unique = (values) => [...new Set(values.filter(Boolean))];
const compareTitle = (title) => normalize(title).replace(/ (?:الجزء|الفصل)(?: الدراسي)? (?:الاول|الثاني)(?: والثاني)?$| الفصلان الاول والثاني$/u, "");
const preferredTypes = ["student_textbook", "pupil_book", "reading_book", "activity_book", "workbook"];
const sourcePriority = (url = "") => /(?:\/\/|\.)moe\.edu\.ps\//.test(url) ? 0 : 1;

// These aliases resolve offerings, while the original subject IDs and resource titles remain traceable.
function subjectFamily(grade, slug, label) {
  const title = normalize(label ?? "");
  if (grade <= 2 && /^(?:التربي[ةه]|التنشئ[ةه]) الوطني[ةه] والحياتي[ةه]$/.test(title)) return "national-and-life";
  if (grade >= 3 && grade <= 9 && ["science", "general_science"].includes(slug)) return "basic-science";
  if (grade >= 11) {
    if (slug === "geography" || title === "الدراسات الجغرافيه" || title === "الدراسات الجغرافية") return "geography";
    if (slug === "history" || title === "الدراسات التاريخيه" || title === "الدراسات التاريخية") return "history";
    if (slug === "arabic" || /^(?:اللغ[ةه] العربي[ةه] المطالع[ةه]|المطالع[ةه] و ?القواعد(?: والعروض والتعبير)?)$/.test(title)) return "core-arabic";
    if (/^(?:ادار[ةه] واقتصاد|الادار[ةه] والاقتصاد)$/.test(title)) return "administration-economics";
  }
  return slug;
}

function prioritize(rows, books) {
  return [...rows].sort((a, b) => {
    const rank = (row) => Number(!books.get(row.book_id)?.file) * 20 +
      Math.max(0, preferredTypes.indexOf(row.resource_type)) * 2 + sourcePriority(row.official_url);
    return rank(a) - rank(b) || a.source_url.localeCompare(b.source_url);
  });
}

export function reconcile(data, portal = []) {
  const books = new Map(data.books.map((book) => [book.id, book]));
  const subjectLabels = new Map((data.subjects ?? []).map((item) => [item.id, item.label]));
  const matchedKey = (row) => {
    const slug = row.subject_id ?? row.subject;
    return key(row.grade, row.track_id ?? row.track ?? null, subjectFamily(row.grade, slug, row.subject_label_ar ?? subjectLabels.get(slug)));
  };
  const observations = new Map();
  for (const row of data.rows) {
    const token = matchedKey(row);
    const records = observations.get(token) ?? [];
    records.push(row);
    observations.set(token, records);
  }
  const officialTitleScopes = new Map();
  for (const item of data.rows) {
    if (!officialSource(item.source) || !textbook(item.resource_type)) continue;
    const title = compareTitle(item.book_title);
    if (title.length < 7) continue;
    const term = key(item.grade, item.track_id ?? null, title);
    const candidates = officialTitleScopes.get(term) ?? [];
    candidates.push(item);
    officialTitleScopes.set(term, candidates);
  }
  const programEvidence = new Map();
  for (const page of portal) {
    for (const item of page.programs ?? []) {
      const k = key(item.grade, item.track ?? null, item.subject);
      const list = programEvidence.get(k) ?? [];
      list.push(item);
      programEvidence.set(k, list);
    }
  }
  const allowed = new Set();
  const coverage = data.matrix.map((row) => {
    const evidence = observations.get(matchedKey(row)) ?? [];
    const localIndexes = evidence.filter((item) => item.subject_id === row.subject && !officialSource(item.source) &&
      includesSemester(item.semester, row.semester));
    const exactTitleAliases = row.expected && row.semester !== "unknown" ? localIndexes.flatMap((item) =>
      officialTitleScopes.get(key(row.grade, row.track ?? null, compareTitle(item.book_title))) ?? []) : [];
    const official = [...new Set([...evidence, ...exactTitleAliases])].filter((item) => officialSource(item.source) &&
      textbook(item.resource_type) && (item.subject_id === row.subject || row.expected));
    const officialSame = prioritize(official.filter((item) =>
      includesSemester(item.semester, row.semester) && books.get(item.book_id)?.grade === row.grade), books);
    const downloaded = officialSame.filter((item) => books.get(item.book_id)?.file?.checksum);
    const validatedForTerm = row.semester !== "unknown" ? downloaded : [];
    const index = localIndexes;
    const program = (programEvidence.get(matchKey(row)) ?? []).filter((item) => includesSemester(item.semester, row.semester));
    const programOnly = row.semester !== "unknown" && program.length > 0 && !officialSame.length;
    const hasIdentityConflict = official.some((item) => includesSemester(item.semester, row.semester) && books.get(item.book_id)?.grade !== row.grade);
    const unavailable = officialSame.some((item) => books.get(item.book_id)?.status === "broken");
    let status;
    if (validatedForTerm.length) status = "official_verified";
    else if (hasIdentityConflict || row.semester === "unknown" && officialSame.length) status = "manual_review";
    else if (unavailable) status = "official_unavailable";
    else if (officialSame.length || programOnly) status = "official_metadata_only";
    else if (index.length && index.every((item) => !textbook(item.resource_type))) status = "manual_review";
    else if (index.length) status = "third_party_index_only";
    else status = "unresolved";
    const confidence = status === "official_verified" ? "HIGH" :
      status === "official_metadata_only" || status === "official_unavailable" ||
      status === "manual_review" && officialSame.length ? "MEDIUM" : index.length ? "LOW" : "NONE";
    const best = validatedForTerm[0] ?? officialSame[0];
    const bestBook = best && books.get(best.book_id);
    const notes = [];
    if (status === "official_verified") notes.push("Official listing and validated PDF for this exact grade, branch, subject and semester.");
    if (validatedForTerm.length && validatedForTerm[0].subject_id !== row.subject)
      notes.push("Matched an equivalent subject label in the official listing. Original labels remain in the source observations.");
    if (status === "official_metadata_only" && officialSame.length) notes.push("Official source lists this exact scope. A validated PDF is pending.");
    if (programOnly) notes.push("Official subject tab confirms this offering. It exposes no matching textbook PDF.");
    if (status === "manual_review" && row.semester === "unknown") notes.push("Government listing exists. Semester remains unspecified for the edition in this row.");
    if (!officialSame.length && index.length && index.every((item) => !textbook(item.resource_type)))
      notes.push("The index item is explicitly a supporting resource. Standard textbook coverage needs separate evidence.");
    if (hasIdentityConflict) notes.push("The same document was linked from conflicting grades. Isolate this offering until reviewed.");
    if (unavailable) notes.push("At least one exact-scope government PDF link failed verification.");
    if (!officialSame.length && official.length) notes.push("Official evidence exists for another semester or for unspecified semester only.");
    if (!officialSame.length && !programOnly && index.length) notes.push("Index listing gives this scope. Official edition equivalence is unconfirmed.");
    if (!notes.length) notes.push("No exact-scope source was found in the pages checked.");
    if (validatedForTerm.length) {
      // Dedupe presentation by PDF bytes within a scope. Other editions stay separate.
      const used = new Set();
      const native = validatedForTerm.filter((item) => item.subject_id === row.subject);
      const core = native.filter((item) => ["student_textbook", "pupil_book"].includes(item.resource_type));
      for (const item of core.length ? core : native) {
        const file = books.get(item.book_id).file;
        if (!used.has(file.checksum)) {
          allowed.add(key(row.id, item.book_id));
          used.add(file.checksum);
        }
      }
    }
    return {
      id: row.id, grade: row.grade, track: row.track, semester: row.semester, subject: row.subject,
      expected: row.expected || Boolean(program.length), expected_title: unique([...(index.length ? index : officialSame).map((item) => item.book_title), ...program.map((item) => item.label)]),
      index_sources: unique(index.map((item) => item.discovered_from)),
      ministry_found: officialSame.some((item) => item.source === "official_moe") || Boolean(programOnly),
      eschool_found: officialSame.some((item) => item.source === "official_eschool"),
      official_pdf_found: officialSame.some((item) => item.official_source_found),
      official_pdf_validated: downloaded.length > 0,
      canonical_url: bestBook?.canonicalUrl ?? "",
      status, confidence, notes: notes.join(" "),
      source_pages: unique([...officialSame.map((item) => item.discovered_from), ...program.map((item) => item.sourceUrl)]),
      scope_pdf_ids: unique(validatedForTerm.map((item) => item.book_id)),
    };
  });
  return { coverage, allowed };
}

function readBaselineRows() {
  const raw = readFileSync(location + "/baseline-completeness-matrix.csv", "utf8");
  return raw.trim().split(/\r?\n/).slice(1).map((line) => {
    const cells = [...line.matchAll(/"((?:[^"]|"")*)"/g)].map((match) => match[1].replace(/""/g, '"'));
    return { id: cells[0], grade: Number(cells[1]), expected: cells[5] === "true" };
  }).filter((row) => row.expected);
}

export function duplicateDecision(items) {
  if (items.length < 2) return { status: "unresolved", reason: "One or more candidate records could not be located." };
  const knownKinds = unique(items.map((book) => book.resourceType ?? resourceType(book.title)));
  if (knownKinds.includes("teacher_guide") && knownKinds.some((kind) => preferredTypes.includes(kind)))
    return { status: "student_vs_teacher_resource", reason: "Explicit title labels distinguish a teacher guide from a student resource." };
  if (knownKinds.some((kind) => ["workbook", "activity_book", "reading_book"].includes(kind)) && knownKinds.length > 1)
    return { status: "distinct_books", reason: "Explicit title labels distinguish complementary resource types." };
  if (new Set(items.map((book) => book.grade)).size > 1 || new Set(items.map((book) => book.subjectId)).size > 1)
    return { status: "distinct_books", reason: "Grade or subject differs." };
  const tracks = new Set(items.map((book) => key(...(book.trackIds ?? []).slice().sort())));
  if (tracks.size > 1) return { status: "unresolved", reason: "Branch lists differ. Shared adoption needs an authoritative mapping." };
  const terms = new Set(items.map((book) => book.semesterScope));
  if (terms.size === 2 && terms.has("1") && terms.has("2"))
    return { status: "semester_variants", reason: "The same scoped subject has separate semester labels." };
  if (terms.size > 1) return { status: "unresolved", reason: "Full-year, single-semester and unknown scopes need edition-level verification." };
  const hashes = new Set(items.map((book) => book.file?.checksum).filter(Boolean));
  if (hashes.size === 1 && items.every((book) => book.file?.checksum))
    return { status: "same_book_same_edition", reason: "All PDFs have identical SHA-256." };
  if (hashes.size > 1 && items.every((book) => book.file?.checksum && book.editionLabel) &&
      new Set(items.map((book) => normalize(book.editionLabel))).size > 1 &&
      new Set(items.map((book) => compareTitle(book.title))).size === 1)
    return { status: "same_book_different_edition", reason: "Title and scope match. Verified PDFs and printed editions differ." };
  const direct = items.map((book) => new Set((book.sources ?? []).filter((s) => /\.pdf(?:[?#]|$)/i.test(s.url)).map((s) => s.url)));
  if ([...direct[0]].some((url) => direct.slice(1).every((links) => links.has(url))))
    return { status: "same_book_different_source", reason: "The source records expose the same explicit document URL." };
  return { status: "unresolved", reason: "Visible titles and scope agree. Edition, page count or checksum cannot be tied across the index records." };
}

const reportTable = (headers, rows) => [
  "| " + headers.join(" | ") + " |", "| " + headers.map(() => "---").join(" | ") + " |",
  ...rows.map((line) => "| " + line.map((value) => String(value ?? "—").replace(/\|/g, "\\|")).join(" | ") + " |"),
].join("\n");

const totals = (rows) => Object.fromEntries(Object.keys(labels).map((status) => [status, rows.filter((row) => row.status === status).length]));
const reportHeaders = ["Scope", "Expected", "Verified", "Official metadata", "Unavailable", "Index only", "Manual review", "Other"];
function reportLine(name, rows) {
  const t = totals(rows);
  return [name, rows.length, t.official_verified, t.official_metadata_only, t.official_unavailable, t.third_party_index_only,
    t.manual_review, t.probable_duplicate + t.unresolved];
}

function branchReport(rows, data) {
  const byId = new Map(data.books.map((book) => [book.id, book]));
  return reportTable(["Grade", "Branch", "Subjects", "Semester 1 verified books", "Semester 2 verified books", "Shared verified books", "Exclusive verified books", "Missing or pending rows"],
    [...new Set(rows.filter((r) => r.grade >= 10).map((r) => key(r.grade, r.track)))].map((entry) => {
      const [grade, track] = JSON.parse(entry);
      const cohort = rows.filter((r) => r.grade === grade && r.track === track);
      const all = unique(cohort.flatMap((r) => r.scope_pdf_ids));
      const shared = all.filter((bookId) => {
        const book = byId.get(bookId);
        return rows.some((r) => r.grade === grade && r.track !== track && r.scope_pdf_ids.some((other) =>
          byId.get(other)?.file?.checksum === book?.file?.checksum));
      });
      return [grade, data.tracks.find((t) => t.id === track)?.label ?? track ?? "No branch assigned",
        unique(cohort.map((r) => r.subject)).length, unique(cohort.filter((r) => r.semester === 1).flatMap((r) => r.scope_pdf_ids)).length,
        unique(cohort.filter((r) => r.semester === 2).flatMap((r) => r.scope_pdf_ids)).length,
        shared.length, all.length - shared.length, cohort.filter((r) => r.status !== "official_verified").length];
    }));
}

export function reports(data, coverage, files, portal, batchRange) {
  const expected = coverage.filter((row) => row.expected);
  const baseline = readBaselineRows();
  const byOffering = new Map(expected.map((row) => [row.id, row]));
  const benchmark = baseline.filter((row) => byOffering.get(row.id)?.status !== "official_verified").length;
  const unresolved = expected.filter((row) => row.status !== "official_verified");
  const tags = Object.keys(labels);
  const baselineBooks = load(location + "/baseline-book-evidence.json", {});
  const duplicateGroups = readFileSync(location + "/baseline-duplicate-groups.csv", "utf8").trim().split(/\r?\n/).slice(1)
    .filter((line) => /"probable_duplicate"/.test(line)).map((line) => line.match(/ps-(?:book|edition)-[a-f0-9]{20}/g) ?? []);
  const currentBooks = new Map(data.books.map((book) => [book.id, book]));
  const duplicateRows = duplicateGroups.map((members) => {
    const items = members.map((id) => currentBooks.get(id) ?? baselineBooks[id]).filter(Boolean);
    const decision = duplicateDecision(items);
    const possible = unique(items.flatMap((book) => expected.filter((row) =>
      row.grade === book.grade && row.subject === book.subjectId &&
      ((book.trackIds?.length ?? 0) ? book.trackIds.includes(row.track) : row.track === null) &&
      includesSemester(book.semesterScope, row.semester)).flatMap((row) => row.scope_pdf_ids)))
      .map((bookId) => currentBooks.get(bookId)).filter(Boolean);
    return { group: id("duplicate", ...members), status: decision.status, reason: decision.reason, books: members,
      grades: unique(items.map((b) => b.grade)), tracks: unique(items.flatMap((b) => b.trackIds)), subjects: unique(items.map((b) => b.subjectId)),
      semesters: unique(items.map((b) => b.semesterScope)), titles: items.map((b) => b.title),
      academic_years: items.map((b) => b.academicYearId ?? "unknown"), editions: items.map((b) => b.editionLabel ?? "unknown"),
      checksums: items.map((b) => b.file?.checksum ?? "unknown"), page_counts: items.map((b) => b.file?.pageCount ?? "unknown"),
      resource_types: items.map((b) => b.resourceType ?? resourceType(b.title)), source_urls: unique(items.flatMap((b) => b.sources.map((s) => s.url))),
      possible_official_titles: unique(possible.map((b) => b.title)),
      possible_official_urls: unique(possible.map((b) => b.canonicalUrl)),
      possible_official_checksums: unique(possible.map((b) => b.file?.checksum)),
      possible_official_page_counts: unique(possible.map((b) => b.file?.pageCount)),
      possible_official_editions: unique(possible.map((b) => b.editionLabel)) };

  });
  const readerRows = data.rows.filter((row) => row.source === "ibnsina_index").flatMap((row) => {
    const book = currentBooks.get(row.book_id);
    if (!book?.bookId) return [];
    const applicable = expected.filter((r) => matchKey(r) === matchKey(row) &&
      includesSemester(row.semester, r.semester));
    const official = applicable.filter((r) => r.status === "official_verified");
    const covered = applicable.length > 0 && official.length === applicable.length;
    const matchedBooks = official.flatMap((result) => result.scope_pdf_ids.map((value) => currentBooks.get(value))).filter(Boolean);
    const matchingKind = matchedBooks.some((candidate) => candidate.resourceType === row.resource_type ||
      ["student_textbook", "pupil_book"].includes(candidate.resourceType) && ["student_textbook", "pupil_book"].includes(row.resource_type));
    return [{ reader_id: book.bookId, grade: row.grade, track: row.track_id, semester: row.semester, subject: row.subject_id,
      book_title: row.book_title, units_present: Boolean(book.units.length),
      lessons_present: Boolean(book.unassignedLessons.length || book.units.some((unit) => unit.lessons.length)), source_page: row.discovered_from,
      official_match_status: covered && matchingKind ? "official_scope_supported_edition_unconfirmed" :
        official.length ? "possible_match" : applicable[0]?.status ?? "unresolved",
      official_match_url: unique(official.map((r) => r.canonical_url)), confidence: covered && matchingKind ? "MEDIUM" : official.length ? "LOW" : "NONE" }];
  });
  const uniqueReaderRows = [...new Map(readerRows.map((r) => [key(r.reader_id, r.grade, r.track, r.semester, r.subject), r])).values()];
  const recoveryFields = ["grade","track","semester","subject","expected_title","index_sources","ministry_found","eschool_found","official_pdf_found","official_pdf_validated","canonical_url","status","confidence","notes","source_pages"];
  csv(location + "/recovery-matrix.csv", expected, recoveryFields);
  csv(location + "/remaining-missing-books.csv", unresolved, recoveryFields);
  csv(location + "/ibnsina-reader-inventory.csv", uniqueReaderRows, Object.keys(uniqueReaderRows[0] ?? { reader_id: "" }));
  csv(location + "/duplicate-reconciliation.csv", duplicateRows, Object.keys(duplicateRows[0] ?? { group: "" }));
  const branchKeys = unique(expected.filter((row) => row.grade >= 10).map((row) => key(row.grade, row.track)));
  const branchRows = branchKeys.map((branchKey) => {
    const [grade, track] = JSON.parse(branchKey);
    const scoped = expected.filter((row) => row.grade === grade && row.track === track);
    const verified = (term) => unique(scoped.filter((row) => row.semester === term).flatMap((row) => row.scope_pdf_ids));
    const hashes = (ids) => unique(ids.map((bookId) => currentBooks.get(bookId)?.file?.checksum));
    const semester1 = verified(1);
    const semester2 = verified(2);
    const otherHashes = new Set(hashes(expected.filter((row) => row.grade === grade && row.track !== track)
      .flatMap((row) => row.scope_pdf_ids)));
    const ownHashes = hashes([...semester1, ...semester2]);
    return { grade, track, subjects: unique(scoped.map((row) => data.subjects.find((s) => s.id === row.subject)?.label ?? row.subject)),
      semester_1_books: unique(semester1.map((id) => currentBooks.get(id)?.title)),
      semester_2_books: unique(semester2.map((id) => currentBooks.get(id)?.title)),
      shared_validated_files: ownHashes.filter((checksum) => otherHashes.has(checksum)).length,
      exclusive_validated_files: ownHashes.filter((checksum) => !otherHashes.has(checksum)).length,
      unresolved_rows: scoped.filter((row) => row.status !== "official_verified").length };
  });
  if (branchRows.length) csv(location + "/branch-coverage.csv", branchRows, Object.keys(branchRows[0]));
  const batch = groups.filter(([lo, hi]) => !batchRange || batchRange[0] === lo && batchRange[1] === hi);
  for (const [lo, hi] of batch) {
    const scope = expected.filter((r) => r.grade >= lo && r.grade <= hi);
    const observed = data.books.filter((book) => book.grade >= lo && book.grade <= hi && book.official);
    const pages = portal.filter((page) => page.job.grade >= lo && page.job.grade <= hi);
    const filename = "grade-" + String(lo).padStart(2, "0") + (hi > lo ? "-" + String(hi).padStart(2, "0") : "");
    const direct = observed.filter((book) => book.downloadable);
    const verified = [...new Set(direct.flatMap((book) => book.file ? [book.file.checksum] : []))].length;
    write(location + "/" + filename + ".md", `# Official source recovery for grades ${lo === hi ? lo : `${lo}–${hi}`}

${reportTable(reportHeaders, [reportLine("Batch", scope), ...Array.from({ length: hi - lo + 1 }, (_, i) => reportLine(lo + i, scope.filter((r) => r.grade === lo + i)))])}

${direct.length} official direct-PDF edition candidates were found, with ${verified} distinct validated PDFs. ${scope.filter((row) => row.status !== "official_verified").length} expected rows still lack verified exact-scope coverage.

${reportTable(["Portal grade", "Branch", "HTTP", "Textbook observations", "Public page"], pages.map((p) =>
  [p.job.grade, p.trackLabel, p.status ?? p.error, p.books?.length ?? 0, p.finalUrl ?? p.job.url]))}

[Coverage matrix](recovery-matrix.csv) · [Remaining exact scopes](remaining-missing-books.csv)
`);
  }
  const downloaded = Object.values(files).filter((file) => file.checksum);
  const byHash = [...new Map(downloaded.map((file) => [file.checksum, file])).values()];
  const resolved = duplicateRows.filter((entry) => entry.status !== "unresolved").length;
  const stats = {
    expected: expected.length, counts: totals(expected), unresolved: unresolved.length,
    baseline_expected: baseline.length, baseline_unresolved: 400, baseline_remaining: benchmark,
    validated_pdfs: byHash.length, downloaded_urls: downloaded.length,
    text_extracted: byHash.filter((f) => f.textStatus === "parsed" || f.textStatus === "needs_ocr").length,
    needs_ocr: byHash.filter((f) => f.needsOcr).length, duplicate_groups: duplicateRows.length,
    duplicates_resolved: resolved, duplicates_remaining: duplicateRows.length - resolved,
    reader_ids: new Set(uniqueReaderRows.map((row) => row.reader_id)).size,
    exact_official_alias_groups: data.duplicates.filter((entry) => entry.kind === "exact_duplicate").length,
  };
  json(location + "/statistics.json", stats);
  const byGrade = Array.from({ length: 12 }, (_, i) => reportLine(i + 1, expected.filter((row) => row.grade === i + 1)));
  write(location + "/FINAL-OFFICIAL-COVERAGE.md", `# Official curriculum coverage

## Overall

${reportTable(["Measure", "Count"], [
  ["Expected coverage rows", stats.expected],
  ...tags.map((status) => [labels[status], stats.counts[status]]),
  ["All rows without verified exact-scope coverage", stats.unresolved],
  ["Previous reported unresolved rows", stats.baseline_unresolved],
  ["Previous 427 rows still unverified using the exact-semester rule", stats.baseline_remaining],
])}

The new inventory includes additional offerings from the Ministry-linked Education Portal. The fixed-cohort count follows the same 427 prior rows. The previous metric counted government URLs with unspecified semester as found. This review requires semester evidence for verified status. Rows with an unknown semester remain pending even if a government PDF is valid.

## By grade

${reportTable(reportHeaders, byGrade)}

## By semester

${reportTable(reportHeaders, [1, 2, "unknown"].map((term) => reportLine(term, expected.filter((row) => row.semester === term))))}

## By branch

${branchReport(expected, data)}

[Named branch subject and book lists](branch-coverage.csv). The Gaza program notices also list branches or specialization labels with no expected textbook rows in the inventory. These remain program evidence only.

${reportTable(["Grade", "Program or branch", "Source"], [...new Map(data.gradeTracks.filter((entry) =>
  !expected.some((row) => row.grade === entry.grade && row.track === entry.track)).map((entry) => [key(entry.grade, entry.track), entry])).values()]
  .map((entry) => [entry.grade, entry.label, entry.source]))}

Shared books require identical validated PDF bytes listed for both branches. One explicitly annual PDF can serve both terms with one edition identity.

## Official PDFs

${reportTable(["Measure", "Count"], [["Downloaded URL records", stats.downloaded_urls], ["Validated distinct PDFs", stats.validated_pdfs],
  ["Text-extracted or density-tested PDFs", stats.text_extracted], ["Needs OCR", stats.needs_ocr]])}

Public availability is recorded separately from permission. Downloaded files carry \`unverified_for_commercial_ai_use\` and stay in private storage.

## Duplicate reconciliation

${stats.duplicate_groups} previous groups were reviewed, ${stats.duplicates_resolved} resolved and ${stats.duplicates_remaining} remain open. The export also lists any official editions recovered for the candidate scope. Similar titles and aggregator landing pages remain separate where edition identity could not be verified. The new official downloads yielded ${stats.exact_official_alias_groups} exact checksum alias groups. Identical bytes share one private file. [Group decisions](duplicate-reconciliation.csv)

## Source health

- The Education Portal's grade and branch pages supplied public links on its own Azure textbook namespace. [Education Portal](https://elearn.edu.ps/)
- The Ministry-wide catalog returned HTTP 500. The Ministry Grade 12 branch list and Gaza program pages were available. Gaza packages establish supplemental or subject evidence and were kept outside standard textbook verification. [Ministry general catalog](https://moe.edu.ps/pal-books) · [Grade 12](https://www.moe.edu.ps/class12/books) · [Gaza packages](https://www.moe.edu.ps/gaza/subjects)
- E-School public browser requests returned HTTP 403. Its source status is \`official_site_access_restricted\`. [E-School](https://www.eschool.edu.ps/)
- IbnSina and Nerd remain reconciliation sources. [IbnSina inventory](ibnsina-reader-inventory.csv) · [217-title reconciliation](ibnsina-217-reconciliation.md) · [Nerd](https://nerd.ps/)
- Playwright independently checked representative PDF headers for all 23 recovered grade and branch pages. [Browser verification](playwright-pdf-checks.json) · [Source health records](source-health.json)

## Most important remaining gaps

${reportTable(["Grade", "Branch", "Semester", "Subject", "Status"], unresolved
  .filter((r) => r.semester !== "unknown")
  .sort((a, b) => (Number(b.grade >= 10 && Boolean(b.track)) - Number(a.grade >= 10 && Boolean(a.track))) || a.grade - b.grade)
  .slice(0, 25).map((r) => [r.grade, r.track ?? "—", r.semester, data.subjects.find((s) => s.id === r.subject)?.label ?? r.subject,r.status]))}

Every expected row is assigned a state. The complete list includes all grades, tracks, semesters and expected titles. [Recovery matrix](recovery-matrix.csv) · [All remaining gaps](remaining-missing-books.csv)
`);
  console.log(JSON.stringify(stats, null, 2));
  return stats;
}
