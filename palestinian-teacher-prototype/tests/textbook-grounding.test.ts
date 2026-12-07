import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { applyReview, buildTextbookContext, generateTextbookMock, splitSource, textbookRepository } from "../server/curriculum/textbook.ts";
import { makeCurriculumRepository } from "../src/data/teacher-curriculum.ts";
import { defaultConfig } from "../src/lib/generation.ts";
import { effectivePageText, sourceHash } from "../server/curriculum/text-review.ts";
import type { Task } from "../src/types.ts";

const edition = "ps-edition-af90ad4f440bab1d9789";
const assignment = "official-375efc827963afb6f9";
const privateDir = `curriculum-data/catalog/lesson-spans/${edition}`;
const skip = existsSync(`${privateDir}/reviewed/pages.jsonl`) ? false : "Run the extractor against the private curriculum store first";
const lesson = "lesson-01-01";
const selection = { gradeId: "grade-08", semester: 1, subjectId: "science", assignmentId: assignment,
  unitId: "unit-01", lessonId: lesson };
function request(task: Task, lessonIds = [lesson]) {
  return { task, selection, config: { ...defaultConfig(task, lesson), lessonIds } };
}
const range = (start: number, end: number) => Array.from({ length: end - start + 1 }, (_, i) => start + i);

test("official pilot resolves the checksum-pinned edition, file and all printed folios", { skip }, () => {
  const repo = textbookRepository();
  assert.equal(makeCurriculumRepository(repo.tree).resolve(selection).snapshot?.bookEditionId, edition);
  assert.equal(makeCurriculumRepository(repo.tree).resolve({ ...selection, semester: 2 }).snapshot, undefined);
  assert.equal(repo.source.assignmentId, assignment);
  assert.ok(repo.pdf.endsWith(repo.source.fileSha256 + ".pdf"));
  assert.equal(repo.pages.length, 108);
  assert.deepEqual(repo.pages.slice(0, 5).map((p) => p.printedPage), Array(5).fill(null));
  for (const pdf of range(6, 108)) assert.equal(repo.pages[pdf - 1].printedPage, pdf - 4);
  const annual = [1, 2].map((semester) => makeCurriculumRepository(repo.tree).resolve({
    gradeId: "grade-01", semester, subjectId: "christian", assignmentId: "official-71c30376b3c55af736",
  }).snapshot);
  assert.ok(annual[0] && annual[1]);
  assert.equal(annual[0].bookEditionId, annual[1].bookEditionId);
  assert.notEqual(annual[0].bookEditionId, edition);
  assert.deepEqual(repo.getUnits().map((u) => u.startPdfPage), [6, 48, 64, 84]);
  assert.equal(repo.getUnits().flatMap((u) => repo.getLessons(u.id)).length, 13);
});

test("worksheet uses only its lesson; active text and per-page offsets match", { skip }, () => {
  const repo = textbookRepository();
  const context = buildTextbookContext(request("worksheet"), true, repo);
  assert.deepEqual(context.pages.map((p) => p.page), range(8, 14));
  assert.ok(repo.getLessonText(lesson).length > 2000);
  const source = JSON.parse(readFileSync(`${privateDir}/lesson-text/${lesson}.json`, "utf8"));
  assert.deepEqual(source.pages, range(8, 14));
  const activeText = repo.audited.slice(7, 14).map(effectivePageText);
  assert.match(context.lessons[0].text, /المجاهر/);
  assert.doesNotMatch(context.lessons[0].text, /خليتي مصنع/);
  assert.equal(repo.getLessonText(lesson), activeText.join("\n\n"));
  assert.deepEqual(context.lessons[0].sourceSpans.map((span) => span.endChar), activeText.map((line) => [...line].length));
  assert.equal(context.provenance.sourceTextHash, sourceHash(JSON.stringify(range(8, 14).map((page, i) => [page, activeText[i]]))));
  assert.throws(() => buildTextbookContext(request("worksheet", ["lesson-01-02"]), true, repo));
  assert.throws(() => buildTextbookContext({ ...request("worksheet"), selection: { ...selection, semester: 2 } }, true, repo));
  const artifact = generateTextbookMock(request("worksheet"), true);
  assert.equal(artifact.sourceSnapshot, undefined);
  assert.ok(artifact.questions.every((q) => q.sources?.every((c) => c.page >= 8 && c.page <= 14)));
});

test("multi-lesson exam excludes intervening and assessment pages across lesson and unit selections", { skip }, () => {
  const ids = [lesson, "lesson-01-03"];
  const context = buildTextbookContext(request("exam", ids), true);
  assert.deepEqual(context.pages.map((p) => p.page), [...range(8, 14), ...range(27, 33)]);
  const unit = buildTextbookContext(request("exam", [lesson, "lesson-01-02", "lesson-01-03", "lesson-01-04"]), true);
  assert.deepEqual(unit.pages.map((p) => p.page), range(8, 43));
  const crossUnit = buildTextbookContext(request("exam", [lesson, "lesson-02-01"]), true);
  assert.deepEqual(crossUnit.pages.map((p) => p.page), [...range(8, 14), ...range(50, 52)]);
  assert.throws(() => buildTextbookContext(request("exam", [lesson, "rational-0"]), true));
  const artifact = generateTextbookMock(request("exam", ids), true);
  const snapshot = artifact.curriculumSnapshot;
  assert.ok(snapshot && "sources" in snapshot);
  assert.deepEqual(snapshot.sources.map((s) => s.lessonId), ids);
  assert.deepEqual(new Set(artifact.questions.map((q) => q.sourceLessonId)), new Set(ids));
});

test("lesson plan citations and stored edition survive a simulated review change", { skip }, () => {
  const repo = textbookRepository();
  const last = "lesson-04-03";
  const payload = { ...request("lesson_plan", [last]), selection: { ...selection, lessonId: last, unitId: "unit-04" } };
  const artifact = generateTextbookMock(payload, true);
  const stored = JSON.parse(JSON.stringify(artifact.curriculumSnapshot));
  const corrected = applyReview(repo.lessons.at(-1)!, { status: "HUMAN_REVIEWED", titleAr: "عنوان مصحح",
    startPdfPage: 97, endPdfPage: 100, reviewer: "test", reviewedAt: "2026-11-24" }, repo.pages);
  assert.equal(corrected.startPrintedPage, 93);
  assert.equal(stored.startPage, 96);
  assert.equal(stored.bookEditionId, edition);
  assert.equal(stored.fileSha256, repo.source.fileSha256);
  assert.match(stored.sourceTextHash, /^[a-f0-9]{64}$/);
  assert.match(stored.lessonSourceHash, /^[a-f0-9]{64}$/);
  assert.equal(stored.normalizationVersion, "arabic-text-normalizer-v1");
  assert.ok(artifact.sections?.every((s) => s.sources?.every((c) => c.page >= 96 && c.page <= 100)));
  for (const candidate of repo.lessons.filter((l) => l.status !== "HUMAN_REVIEWED")) {
    assert.ok(!repo.index(false).lessons.some((l) => l.id === candidate.id));
  }
});

test("source chunk limits preserve characters and page offsets without silent truncation", { skip }, () => {
  const repo = textbookRepository();
  const page = repo.getLessonPages(lesson)[0];
  const chunks = splitSource([page], 2, 50);
  assert.equal(chunks.flat().map((span) => span.text).join(""), page.text);
  assert.ok(chunks.every((parts) => parts.length <= 2 && parts.reduce((n, p) => n + p.endChar - p.startChar, 0) <= 50));
  assert.throws(() => splitSource([page], 0, 50));
});

test("canonical title and alias preserve the extraction and resolve the same lesson", { skip }, async () => {
  const { withPilotIndex } = await import("../src/data/textbook-pilot.ts");
  const repo = textbookRepository();
  const tree = withPilotIndex(repo.tree, repo.index(true));
  const result = makeCurriculumRepository(tree).search("الكتل والجبهات والهوائية")[0];
  assert.equal(result.title, "الكتل والجبهات الهوائية");
  assert.equal(result.coordinates.lessonId, "lesson-04-01");
  const extracted = JSON.parse(readFileSync(`${privateDir}/lessons.json`, "utf8"));
  assert.equal(extracted.find((l: { id: string }) => l.id === "lesson-04-01").titleAr, "الكتل والجبهات والهوائية");
});

test("pilot repair proposals restore printed notation without leaking unreviewed draft text", { skip }, async () => {
  const { repairDraft } = await import("../server/curriculum/text-review.ts");
  const repo = textbookRepository();
  if (!repo.proposals.length) return;
  const reaction = repo.audited[25], compounds = repo.audited[80];
  assert.match(repairDraft(reaction, repo.proposals), /H₂O₂ → H₂O \+ O₂/);
  assert.match(repairDraft(compounds, repo.proposals), /MgBr₂/);
  assert.doesNotMatch(repo.getLessonText("lesson-01-01"), /H₂O₂/);
  if (!reaction.reviewedText) assert.doesNotMatch(repo.getLessonText("lesson-01-02"), /H₂O₂ → H₂O/);
  if (!repo.approvals[lesson].textApproved) assert.throws(() => buildTextbookContext(request("worksheet"), false, repo));
});
