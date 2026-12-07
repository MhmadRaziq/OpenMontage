import { existsSync } from "node:fs";
import { csv, json, load } from "../../curriculum-ingestion/catalog.mjs";
import { scopePolicy } from "../../curriculum-ingestion/scope-policy.mjs";

const directory = "curriculum-certification/gap-closure/";
const baseline = load(directory + "baseline.json");
const registered = load("curriculum-ingestion/.state/files.json", {});
const comparisons = load("curriculum-ingestion/.state/gap-comparison-files.json", {});
const files = { ...comparisons, ...registered };
const baselineManual = baseline.manual;
const counterparts = [1,2,3,4,5,9,10,11,13,13,16,17,18,19,20,21,15,24,22,23,22,23,28,25,26,27,29,30,32,31,34,35,33,37];
const semester = (value) => ({ 1:"semester_1", 2:"semester_2", both:"annual", unknown:"unresolved" }[value]);
const get = (url) => {
  const file = files[url];
  return file?.checksum && file.path && existsSync(file.path) ? file : null;
};
const text = (row) => [row.grade,row.branch,row.specialization,row.semester,row.subject].filter(Boolean).join(" / ");
const confidenceFor = (kind) => kind === "same_edition_alternate_url" ? "HIGH"
  : kind === "same_book_different_edition" ? "HIGH" : "MEDIUM";

const conflicts = baseline.conflicts.map((row,i) => {
  const main = baselineManual[counterparts[i]-1];
  const primary = get(main.official_pdf_url);
  const alternate = get(row.official_pdf_url);
  const compared = primary && alternate;
  const same = compared && primary.checksum === alternate.checksum;
  const titleScopeConflict = i === 7;
  const differentlyPaginated = compared && primary.pageCount !== alternate.pageCount;
  const differentImprint = compared && primary.editionLabel && alternate.editionLabel && primary.editionLabel !== alternate.editionLabel;
  const classification = same ? "same_edition_alternate_url" :
    titleScopeConflict ? "unresolved" :
    differentlyPaginated || differentImprint ? "same_book_different_edition" : "unresolved";
  const reviewer_note = same
    ? "The two official PDFs have identical SHA-256. Keep the validated edition ID and retain both source URLs as evidence."
    : titleScopeConflict
      ? "The Ministry alternate cover says academic path, but the portal assignment is vocational Arabic. There is no official equivalence."
      : differentlyPaginated
        ? "The files have different SHA-256 and pagination. Treat them as distinct publisher releases even where imprint names agree. No current-year supersession statement was found."
        : differentImprint
          ? "The cover edition labels and SHA-256 differ. Retain both. The older vocational table does not settle current use."
          : compared
            ? "Files have different SHA-256. Matching titles, term and page count alone do not establish equivalent content or a current edition."
            : "The two files could not both be validated locally. Retain the official links and the explicit listing term, where known.";
  return {
    requirement_id:row.requirement_id, requirement:text(row), mapped_requirement_id:main.requirement_id,
    grade:row.grade, branch:row.branch, subject:row.subject, classification,
    alternate_semester:semester(row.semester), portal_semester:semester(main.semester),
    alternate_official_page:row.official_page, alternate_pdf_url:row.official_pdf_url,
    alternate_database_book_id:row.database_book_id, alternate_sha256:alternate?.checksum, alternate_pages:alternate?.pageCount,
    alternate_imprint:alternate?.editionLabel,
    portal_official_page:main.official_page, portal_pdf_url:main.official_pdf_url,
    portal_database_book_id:main.database_book_id, portal_sha256:primary?.checksum, portal_pages:primary?.pageCount,
    portal_imprint:primary?.editionLabel,
    confidence:titleScopeConflict ? "HIGH" : confidenceFor(classification), reviewer_note,
  };
});

const specialNotes = {
  6: ["LOW","The Grade 12 agricultural library links a technology PDF, but gives no term. Its title alone does not establish Semester 1, Semester 2 or full-year assignment."],
  7: ["HIGH","The Grade 12 agricultural portal lists animal production in Semester 1. The linked subject page exposes a download control without a direct book link. Ministry Gaza materials are a separate resource class."],
  8: ["HIGH","The Grade 12 agricultural portal lists plant production in Semester 1. The control does not expose a book PDF. Gaza package evidence cannot establish the current standard edition or Semester 2."],
  12: ["HIGH","The entrepreneurship branch tab links the accounting file. The curriculum library gives a distinct Christian education PDF but no applicable term. Its extracted opening pages also contain garbled font mappings."],
  14: ["MEDIUM","The Grade 12 industrial library identifies graphic design as a separate resource. The listing gives no semester or current assignment by specialization."],
  36: ["HIGH","The Sharia portal lists creed as annual. The main branch and library checks did not expose a usable official PDF for that subject."],
};
const review = baselineManual.map((row,i) => {
  const compared = conflicts.filter((r) => r.mapped_requirement_id === row.requirement_id);
  const file = get(row.official_pdf_url);
  const same = compared.length > 0 && compared.every((r) => r.classification === "same_edition_alternate_url");
  const special = specialNotes[i+1];
  const note = same
    ? "Every competing listing is byte-identical to the existing validated official PDF. The portal independently states the exact branch and term."
    : special?.[1] ?? compared.map((r) => r.reviewer_note).filter((note,index,a) => a.indexOf(note) === index).join(" ");
  return {
    requirement_id:row.requirement_id, requirement:text(row), grade:row.grade, branch:row.branch, specialization:row.specialization,
    semester:row.semester, subject:row.subject, official_page:row.official_page, official_pdf_url:row.official_pdf_url,
    alternate_evidence:compared.map((c) => c.alternate_official_page).join(" | "),
    database_candidate:row.database_book_id || compared.map((c) => c.alternate_database_book_id).filter(Boolean).join(" | "),
    validated_file_sha256:file?.checksum, pages:file?.pageCount, edition_label:file?.editionLabel,
    decision:same ? "MATCHED_VERIFIED" : row.official_pdf_url ? "NEEDS_MANUAL_REVIEW" : "METADATA_ONLY",
    confidence:same ? "HIGH" : special?.[0] ?? "MEDIUM", reviewer_note:note || "No affirmative official evidence resolves the scope.",
  };
});

const writeCsv = (name, rows) => csv(directory + name, rows, Object.keys(rows[0]));
writeCsv("OFFICIAL-EDITION-DECISIONS.csv",conflicts);
writeCsv("MANUAL-REVIEW-DECISIONS.csv",review);
writeCsv("BRANCH-APPLICABILITY.csv",scopePolicy);
const broken = baseline.broken[0];
const live = load(directory + "broken-link-evidence.json");
json(directory + "BROKEN-CORE-DECISION.json", {
  ...broken, decision:"OFFICIAL_LINK_BROKEN_NO_REPLACEMENT",
  confidence:"HIGH", checked_at:live.checkedAt, http_status:live.pdf.status, official_pages:live.pages.map((r) => r.url),
  reviewer_note:"The library's explicit second-semester Sharia URL returns 404. Other official pages expose lesson or Gaza package evidence only. No compatible full-book replacement was established.",
});
if (conflicts.length !== 34 || review.length !== 37 || live.pdf.status !== 404) throw Error("Gap review does not reconcile");
