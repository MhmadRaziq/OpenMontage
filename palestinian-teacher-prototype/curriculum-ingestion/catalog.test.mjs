import assert from "node:assert/strict";
import test from "node:test";
import { compile, load, officialHost, rights, scope, semesters } from "./catalog.mjs";
import { parseOutline, privatePath } from "./pdf.mjs";
import { sqlSeed } from "./report.mjs";

const sampleUrl = "https://moe.edu.ps/books/math.pdf";
const evidence = (source, books) => ({ job: { url: source === "moe" ? "https://moe.edu.ps/catalog" : "https://ibnsina.ps/catalog", source }, seenAt: "2026-11-24T11:00:00Z", books });
const item = { grade: 12, subjectLabel: "الرياضيات", title: "الرياضيات", url: sampleUrl, kind: "textbook", semesterLabel: "الفصلان الأول والثاني" };

test("explicit full year maps to both semesters without duplicating an edition", () => {
  const data = compile([evidence("moe", [{ ...item, trackLabel: "العلمي" }, { ...item, trackLabel: "الصناعي" }])]);
  assert.equal(data.books.length, 1);
  assert.deepEqual(data.books[0].trackIds, ["scientific", "industrial"]);
  assert.equal(data.books[0].rights, rights);
  assert.equal(data.matrix.filter((row) => row.official_found).length, 4);
  assert.ok(data.matrix.every((row) => row.status !== "complete_official"));
  assert.deepEqual(semesters(scope("دون بيان")), []);
  assert.deepEqual(semesters(scope("الفصل الدراسي الثاني")), [2]);
});

test("index scope is retained but cannot assign a semester to an official file", () => {
  const data = compile([
    evidence("moe", [{ ...item, semesterLabel: "" }]),
    evidence("ibnsina", [{ ...item, bookId: "x", url: "https://ibnsina.ps/ar/files/1" }]),
  ]);
  const official = data.books.find((book) => book.official);
  assert.equal(official.semesterScope, "unknown");
  assert.equal(data.conflicts.length, 1);
  assert.ok(data.matrix.some((row) => row.status === "manual_review"));
  assert.equal(data.books.find((book) => !book.official).canonicalUrl, null);
});

test("strict government hostname and private path checks reject untrusted targets", () => {
  assert.ok(officialHost(sampleUrl));
  for (const url of ["https://moe.edu.ps.example.com/a.pdf", "http://moe.edu.ps/a.pdf", "https://moe.edu.ps@evil.test/a.pdf", "https://moe.edu.ps:8443/a.pdf"])
    assert.equal(officialHost(url), false);
  assert.throws(() => privatePath("public/curriculum/catalog.json"));
});

test("new official bytes create a new edition and explicit outline bounds stay unreviewed", () => {
  const records = [evidence("moe", [item])];
  const first = compile(records, { [sampleUrl]: { checksum: "a".repeat(64), status: "validated" } });
  const next = compile(records, { [sampleUrl]: { checksum: "b".repeat(64), status: "validated" } });
  assert.notEqual(first.books[0].id, next.books[0].id);
  assert.equal(first.books[0].observedId, next.books[0].observedId);
  const units = parseOutline([{ title: "الوحدة الأولى", page: 5 }, { title: "الفصل الأول: الزخم", page: 6 },
    { title: "الدرس الثاني", page: 500 }], 20);
  assert.equal(units[0].lessons.length, 1);
  assert.equal(units[0].lessons[0].pageEnd, null);
  assert.equal(units[0].lessons[0].review, "auto_extracted");
});

test("exports observe all grades and public payload omits private paths and internal review data", () => {
  const snapshot = load("curriculum-ingestion/curriculum-master.json", null);
  assert.ok(snapshot);
  assert.deepEqual(snapshot.hierarchy.map((grade) => grade.number), Array.from({ length: 12 }, (_, i) => i + 1));
  const published = load("curriculum-production/CURRENT-CURRICULUM-TREE.json", null);
  const serialized = JSON.stringify(published);
  assert.ok(Object.keys(published.books).length);
  assert.doesNotMatch(serialized, /unverified_for_commercial_ai_use|sha256|curriculum-storage/i);
  assert.ok(Object.values(published.books).every((book) => snapshot.books[book.id]?.official));
  assert.equal(load("public/curriculum/CURRENT-CURRICULUM-TREE.json", null), null);
  assert.ok(Object.values(published.books).every((book) =>
    book.current_status === "CURRENT_CONFIRMED" && book.file_verified && book.current_applicability_verified));
  const audit = load("curriculum-production/ALL-KNOWN-CURRICULUM-TREE.json", null);
  const dated = audit.assignments.filter((assignment) => assignment.source_listing_year === 2021);
  assert.equal(dated.length, 61);
  assert.ok(dated.every((assignment) => assignment.file_verified && !assignment.current_applicability_verified &&
    assignment.current_status === "CURRENT_UNCONFIRMED" && !published.books[assignment.book_id]));
  const sql = sqlSeed(compile([evidence("moe", [item])]), [], {}, []);
  assert.match(sql, /on conflict \(id\) do update/);
  assert.match(sql, /book_semesters/);
});
