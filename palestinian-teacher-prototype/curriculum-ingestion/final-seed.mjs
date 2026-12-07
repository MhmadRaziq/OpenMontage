import { gradeId, id, load, rights } from "./catalog.mjs";

export function seedFinalCurriculum(upsert, knownEditions) {
  const data = load("curriculum-final/DATABASE-SEED.json", null);
  if (!data) throw new Error("Generate curriculum-final/DATABASE-SEED.json first");
  const comparisons = load("curriculum-ingestion/.state/gap-comparison-files.json", {});

  for (const book of data.officialFileEvidence) {
    const file = comparisons[book.canonicalUrl];
    if (!file?.path || file.checksum !== book.checksum || file.pageCount !== book.pageCount) {
      throw new Error("Missing locally validated evidence for " + book.id);
    }
    const subject = "subject-specialization-graphic-design";
    upsert("subjects", { id: subject, label_ar: book.title, official_label_ar: "التصميم الچرافيكي" }, ["id"]);
    upsert("book_files", { checksum_sha256: file.checksum, storage_path: file.path, size_bytes: file.bytes,
      page_count: file.pageCount, original_filename: file.originalFilename, content_type: file.contentType,
      pages_storage_path: file.pagePath, text_status: file.textStatus, needs_ocr: file.needsOcr ?? false }, ["checksum_sha256"]);
    upsert("book_editions", { id: book.id, grade_id: gradeId(book.grade), track_id: "industrial", subject_id: subject,
      title_ar: book.title, edition_label: book.editionLabel, source_organization: "البوابة التعليمية الفلسطينية",
      canonical_source_url: book.canonicalUrl, rights_status: rights, status: file.status, semester_scope: "unknown",
      resource_type: "student_textbook", metadata_source: "official_listing", is_current: false }, ["id"]);
    upsert("book_edition_files", { book_edition_id: book.id, checksum_sha256: file.checksum }, ["book_edition_id", "checksum_sha256"]);
    upsert("book_tracks", { book_edition_id: book.id, track_id: "industrial" }, ["book_edition_id", "track_id"]);
    seedSource(upsert, book.id, file, "https://elearn.edu.ps/c12/12in/cur12in/", true);
    knownEditions.add(book.id);
  }

  for (const alternate of data.alternateOfficialFiles) {
    const file = comparisons[alternate.url];
    if (!knownEditions.has(alternate.edition) || !file || file.checksum !== alternate.checksum) {
      throw new Error("Missing validated alternate evidence for " + alternate.edition);
    }
    seedSource(upsert, alternate.edition, file, alternate.listing, false);
  }

  for (const specialty of data.specializations) upsert("specializations", {
    id: specialty.id, label_ar: specialty.label_ar, unplaced_evidence: specialty.unplaced_evidence,
  }, ["id"]);
  for (const scope of data.scopes) upsert("specialization_scopes", {
    id: scope.id, specialization_id: scope.canonical_id, branch_id: scope.branch_id,
    current_status: scope.status, confidence: scope.confidence, valid_from: scope.valid_from, valid_to: scope.valid_to,
    evidence: scope.evidence,
  }, ["id"]);
  for (const alias of data.aliases) upsert("specialization_aliases", {
    specialization_id: alias.canonical_id, alias_ar: alias.alias_ar, relation: alias.relation, source_url: alias.source_url,
  }, ["specialization_id", "alias_ar", "relation"]);
  for (const [key, label] of Object.entries(data.courses)) upsert("map_courses", { id: key, label_ar: label }, ["id"]);

  for (const assignment of data.assignments) {
    const { grade, branch: _branch, specialization: _specialization, subject, title: _title,
      is_teacher_selectable: _visible, official_pdf_url: _pdf, ...record } = assignment;
    if (record.book_edition_id && !knownEditions.has(record.book_edition_id)) {
      throw new Error("Unknown edition for " + record.id);
    }
    upsert("assignments", { ...record, academic_year: data.academicYear, grade_id: gradeId(grade),
      official_subject_ar: subject }, ["academic_year", "id"]);
  }

  for (const [edition, units] of Object.entries(data.outlines)) {
    for (const unit of units) {
      const unitId = id("unit", edition, unit.order);
      upsert("units", { id: unitId, book_edition_id: edition, title_ar: unit.title, order_index: unit.order,
        page_start: unit.pageStart, page_end: unit.pageEnd, source_url: unit.sourceUrl,
        extraction_status: "printed_toc", review_status: "auto_extracted" }, ["id"]);
      for (const lesson of unit.lessons) upsert("lessons", { id: id("lesson", unitId, lesson.order),
        unit_id: unitId, book_edition_id: edition, title_ar: lesson.title, order_index: lesson.order,
        page_start: lesson.pageStart, page_end: lesson.pageEnd, source_url: lesson.sourceUrl,
        printed_page_start: lesson.printedPageStart, extraction_status: "printed_toc", review_status: "auto_extracted" }, ["id"]);
    }
  }

  for (const record of data.gapDecisions) upsert("reconciliation_decisions", {
    id: record.decision_id, academic_year: data.academicYear, original_gap_id: record.original_gap_id,
    original_problem: record.original_problem, final_status: record.final_status, details: record,
  }, ["id"]);
}

function seedSource(upsert, edition, file, listing, canonical) {
  upsert("source_urls", { id: id("source", edition, file.url), book_edition_id: edition, source_type: "official_eschool",
    source_url: file.url, discovered_from: listing, final_url: file.finalUrl, is_official: true, is_canonical: canonical,
    http_status: file.httpStatus, content_type: file.contentType, first_seen_at: file.verifiedAt, last_verified_at: file.verifiedAt }, ["id"]);
}
