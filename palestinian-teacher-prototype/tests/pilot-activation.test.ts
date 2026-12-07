import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pilotFontMapVersion, pilotReconstructionVersion, pilotReviewVersion,
  buildReviewedLesson, pilotStamp, verifiedPilotSources, writeReviewedLessons } from "../server/curriculum/activation.ts";
import { approvalIsCurrent, applyPageDecision, lessonApproval, sourceHash, textProvenance } from "../server/curriculum/text-review.ts";
import { buildTextbookContext, generateTextbookMock, textbookRepository } from "../server/curriculum/textbook.ts";
import { readPage73Candidate, readReconstruction } from "../server/curriculum/reconstruction-dev.ts";
import { defaultConfig } from "../src/lib/generation.ts";
import type { Task } from "../src/types.ts";

const edition = "ps-edition-af90ad4f440bab1d9789";
const local = existsSync(`curriculum-data/catalog/lesson-spans/${edition}/reconstructed/pages.jsonl`);
const sequence = (start: number, end: number) => Array.from({ length: end - start + 1 }, (_, i) => start + i);

test("production pilot fails closed through incomplete review and uses only verified bundles after full sign-off", { skip: !local }, (t) => {
  const real = textbookRepository();
  const path = mkdtempSync(join(tmpdir(), "pilot-review-fixture-"));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  const first = real.lessons[0];
  const span = (lesson: typeof first) => real.audited.slice(lesson.startPdfPage - 1, lesson.endPdfPage);
  const reviewFixture = (page: typeof real.audited[number], prefix = "مصدر معتمد") => {
    const text = `${prefix} من الصفحة ${page.pdfPage}`;
    return applyPageDecision([page], [page.pdfPage], {
      action: "approve", reviewedText: text, note: "Isolated test fixture", reviewer: "test-only",
      notationVerified: true, layoutVerified: true, visualContextResolved: true,
    }, { sourceLayer: "reconstructedText", reconstructionVersion: pilotReconstructionVersion,
      fontMapVersion: pilotFontMapVersion, reconstructionHash: sourceHash("fictional fixture candidate"),
      proposalDecisions: {}, version: pilotReviewVersion })[0];
  };
  assert.throws(() => real.savePageReview(8, { action: "approve", compared: false, reviewer: "test-only" }));
  const noApprovals = lessonApproval(first, real.audited);
  assert.throws(() => buildReviewedLesson(first, real.audited, noApprovals, real.source));
  const one = real.audited.map((page) => page.pdfPage === first.startPdfPage ? reviewFixture(page) : page);
  assert.throws(() => buildReviewedLesson(first, one, lessonApproval(first, one), real.source));
  const reviewed = real.audited.map((page) => real.lessons.some((l) => span(l).some((p) => p.pdfPage === page.pdfPage))
    ? reviewFixture(page) : page);
  assert.equal(lessonApproval(first, reviewed).textApproved, true);
  assert.throws(() => buildReviewedLesson(first, reviewed, lessonApproval(first, reviewed), real.source));
  const boundaries = (records = reviewed) => Object.fromEntries(real.lessons.map((lesson) => [lesson.id,
    lessonApproval(lesson, records, { status: "HUMAN_REVIEWED", titleApproved: true, boundaryApproved: true,
      reviewer: "test-only", reviewedAt: "2026-11-25", ...textProvenance(records.slice(lesson.startPdfPage - 1, lesson.endPdfPage)) })]));
  const approvals = boundaries();
  assert.throws(() => verifiedPilotSources(path, real.source, real.lessons, reviewed, approvals, real.lessons));
  writeReviewedLessons(path, real.lessons, reviewed, approvals, real.source);
  const sources = verifiedPilotSources(path, real.source, real.lessons, reviewed, approvals, real.lessons);
  assert.equal(sources.length, 13);
  const stamp = pilotStamp(real.source, sources);
  assert.equal(stamp.status, "ACTIVE");
  assert.equal(stamp.reviewedPages, 78);
  assert.equal(stamp.lessonCount, 13);
  assert.ok(stamp.lessons.every((lesson) => lesson.boundaryHash));
  assert.notDeepEqual(stamp, pilotStamp(real.source, [{ ...sources[0], boundaryHash: "different-boundary" }, ...sources.slice(1)], stamp.activatedAt));
  assert.equal(JSON.parse(readFileSync(join(path, "lesson-source", first.id + ".json"), "utf8")).status, "HUMAN_REVIEWED");
  assert.equal(sources[0].sourceTextHash, approvals[first.id].sourceTextHash);
  const repo: ReturnType<typeof textbookRepository> = { ...real, audited: reviewed,
    activeSources: () => sources, index: () => ({ ...real.index(true),
      lessons: real.lessons.map((lesson) => ({ ...lesson, status: "HUMAN_REVIEWED" as const })) }) };
  const payload = (task: Task, ids: string[], unitId = "unit-01") => ({ task, selection: { gradeId: "grade-08", semester: 1,
    subjectId: "science", assignmentId: real.source.assignmentId, unitId, lessonId: ids[0] },
    config: { ...defaultConfig(task, ids[0]), lessonIds: ids } });
  const worksheet = payload("worksheet", [first.id]);
  const targets: [ReturnType<typeof payload>, number[]][] = [
    [worksheet, sequence(8, 14)],
    [payload("exam", real.lessons.slice(0, 4).map((l) => l.id)), sequence(8, 43)],
    [payload("exam", [first.id, "lesson-02-01"]), [...sequence(8, 14), ...sequence(50, 52)]],
    [payload("lesson_plan", ["lesson-04-03"], "unit-04"), sequence(96, 100)],
  ];
  for (const [request, expected] of targets) {
    const result = buildTextbookContext(request, false, repo);
    assert.deepEqual(result.pages.map((p) => p.page), expected);
    assert.ok(result.pages.every((p) => p.text === `مصدر معتمد من الصفحة ${p.page}`));
    const snapshot = generateTextbookMock(request, false, repo).curriculumSnapshot;
    assert.ok(snapshot && "sources" in snapshot);
    assert.equal(snapshot.assignmentId, real.source.assignmentId);
    assert.equal(snapshot.bookEditionId, real.source.bookEditionId);
    assert.equal(snapshot.fileSha256, real.source.fileSha256);
    assert.deepEqual(snapshot.lessonIds, request.config.lessonIds);
    assert.deepEqual(snapshot.pdfPages, expected);
    assert.equal(snapshot.reviewVersion, pilotReviewVersion);
    assert.equal(snapshot.reconstructionVersion, pilotReconstructionVersion);
    assert.ok(snapshot.sourceTextHash);
    assert.match(snapshot.sourceTextHash, /^[a-f0-9]{64}$/);

  }
  const old = generateTextbookMock(worksheet, false, repo).curriculumSnapshot;
  assert.ok(old && "sources" in old);
  assert.deepEqual(old.pdfPages, sequence(8, 14));
  assert.equal(old.reviewVersion, pilotReviewVersion);
  assert.equal(old.reconstructionVersion, pilotReconstructionVersion);
  const revised = reviewed.map((page) => page.pdfPage === 8 ? reviewFixture(page, "مراجعة جديدة") : page);
  assert.throws(() => verifiedPilotSources(path, real.source, real.lessons, revised, boundaries(revised), real.lessons));
  assert.equal(old.sourceTextHash, sources[0].sourceTextHash);
  assert.equal(old.reviewVersion, pilotReviewVersion);
});

test("page 73 staged evidence contains the visible columns without the hidden Hg entry", { skip: !local }, () => {
  const repo = textbookRepository();
  const recovery = readReconstruction(edition, repo.audited[72]);
  assert.ok(recovery);
  const draft = readPage73Candidate(edition, recovery);
  assert.ok(draft);
  assert.match(recovery.reconstructedText, /�\s*Hg/);
  assert.doesNotMatch(draft.text, /�|Hg/);
  assert.match(draft.text, /أ- يوجد في ملح الطعام/);
  assert.deepEqual(draft.structuredTables[0].rows.at(-1), ["87 · Fr · 233", "88 · Ra · 226.021"]);
});

test("a signed page loses eligibility when its approval or candidate evidence changes", { skip: !local }, () => {
  const repo = textbookRepository();
  const file = repo.source.fileSha256;
  const page = repo.audited[7];
  const candidate = repo.fingerprint(page);
  assert.ok(candidate);
  const [signed] = applyPageDecision([page], [page.pdfPage], {
    action: "approve", reviewedText: "نص اختباري", reviewer: "test-only", note: "Isolated test fixture",
    notationVerified: true, layoutVerified: true, visualDependencyLevel: "SUPPORTING", visualContextResolved: true,
  }, { sourceLayer: "reconstructedText", reconstructionVersion: pilotReconstructionVersion,
    fontMapVersion: pilotFontMapVersion, reconstructionHash: sourceHash("test"), version: pilotReviewVersion,
    proposalDecisions: { "0": "edit" }, proposalEdits: { "0": "أ" }, sourcePdfHash: file, candidateHash: candidate });
  assert.equal(approvalIsCurrent(signed, file, candidate), true);
  assert.equal(approvalIsCurrent(signed, file, "different-evidence"), false);
  assert.equal(approvalIsCurrent(signed, "different-pdf", candidate), false);
  assert.equal(approvalIsCurrent({ ...signed, proposalEdits: { "0": "ب" } }, file, candidate), false);
  assert.equal(approvalIsCurrent({ ...signed, notationReviewed: false }, file, candidate), false);
  assert.equal(approvalIsCurrent({ ...signed, reviewedText: "تعديل" }, file, candidate), false);
});
