import assert from "node:assert/strict";
import test from "node:test";
import { compile, officialHost, resourceType } from "../curriculum-ingestion/catalog.mjs";
import { duplicateDecision, reconcile } from "./reconcile.mjs";
import { reuseParsedExtraction } from "../curriculum-ingestion/pdf.mjs";
import { canPublishScope } from "../curriculum-ingestion/scope-policy.mjs";

const from = "https://elearn.edu.ps/c11s/";
const cdn = "https://elearn.azureedge.net/Books/c11/11s/physics.pdf";
const moe = "https://moe.edu.ps/storage/app/physics.pdf";
const hash = (character) => character.repeat(64);
const fixture = (source, rows, url = from, status = 200) => ({
  job: { source, url }, finalUrl: url, status, seenAt: "2026-11-24T08:00:00Z", books: rows,
});
const textbook = (patch = {}) => ({
  grade: 11, trackLabel: "علمي", subjectLabel: "الفيزياء", title: "الفيزياء",
  url: cdn, kind: "textbook", scope: "both", ...patch,
});
const realFile = (fileHash, finalUrl) => ({ checksum: hash(fileHash), pageCount: 98, status: "validated", finalUrl });

test("teacher publication excludes historical paths and independently gates exact scoped assignments", () => {
  const shared = { grade:12, status:"parsed" };
  assert.equal(canPublishScope(shared, "track-beb88e32d2aa41f674ea", 1, true), false);
  assert.equal(canPublishScope(shared, "scientific", 1, true), true);
  const scoped = { grade:11, status:"parsed", scopeAssignments:[
    { branch:"industrial", semester:"both", isCurrent:false },
    { branch:"agricultural", semester:"1", isCurrent:true },
  ] };
  assert.equal(canPublishScope(scoped, "industrial", 2, true), false);
  assert.equal(canPublishScope(scoped, "agricultural", 1, true), true);
  assert.equal(canPublishScope(scoped, "agricultural", 2, true), false);
  assert.equal(canPublishScope(scoped, "agricultural", 1, false), false);
  assert.equal(canPublishScope({ grade:10, status:"parsed" }, null, 1, true), false);
});

test("only the official portal can delegate its textbook CDN namespace", () => {
  assert.equal(officialHost(cdn), false);
  assert.equal(officialHost(cdn, from), true);
  assert.equal(officialHost(cdn, "https://ibnsina.ps/ar"), false);
  assert.equal(officialHost("https://elearn.azureedge.net/uploads/private.pdf", from), false);
  assert.equal(officialHost("https://elearnps.blob.core.windows.net/public/ElearnPs/edu-pack-gaza/example.pdf", from), false);
  assert.equal(officialHost("https://elearn.azureedge.net.evil.test/Books/a.pdf", from), false);
  assert.equal(officialHost(moe), true);
});

test("canonical official redirects and Ministry precedence are respected", () => {
  const index = fixture("ibnsina", [textbook({ url: "https://ibnsina.ps/ar/files/23", bookId: "23" })], "https://ibnsina.ps/ar/grades/11");
  const ministry = fixture("moe", [textbook({ url: moe })], "https://www.moe.edu.ps/catalog");
  const portal = fixture("moe", [textbook()]);
  const data = compile([index, portal, ministry], bothFiles());
  const { coverage } = reconcile(data);
  const known = coverage.filter((row) => row.expected);
  assert.equal(known.length, 2);
  assert.ok(known.every((row) => row.canonical_url === moe && row.status === "official_verified" && row.confidence === "HIGH"));
  assert.ok(data.books.find((book) => book.canonicalUrl === cdn));
  assert.equal(data.books.find((book) => !book.official).canonicalUrl, null);
  function bothFiles() { return { [cdn]: realFile("a", cdn), [moe]: realFile("a", moe) }; }
});

test("E-School 403 does not become an official textbook or imply that books do not exist", () => {
  const closed = fixture("eschool", [], "https://www.eschool.edu.ps/", 403);
  const source = fixture("nerd", [textbook({ url: "https://nerd.ps/grade/11/physics", scope: "1" })], "https://nerd.ps/grade/11/physics");
  const { coverage } = reconcile(compile([closed, source]));
  const expected = coverage.find((row) => row.expected);
  assert.equal(expected.status, "third_party_index_only");
  assert.equal(expected.eschool_found, false);
  assert.equal(expected.confidence, "LOW");
});

test("branch scope stays separate, unknown semester remains a review, and official metadata is medium confidence", () => {
  const source = fixture("moe", [textbook(), textbook({ title: "الفيزياء - فرع آخر", trackLabel: "صناعي", scope: "unknown", url: moe })]);
  const index = fixture("ibnsina", [textbook({ trackLabel: "صناعي", scope: "1", bookId: "10", url: "https://ibnsina.ps/ar/files/10" })], "https://ibnsina.ps/ar/grades/11");
  const data = compile([source, index], { [cdn]: realFile("a", cdn), [moe]: realFile("b", moe) });
  const rows = reconcile(data).coverage;
  assert.equal(rows.find((row) => row.track === "scientific" && row.semester === 1).status, "official_verified");
  assert.equal(rows.find((row) => row.track === "industrial" && row.semester === 1).status, "third_party_index_only");
  assert.equal(rows.find((row) => row.track === "industrial" && row.semester === "unknown").status, "manual_review");
  const beforeDownload = reconcile(compile([source])).coverage;
  assert.equal(beforeDownload.find((row) => row.track === "scientific" && row.semester === 1).confidence, "MEDIUM");
});

test("duplicate decisions use edition evidence rather than title likeness", () => {
  const book = { grade: 7, subjectId: "math", trackIds: [], title: "الرياضيات", semesterScope: "1", sources: [] };
  assert.equal(duplicateDecision([book, book]).status, "unresolved");
  assert.equal(duplicateDecision([book, { ...book, semesterScope: "2" }]).status, "semester_variants");
  assert.equal(duplicateDecision([{ ...book, file: realFile("a") }, { ...book, file: realFile("a") }]).status, "same_book_same_edition");
  assert.equal(duplicateDecision([{ ...book, title: "دليل المعلم" }, book]).status, "student_vs_teacher_resource");
  assert.equal(resourceType("Pupil’s Book"), "pupil_book");
  assert.equal(resourceType("Activity Book"), "activity_book");
  assert.equal(resourceType("Reading Plus"), "reading_book");
});

test("publisher subject label aliases cannot expand a PDF across a branch or semester", () => {
  const official = fixture("moe", [textbook({ subjectLabel: "الدراسات الجغرافية", title: "الدراسات الجغرافية", scope: "2" })]);
  const index = fixture("ibnsina", [textbook({ bookId: "19", subjectLabel: "الجغرافيا", title: "الجغرافيا", scope: "both",
    url: "https://ibnsina.ps/ar/files/19" })], "https://ibnsina.ps/ar/grades/11");
  const { coverage } = reconcile(compile([official,index], { [cdn]: realFile("d", cdn) }));
  assert.equal(coverage.find((r) => r.subject === "geography" && r.semester === 2).status, "official_verified");
  assert.equal(coverage.find((r) => r.subject === "geography" && r.semester === 1).status, "third_party_index_only");
});

test("an exact scoped Arabic title can reconcile different index subject labels", () => {
  const term = "التنشئة الوطنية والاجتماعية";
  const official = fixture("moe", [textbook({ grade: 3, trackLabel: null, subjectLabel: term, title: term, scope: "1", url: moe })]);
  const index = fixture("ibnsina", [textbook({ grade: 3, trackLabel: null, subjectLabel: "التنشئة الوطنية والحياتية",
    title: term + " – الجزء الأول", scope: "1", bookId: "28", url: "https://ibnsina.ps/ar/files/28" })], "https://ibnsina.ps/ar/grades/3");
  const data = compile([official,index], { [moe]: realFile("d", moe) });
  const { coverage } = reconcile(data);
  assert.equal(coverage.filter((row) => row.expected && row.status === "official_verified").length, 2);
  assert.ok(coverage.filter((row) => row.semester === 2).every((row) => row.status !== "official_verified"));
});

test("an unlabelled duplicate can reuse the explicit term for the same official URL and scope", () => {
  const same = fixture("moe", [textbook({ scope: "1" })]);
  const duplicate = fixture("moe", [textbook({ scope: "unknown" })], "https://elearn.edu.ps/archive/");
  const otherBranch = fixture("moe", [textbook({ scope: "unknown", trackLabel: "صناعي" })], "https://elearn.edu.ps/industrial/");
  const data = compile([same, duplicate, otherBranch], { [cdn]: realFile("a", cdn) });
  assert.equal(data.rows.find((row) => row.discovered_from.endsWith("/archive/")).semester, "1");
  assert.equal(data.rows.find((row) => row.discovered_from.endsWith("/industrial/")).semester, "unknown");
});

test("shared extraction cannot replace the source URL and filename of another official alias", () => {
  const alias = { url: cdn, finalUrl: cdn, originalFilename: "alias.pdf", checksum: hash("a") };
  const primary = { url: moe, finalUrl: moe, originalFilename: "primary.pdf", checksum: hash("a"), textStatus: "parsed",
    status: "parsed", pagePath: "private/path" };
  const result = reuseParsedExtraction(alias, primary);
  assert.equal(result.finalUrl, cdn);
  assert.equal(result.originalFilename, "alias.pdf");
  assert.equal(result.pagePath, primary.pagePath);
});
