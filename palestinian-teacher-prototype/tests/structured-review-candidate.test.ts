import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { textbookRepository } from "../server/curriculum/textbook.ts";
import { readReviewReconstruction } from "../server/curriculum/reconstruction-dev.ts";
import { structuredCoverage, structuredFingerprint, type StructuredPage } from "../server/curriculum/review-structured.ts";
import { approvalIsCurrent, applyPageDecision, pageApproved } from "../server/curriculum/text-review.ts";
import { pilotFontMapVersion, pilotReviewVersion } from "../server/curriculum/activation.ts";

const mutate = (candidate: StructuredPage, change: (next: StructuredPage) => void) => {
  const next = structuredClone(candidate);
  change(next);
  return next;
};

test("structured candidate fingerprint covers ordered prose, figure labels, identities and geometry only", () => {
  const candidate: StructuredPage = { version: "structured_v2", physicalPage: 10, blocks: [
    { type: "prose", text: "نص", sourceIds: ["1"] },
    { type: "figure_label", text: "تسمية", sourceIds: ["2", "3", "4", "5", "6"], bbox: [1, 2, 3, 4], figureId: "figure-1" },
  ] };
  const base = structuredFingerprint(candidate);
  assert.equal(structuredFingerprint(structuredClone(candidate)), base);
  assert.notEqual(structuredFingerprint(mutate(candidate, (next) => { next.blocks[0].text = "نص آخر"; })), base);
  assert.notEqual(structuredFingerprint(mutate(candidate, (next) => { next.blocks[1].text = "تسمية أخرى"; })), base);
  assert.notEqual(structuredFingerprint(mutate(candidate, (next) => { next.blocks.pop(); })), base);
  assert.notEqual(structuredFingerprint(mutate(candidate, (next) => { next.blocks[1].sourceIds[0] = "9"; })), base);
  assert.notEqual(structuredFingerprint(mutate(candidate, (next) => { next.blocks[1].bbox![0] = 99; })), base);
  // Temporary/cache metadata has no representation in the canonical candidate.
  assert.equal(structuredFingerprint({ ...(candidate as StructuredPage), temporaryPath: "/tmp/a", createdAt: "later" } as StructuredPage), base);
});

test("page 10 structured review candidate covers every grapheme exactly once without changing its saved human decision", () => {
  const repo = textbookRepository();
  const page = repo.audited[9];
  const reconstruction = readReviewReconstruction(repo.source.bookEditionId, page)!;
  const candidate = reconstruction.structuredCandidate!;
  assert.equal(candidate.version, "structured_v2");
  assert.equal(candidate.physicalPage, 10);
  assert.equal(candidate.blocks.filter((block) => block.type === "figure_label").length, 5);
  assert.equal(candidate.blocks.filter((block) => block.type === "ambiguous_figure_text").length, 0);
  const base = JSON.parse(readFileSync("curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed/page10-graphemes.json", "utf8"));
  assert.deepEqual(structuredCoverage(candidate, base), { missing: 0, duplicates: 0, unexpected: 0, sourceCount: candidate.blocks.flatMap((block) => block.sourceIds).length, emitted: candidate.blocks.flatMap((block) => block.sourceIds).length });
  assert.equal(page.reviewStatus, "HUMAN_REVIEWED");
  assert.equal(pageApproved(page), true);
  assert.equal(repo.approvals["lesson-01-01"].status, "HUMAN_REVIEWED");
  assert.equal(repo.activationReady(), false);
  assert.equal(repo.activeSources().length, 0);
});

test("page 11 structured review candidate separates labels, preserves marks and remains ready for human review", () => {
  const repo = textbookRepository();
  const page = repo.audited[10];
  const reconstruction = readReviewReconstruction(repo.source.bookEditionId, page)!;
  const candidate = reconstruction.structuredCandidate!;
  const base = JSON.parse(readFileSync("curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed/page11-graphemes.json", "utf8"));
  assert.equal(candidate.version, "structured_v2");
  assert.equal(candidate.physicalPage, 11);
  assert.equal(candidate.blocks.filter((block) => block.type === "figure_label").length, 3);
  assert.equal(candidate.blocks.filter((block) => block.type === "ambiguous_figure_text").length, 0);
  assert.deepEqual(candidate.blocks.slice(7, 10).map((block) => block.type), ["figure_label", "figure_label", "figure_label"]);
  assert.ok(candidate.blocks.some((block) => block.type === "activity_heading"));
  assert.ok(candidate.blocks.some((block) => block.type === "work_step"));
  assert.equal(Array.from(candidate.plainText).filter((char) => /\p{M}/u.test(char)).length, 46);
  assert.deepEqual(structuredCoverage(candidate, base), { missing: 0, duplicates: 0, unexpected: 0,
    sourceCount: candidate.blocks.flatMap((block) => block.sourceIds).length,
    emitted: candidate.blocks.flatMap((block) => block.sourceIds).length });
  // The persisted human decision is current in this workspace; loading its
  // structured candidate must preserve it rather than assume a blank review.
  assert.equal(page.reviewStatus, "HUMAN_REVIEWED");
  assert.equal(pageApproved(page), true);
  assert.equal(repo.activationReady(), false);
  assert.equal(repo.activeSources().length, 0);
  assert.equal(pageApproved(repo.audited[7]), true);
  assert.equal(pageApproved(repo.audited[8]), true);
});

test("page 12 review path uses the existing general candidate with exact structure and source coverage", () => {
  const repo = textbookRepository();
  const page = repo.audited[11];
  const priorStatuses = repo.audited.slice(7, 11).map((entry) => entry.reviewStatus);
  const priorFingerprints = repo.audited.slice(7, 11).map((entry) => repo.fingerprint(entry));
  const reconstruction = readReviewReconstruction(repo.source.bookEditionId, page)!;
  const candidate = reconstruction.structuredCandidate!;
  const base = JSON.parse(readFileSync("curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed/page12-graphemes.json", "utf8"));
  const types = candidate.blocks.map((block) => block.type);

  assert.equal(candidate.version, "structured_v2");
  assert.equal(candidate.physicalPage, 12);
  assert.equal(candidate.blocks.length, 21);
  assert.deepEqual(structuredCoverage(candidate, base), { missing: 0, duplicates: 0, unexpected: 0, sourceCount: 818, emitted: 818 });
  assert.equal(Array.from(candidate.plainText).filter((char) => /\p{M}/u.test(char)).length, 37);
  assert.equal(candidate.blocks.filter((block) => block.type === "ambiguous_figure_text").length, 0);
  assert.equal(candidate.blocks.filter((block) => block.type === "figure_label").length, 0);
  assert.deepEqual(types.slice(0, 8), Array(8).fill("prose"));
  assert.deepEqual(types.slice(8), ["activity_heading", "materials_heading", "materials", "materials",
    "work_steps_heading", "work_step", "work_step", "work_step", "work_step", "work_step", "work_step", "work_step", "work_step"]);
  assert.ok(candidate.blocks[15].text.includes("40×"));
  assert.ok(candidate.blocks[15].text.includes("للمِســطرة"));
  assert.equal(candidate.blocks[13].text.startsWith("١-"), true);
  assert.equal(candidate.blocks[18].text.startsWith("٣-"), true);
  assert.equal(candidate.blocks[20].text, "تشــاهده.");
  assert.ok(candidate.plainText.includes("نشاط (5) استخدم المِجهر التشريحيّ\nالمواد والأدوات:"));
  assert.ok(candidate.plainText.includes("خطوات العمل:\n١- ضع المسطرة البلاستيكية فوق المنضدة."));
  assert.ok(!candidate.plainText.includes("\uFFFD"));

  assert.equal(page.reviewStatus, "HUMAN_REVIEWED");
  assert.equal(pageApproved(page), true);
  assert.deepEqual(repo.audited.slice(7, 11).map((entry) => entry.reviewStatus), priorStatuses);
  assert.deepEqual(repo.audited.slice(7, 11).map((entry) => repo.fingerprint(entry)), priorFingerprints);
  assert.equal(pageApproved(repo.audited[7]), true);
  assert.equal(pageApproved(repo.audited[8]), true);
  assert.equal(repo.approvals["lesson-01-01"].status, "HUMAN_REVIEWED");
  assert.equal(repo.activationReady(), false);
  assert.equal(repo.activeSources().length, 0);
});

test("page 13 review path projects the existing general lines without changing approvals", () => {
  const repo = textbookRepository();
  const page = repo.audited[12];
  const priorStatuses = repo.audited.slice(7, 12).map((entry) => entry.reviewStatus);
  const priorFingerprints = repo.audited.slice(7, 12).map((entry) => repo.fingerprint(entry));
  const reconstruction = readReviewReconstruction(repo.source.bookEditionId, page)!;
  const candidate = reconstruction.structuredCandidate!;
  const base = JSON.parse(readFileSync("curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed/page13-graphemes.json", "utf8"));
  const text = candidate.plainText;

  assert.equal(candidate.version, "structured_v2");
  assert.equal(candidate.physicalPage, 13);
  assert.equal(candidate.blocks.length, 23);
  assert.ok(candidate.blocks.every((block) => block.type === "prose"));
  assert.deepEqual(structuredCoverage(candidate, base), { missing: 0, duplicates: 0, unexpected: 0, sourceCount: 996, emitted: 996 });
  assert.equal(Array.from(text).filter((char) => /\p{M}/u.test(char)).length, 46);
  assert.ok(text.startsWith("٤- أجبْ عن الأسئلة الآتية:\nلماذا سُمِّيَ المجهر التشريحيّ بهذا الاسم؟"));
  assert.ok(text.includes("قـارنّ بيـن المجهـر المركـب والمجهـر التشـريحيّ"));
  assert.ok(text.includes("المِجهر الإلكترونيّ\nاصطحـب معلّـمُ العلـوم"));
  assert.ok(text.includes("باســتخدام المجهــر الإلكترونــيّ.\nأجب عن الأسئلة الآتية:"));
  assert.ok(text.includes("للبحث:\nابحث في مصادر المعلومات المختلفة"));
  assert.ok(text.includes("أواسـط القـرن الــ 20، وهـي أنـواعٌ"));
  assert.ok(!text.includes("\uFFFD"));

  // The current structured candidate matches the saved human decision in this workspace.
  assert.equal(page.reviewStatus, "HUMAN_REVIEWED");
  assert.equal(pageApproved(page), true);
  assert.deepEqual(repo.audited.slice(7, 12).map((entry) => entry.reviewStatus), priorStatuses);
  assert.deepEqual(repo.audited.slice(7, 12).map((entry) => repo.fingerprint(entry)), priorFingerprints);
  assert.equal(repo.approvals["lesson-01-01"].status, "HUMAN_REVIEWED");
  assert.equal(repo.activationReady(), false);
  assert.equal(repo.activeSources().length, 0);
});

test("page 14 structured review uses direct physical-mark provenance without changing its saved approval", () => {
  const repo = textbookRepository();
  const page = repo.audited[13];
  const earlier = repo.audited.slice(7, 13).map((entry) => ({ status: entry.reviewStatus, fingerprint: repo.fingerprint(entry) }));
  const reconstruction = readReviewReconstruction(repo.source.bookEditionId, page)!;
  const candidate = reconstruction.structuredCandidate!;
  const rows = readFileSync("curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed/pages.jsonl", "utf8").trimEnd().split("\n");
  const font = JSON.parse(rows[13]);
  const base = { text: font.reconstructedText, sourceIndices: Array.from(font.reconstructedText, (character: string, index: number) => /\s/u.test(character) ? null : index) };
  const markMap = JSON.parse(readFileSync("curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed/page14-physical-mark-source-map.json", "utf8"));
  const text = candidate.plainText;
  const normalized = text.normalize("NFC").replace(/[\u064B-\u0652\u0670]/gu, "").replace(/ـ/gu, "").replace(/\s+/gu, " ");

  assert.equal(candidate.version, "structured_v2");
  assert.equal(candidate.physicalPage, 14);
  assert.equal(candidate.blocks.length, 11);
  assert.equal(candidate.sourceTextHash, font.reconstructedTextHash);
  assert.equal(candidate.sourceIdentityHash, createHash("sha256").update(readFileSync("curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed/page14-physical-mark-source-map.json")).digest("hex"));
  assert.deepEqual(structuredCoverage(candidate, base), { missing: 0, duplicates: 0, unexpected: 0, sourceCount: 529, emitted: 529 });
  assert.equal(Array.from(text).filter((character) => /\p{M}/u.test(character)).length, 31);
  assert.doesNotMatch(text, /(?:^|\s)\p{M}/u);
  assert.doesNotMatch(text, /الثّّامـن|نموذجاًً/u);
  assert.ok(normalized.includes("الشكل الآتي"));
  assert.ok(normalized.includes("الأسئلة الآتية"));
  assert.equal(markMap.records.length, 30);
  assert.equal(new Set(markMap.records.map((record: { physicalGlyphId: number }) => record.physicalGlyphId)).size, 30);
  assert.equal(new Set(markMap.records.flatMap((record: { sourceIndices: number[] }) => record.sourceIndices)).size, 31);
  assert.deepEqual(markMap.records.find((record: { physicalGlyphId: number }) => record.physicalGlyphId === 15735).sourceIndices, [83]);
  assert.deepEqual(markMap.records.find((record: { physicalGlyphId: number }) => record.physicalGlyphId === 15730).sourceIndices, [91]);
  assert.equal(page.reviewStatus, "HUMAN_REVIEWED");
  assert.equal(pageApproved(page), true);
  assert.equal(repo.activationReady(), false);
  assert.equal(repo.activeSources().length, 0);
  assert.deepEqual(repo.audited.slice(7, 13).map((entry) => ({ status: entry.reviewStatus, fingerprint: repo.fingerprint(entry) })), earlier);
});

test("a structured approval is current only for its exact structured candidate", () => {
  const repo = textbookRepository();
  const page = repo.audited[9];
  const reconstruction = readReviewReconstruction(repo.source.bookEditionId, page)!;
  const candidate = reconstruction.structuredCandidate!;
  const candidateHash = repo.fingerprint(page, reconstruction)!;
  const [approved] = applyPageDecision([page], [10], {
    action: "approve", reviewedText: candidate.plainText, reviewer: "test-only", note: "Structured fixture only",
    notationVerified: true, layoutVerified: true, visualDependencyLevel: "REQUIRED", visualContextResolved: true,
  }, { sourceLayer: "reconstructedText", reconstructionVersion: reconstruction.reconstructionVersion,
    fontMapVersion: pilotFontMapVersion, reconstructionHash: reconstruction.reconstructedTextHash,
    version: pilotReviewVersion, proposalDecisions: {}, proposalEdits: {}, sourcePdfHash: repo.source.fileSha256,
    candidateHash, candidateVersion: "structured_v2", structuredCandidateFingerprint: candidate.fingerprint });
  assert.equal(approvalIsCurrent(approved, repo.source.fileSha256, candidateHash, candidate.fingerprint), true);
  const changed = mutate(candidate, (next) => { next.blocks.find((block) => block.type === "figure_label")!.text += "!"; });
  assert.equal(approvalIsCurrent(approved, repo.source.fileSha256, candidateHash, structuredFingerprint(changed)), false);
});
