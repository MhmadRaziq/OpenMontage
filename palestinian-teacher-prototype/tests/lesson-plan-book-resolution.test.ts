import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";

import { booksHttp, resolveAssignmentBookEdition } from "../server/curriculum/books.ts";
import { resolveTextbookSource } from "../server/curriculum/textbook-source.ts";
import { makeTextbookRepository, worksheetTextbookRepository } from "../server/curriculum/textbook.ts";
import { defaultLimits, resolveVisualGrounding } from "../server/curriculum/visual-pilot.ts";
import { defaultOpenAIModels, openAIResponses } from "../server/openai-responses.ts";
import { nvidiaGenerationModel } from "../server/nvidia-model.ts";
import { migrateProfileDb, seedProfiles } from "../server/local/profile-db.ts";
import { visualDbPath } from "../server/local/visual-artifacts.ts";
import { defaultConfig } from "../src/lib/generation.ts";
import { GenerationError, resolveLiveDocumentType } from "../src/lib/generation-contract.ts";

/**
 * Regression coverage for the real Lesson Plan book/book-edition resolution
 * failure (`{"error":"book_unavailable"}`). The route must resolve the selected
 * assignment to its canonical book edition and fail closed on a broken mapping:
 * no first-match fallback, no substitution of another edition, and no worksheet
 * regression.
 */

const assignmentId = "official-375efc827963afb6f9";
const bookEditionId = "ps-edition-af90ad4f440bab1d9789";
const otherEditionId = "ps-edition-c7c61c84958a9f0b9570";
const lessonId = "lesson-01-01";
const catalog = JSON.parse(readFileSync("curriculum-final/TEACHER-LIBRARY-TREE.json", "utf8")) as {
  assignments: Record<string, { bookEditionId: string }>;
};

const lessonPlanPayload = () => ({
  task: "lesson_plan",
  documentType: "lesson_plan",
  selection: { gradeId: "grade-08", subjectId: "science", semester: 1, unitId: "unit-01", lessonId, assignmentId },
  config: defaultConfig("lesson_plan", lessonId),
});
const worksheetPayload = () => ({
  task: "worksheet",
  selection: { gradeId: "grade-08", subjectId: "science", semester: 1, unitId: "unit-01", lessonId, assignmentId },
  config: defaultConfig("worksheet", lessonId),
});

test("a valid Lesson Plan selection resolves its canonical assignment, book edition and lesson", () => {
  const mapping = resolveAssignmentBookEdition(catalog.assignments, assignmentId);
  assert.deepEqual(mapping, { assignmentId, bookEditionId });

  const repository = worksheetTextbookRepository({ ...mapping, lessonId });
  assert.equal(repository.source.assignmentId, assignmentId);
  assert.equal(repository.source.bookEditionId, bookEditionId);
  assert.equal(repository.getLessonReviewReadiness(lessonId).lessonGroundingReady, true);

  const lesson = repository.getLessonSource(lessonId);
  assert.deepEqual(lesson.pages.map((page) => page.page), [8, 9, 10, 11, 12, 13, 14]);

  const grounding = resolveVisualGrounding(lessonPlanPayload(), true, repository);
  assert.equal(grounding.provenance.assignmentId, assignmentId);
  assert.equal(grounding.provenance.bookEditionId, bookEditionId);
  assert.equal(grounding.provenance.pdfSha256, repository.source.fileSha256);
  assert.deepEqual(grounding.provenance.lessonIds, [lessonId]);
  assert.deepEqual(grounding.provenance.physicalPages, [8, 9, 10, 11, 12, 13, 14]);
  assert.equal(grounding.context.task, "lesson_plan");
});

test("a broken assignment mapping fails closed instead of selecting another book", () => {
  const cases: [Record<string, { bookEditionId?: string } | undefined>, string][] = [
    [catalog.assignments, "official-does-not-exist"],
    [{}, "official-missing"],
    [{ "official-without-edition": {} }, "official-without-edition"],
  ];
  for (const [assignments, id] of cases) {
    assert.throws(
      () => resolveAssignmentBookEdition(assignments, id),
      (error: unknown) => error instanceof GenerationError && error.code === "source_missing",
      id,
    );
  }
});

test("a mismatched book edition is rejected, never silently replaced", () => {
  assert.notEqual(otherEditionId, bookEditionId);
  assert.throws(
    () => resolveTextbookSource({ assignmentId, bookEditionId: otherEditionId, lessonId }),
    (error: unknown) => error instanceof GenerationError && error.code === "source_missing",
  );
  assert.throws(
    () => makeTextbookRepository({ assignmentId, bookEditionId: otherEditionId, lessonId }),
    (error: unknown) => error instanceof GenerationError && error.code === "source_missing",
  );
});

test("Worksheet resolution keeps the same canonical edition as Lesson Plan", () => {
  const mapping = resolveAssignmentBookEdition(catalog.assignments, assignmentId);
  const worksheetRepository = worksheetTextbookRepository({ ...mapping, lessonId });
  const genericRepository = makeTextbookRepository({ ...mapping, lessonId });
  for (const field of ["assignmentId", "bookEditionId", "fileSha256", "officialUrl", "physicalFile", "pageCount", "rights"] as const)
    assert.equal(worksheetRepository.source[field], genericRepository.source[field], field);
  assert.equal(worksheetRepository.source.bookEditionId, bookEditionId);
  assert.deepEqual(worksheetRepository.getLessonSource(lessonId).pages.map((page) => page.page),
    genericRepository.getLessonSource(lessonId).pages.map((page) => page.page));
});

function harness(t: { after: (run: () => void) => void }) {  const dir = mkdtempSync(join(tmpdir(), "lesson-plan-book-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const profileDb = join(dir, "profiles.sqlite3");
  migrateProfileDb(profileDb); seedProfiles(profileDb);
  const ppm = join(dir, "blank.ppm"), image = join(dir, "blank.webp");
  writeFileSync(ppm, Buffer.concat([Buffer.from("P6\n64 64\n255\n"), Buffer.alloc(64 * 64 * 3, 255)]));
  execFileSync("cwebp", ["-quiet", ppm, "-o", image]);
  const bytes = readFileSync(image);
  const calls: { name: string; model: string }[] = [];
  const adapter = openAIResponses("fixture", async (_url, init) => {
    const bodyText = typeof init?.body === "string" ? init.body : String(init?.body ?? "");
    const body = JSON.parse(bodyText);
    calls.push({ name: body.text.format.name as string, model: body.model });
    throw new GenerationError("NETWORK_ERROR");
  }, { path: visualDbPath(profileDb), limitMicroUsd: 5_000_000 });
  const models = { ...defaultOpenAIModels, generation: nvidiaGenerationModel, fallback: nvidiaGenerationModel };
  const options = { usageControl: true, usageConfig: { trialLimit: 3, monthlyLimit: 4, costCeiling: 5_000_000, overrideIds: [] },
    profileDb,
    visual: { cachedOpenAI: { models, adapter }, allowUnreviewed: true, authorizedExternalUse: true, limits: defaultLimits },
    renderPage: async (_pdf: string, page: number, folder: string) => { const path = join(folder, `${page}.webp`); writeFileSync(path, bytes); return path; },
  };
  async function post(body: unknown, token = randomUUID()) {
    const req = Object.assign(Readable.from([JSON.stringify(body)]), { url: "/api/grounding/generate", method: "POST",
      socket: { remoteAddress: "127.0.0.1" },
      headers: { host: "127.0.0.1", origin: "http://127.0.0.1", "content-type": "application/json", "x-generation-request-id": token } }) as unknown as IncomingMessage;
    let status = 0, result: Record<string, unknown> = {};
    const res = { writeHead(code: number) { status = code; }, end(value: string) { result = JSON.parse(value); } } as unknown as ServerResponse;
    await booksHttp(req, res, () => assert.fail("unhandled"), async () => ({ id: "local-teacher-1", local: true, teachingPairs: ["grade-08/science"] }), options as any);
    return { status, result };
  }
  return { profileDb, calls, post, options };
}

test("the real Lesson Plan route resolves the book and continues to grounding-pack resolution", async (t) => {
  const h = harness(t);
  const prefix = "[book-resolution]";
  const warnings: string[] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => { if (args[0] === prefix) warnings.push(String(args[1] ?? "")); };
  t.after(() => { console.warn = original; });

  const plan = await h.post(lessonPlanPayload());
  console.warn = original;

  // The request must NOT fail at book resolution. It continues and stops only at
  // the (expected) missing cached grounding pack in a fresh profile database.
  assert.equal(plan.result.error, "cached_grounding_pack_missing", JSON.stringify(plan.result));
  assert.notEqual(plan.result.error, "book_unavailable");
  assert.equal(plan.status, 422);

  const trace = warnings.map((line) => JSON.parse(line) as Record<string, unknown>);
  const resolved = trace.find((entry) => entry.stage === "generation_grounding_resolved");
  assert.ok(resolved, `missing grounding trace: ${JSON.stringify(trace)}`);
  assert.equal(resolved.assignmentId, assignmentId);
  assert.equal(resolved.bookEditionId, bookEditionId);
  assert.equal(resolved.lessonId, lessonId);
  const packsReady = trace.find((entry) => entry.stage === "generation_document_type_resolved");
  assert.ok(packsReady, `missing document-type trace: ${JSON.stringify(trace)}`);
  assert.equal(packsReady.documentType, "lesson_plan");
  // Book resolution succeeded, so no provider call is attempted with a broken source.
  assert.equal(h.calls.length, 0);
});

test("a request for an assignment outside the teacher catalog returns book_unavailable and never generates", async (t) => {
  const h = harness(t);
  const payload = lessonPlanPayload();
  payload.selection.assignmentId = "official-not-in-catalog";
  const failed = await h.post(payload);
  assert.equal(failed.status, 404);
  assert.equal(failed.result.error, "book_unavailable");
  assert.equal(h.calls.length, 0);
});

test("a browser Lesson Plan payload without documentType still resolves the book and continues", async (t) => {
  // The wizard serializes `task: "lesson_plan"` without a redundant documentType.
  assert.equal(resolveLiveDocumentType({ task: "lesson_plan" }), "lesson_plan");
  // An explicit documentType always wins, and a bare exam stays ambiguous.
  assert.equal(resolveLiveDocumentType({ task: "lesson_plan", documentType: "worksheet" }), "worksheet");
  assert.equal(resolveLiveDocumentType({ task: "exam" }), undefined);

  const h = harness(t);
  const payload = lessonPlanPayload() as Record<string, unknown>;
  delete payload.documentType;
  const plan = await h.post(payload);
  assert.notEqual(plan.result.error, "book_unavailable", JSON.stringify(plan.result));
  assert.notEqual(plan.result.error, "unsupported_document_type", JSON.stringify(plan.result));
  assert.equal(plan.result.error, "cached_grounding_pack_missing", JSON.stringify(plan.result));
  assert.equal(plan.status, 422);
});

test("the real Worksheet route keeps its existing book resolution", async (t) => {  const h = harness(t);
  const prefix = "[book-resolution]";
  const warnings: string[] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => { if (args[0] === prefix) warnings.push(String(args[1] ?? "")); };
  t.after(() => { console.warn = original; });

  const worksheet = await h.post(worksheetPayload());
  console.warn = original;

  assert.equal(worksheet.result.error, "cached_grounding_pack_missing", JSON.stringify(worksheet.result));
  const trace = warnings.map((line) => JSON.parse(line) as Record<string, unknown>);
  const resolved = trace.find((entry) => entry.stage === "generation_grounding_resolved");
  assert.ok(resolved, `missing grounding trace: ${JSON.stringify(trace)}`);
  assert.equal(resolved.assignmentId, assignmentId);
  assert.equal(resolved.bookEditionId, bookEditionId);
  assert.equal(resolved.lessonId, lessonId);
});
