import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { textbookRepository } from "../server/curriculum/textbook.ts";

const edition = "ps-edition-af90ad4f440bab1d9789";
const local = existsSync(`curriculum-data/catalog/lesson-spans/${edition}/lesson-source/lesson-01-01.grounding-source.json`);

test("lesson-scoped Nuqta readiness validates only the approved lesson and leaves pilot activation closed", { skip: !local }, () => {
  const repo = textbookRepository();
  const ready = repo.getLessonGroundingReadiness("lesson-01-01");
  assert.equal(repo.getLessonReviewReadiness("lesson-01-01").lessonGroundingReady, true);
  // Disposable Terra inputs may have been cleaned after pack persistence.
  if (!existsSync(".ai-cache/nuqta-grounding-source/bundle.json")) {
    assert.equal(ready.lessonGroundingReady, false);
    assert.equal(repo.activationReady(), false);
    assert.equal(repo.activeSources().length, 0);
    return;
  }
  assert.equal(ready.lessonGroundingReady, true);
  if (!ready.lessonGroundingReady) return;
  assert.deepEqual(ready.providerSource.physicalPages, [8, 9, 10, 11, 12, 13, 14]);
  assert.equal(ready.providerSource.authority, "rendered_pdf_page");
  assert.equal(ready.providerSource.ocr.engine, "nuqta");
  assert.equal(ready.providerSource.ocr.mode, "markdown");
  assert.equal(ready.providerSource.ocr.role, "supporting_only");
  assert.equal(ready.providerSource.ocr.transcriptionCount, 7);
  assert.equal(ready.providerSource.providerImages.profile, "balanced-1536");
  assert.equal(ready.providerSource.providerImages.imageCount, 7);
  assert.equal(ready.providerSource.estimatedInputTokens, 42954);
  assert.equal(ready.providerSource.rightsStatus, "unverified_for_commercial_ai_use");

  const next = repo.getLessonGroundingReadiness("lesson-01-02");
  assert.equal(next.lessonGroundingReady, false);
  assert.equal(next.reason, "lesson/page human review incomplete");

  assert.equal(repo.activationReady(), false);
  assert.equal(repo.activeSources().length, 0);
});
