import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { applyPageDecision, effectivePageText, invalidReviewedText, lessonApproval, pageApproved, repairDraft, sourceHash,
  textProvenance, type AuditedPage } from "../server/curriculum/text-review.ts";
import type { PilotLesson } from "../src/data/textbook-pilot.ts";

test("normalization preserves Arabic diacritics, spelling, digits and exact mathematical symbols", () => {
  const reference = "مدرّسة هدى وأُسرة، ١٢ و12 (٣ × 4 ÷ ٢) ≤ ٣ ≥ 2؛ x² وcm² وm³ وH₂O وCO₂ و٣٥٪ و35%";
  const raw = "\u202b" + reference + " \uFEFB \u200C \uE000 �\u202c\u0007\r\n  ٤\r\n";
  const result = spawnSync("python3", ["-c", `
import sys, json, importlib
sys.path.insert(0, "scripts")
audit = importlib.import_module("pilot-text-audit")
request = json.load(sys.stdin)
text, footer, changes = audit.normalize(request["raw"], 4)
print(json.dumps({"text": text, "footer": footer, "changes": changes, "notation": audit.notation(request["notation"])}))
`], { input: JSON.stringify({ raw, notation: "10³، 10⁻⁴، 3.2 × 10⁵، ٣٫٢ × 10⁵، 10-4، x²، CO₂" }), encoding: "utf8",
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
  assert.equal(result.status, 0, result.stderr);
  const value = JSON.parse(result.stdout);
  assert.equal(value.text, reference + " لا \u200C \uE000 �");
  assert.equal(value.footer, "٤");
  assert.equal(value.changes.PDF_CONTROL_REMOVED, 1);
  assert.equal(value.changes.BALANCED_POPPLER_WRAPPER_REMOVED, 2);
  assert.equal(value.changes["U+FEFB_DECOMPOSED"], 1);
  assert.deepEqual(value.notation.map(({ coefficient, exponent, sourceText }: {
    coefficient: number; exponent: number; sourceText: string;
  }) => [coefficient, exponent, sourceText]), [
    [1, 3, "10³"], [1, -4, "10⁻⁴"], [3.2, 5, "3.2 × 10⁵"], [3.2, 5, "٣٫٢ × 10⁵"],
  ]);
  assert.equal(invalidReviewedText(reference), false);
  assert.equal(invalidReviewedText("علامة \u200C"), true);
  assert.equal(invalidReviewedText("س\u200Cس"), false);
});

const sample = (page: number, text: string, problematic = false): AuditedPage => ({
  pdfPage: page, printedPage: page, rawText: "\u202b" + text + "\u202c", normalizedText: text, reviewedText: null,
  normalizationVersion: "fixture-v1", normalizedTextHash: sourceHash(text),
  extractionStatus: problematic ? "NEEDS_REVIEW" : "AUTO_NORMALIZED", reviewStatus: "UNREVIEWED",
  issues: [], remainingCharacterIssues: [], reviewFlags: [], hasFigures: false, visualReferences: [],
});
const lesson: PilotLesson = { id: "example", unitId: "unit", titleAr: "الدرس", status: "AUTO_EXTRACTED",
  startPdfPage: 1, endPdfPage: 2, startPrintedPage: 1, endPrintedPage: 2, confidence: "HIGH", needsReview: true };

test("lesson approval requires every page, a current text/review hash and explicit boundary approval", () => {
  const raw = [sample(1, "مدرّسة"), sample(2, "� H₂O", true)];
  const batch = applyPageDecision(raw, [1, 2], { action: "batch-clean", reviewer: "fixture" });
  assert.deepEqual(batch.map(pageApproved), [true, false]);
  assert.equal(batch[0].rawText, raw[0].rawText);
  assert.equal(effectivePageText(batch[1]), raw[1].normalizedText);
  assert.throws(() => applyPageDecision(batch, [2], { action: "approve", reviewer: "fixture" }));
  const reviewed = applyPageDecision(batch, [2], { action: "approve", reviewedText: "ماء H₂O",
    visualDependency: true, note: "Verified glyph", reviewer: "fixture" });
  assert.deepEqual(reviewed.map(pageApproved), [true, true]);
  assert.equal(effectivePageText(reviewed[1]), "ماء H₂O");
  assert.equal(lessonApproval(lesson, reviewed).status, "UNREVIEWED");
  const boundary = { status: "HUMAN_REVIEWED", reviewer: "fixture", reviewedAt: "2026-11-25", titleApproved: true, boundaryApproved: true, ...textProvenance(reviewed) };
  assert.equal(lessonApproval(lesson, reviewed, boundary).status, "HUMAN_REVIEWED");
  assert.equal(lessonApproval(lesson, reviewed, boundary).visualDependency, true);
  assert.equal(lessonApproval(lesson, [reviewed[0], { ...reviewed[1], normalizedTextHash: "different" }], boundary).status, "UNREVIEWED");
  const edit = applyPageDecision(reviewed, [2], { action: "approve", reviewedText: "ماء H₂O", note: "Rechecked glyph", reviewer: "fixture" });
  assert.equal(lessonApproval(lesson, edit, boundary).status, "UNREVIEWED");
  const block = applyPageDecision(reviewed, [2], { action: "block", note: "check original fraction", reviewer: "fixture" });
  assert.equal(lessonApproval(lesson, block, boundary).textStatus, "BLOCKED");
});

test("repairs are coordinate-pinned drafts and never substitute for page and formula approval", () => {
  const p = { ...sample(1, "حرف � H 2O", true), reviewFlags: ["MATH_EXTRACTION_REVIEW_REQUIRED"], visualReferences: [{}] };
  const candidate = { pdfPage: 1, start: 4, original: "� H 2O", replacement: "م H₂O",
    normalizedTextHash: p.normalizedTextHash, checkedAt: "2026-11-25", reason: "PDF", issueType: "SUBSCRIPT_LOST" };
  const draft = repairDraft(p, [candidate]);
  assert.equal(draft, "حرف م H₂O");
  assert.equal(effectivePageText(p), p.normalizedText);
  assert.throws(() => repairDraft(p, [{ ...candidate, start: 0 }]));
  const action = { action: "approve", reviewedText: draft, reviewer: "fixture", note: "Checked the PDF" };
  assert.throws(() => applyPageDecision([p], [1], action));
  const [approved] = applyPageDecision([p], [1], { ...action, notationVerified: true, visualContextResolved: true });
  assert.equal(approved.reviewedTextHash, sourceHash(draft));
  assert.equal(pageApproved(approved), true);
  assert.equal(pageApproved({ ...approved, reviewedText: "tampered" }), false);
  assert.equal(pageApproved({ ...approved, notationVerified: false }), false);
});
