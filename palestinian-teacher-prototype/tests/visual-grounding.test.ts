import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";
import { booksHttp } from "../server/curriculum/books.ts";
import { textbookRepository } from "../server/curriculum/textbook.ts";
import { defaultLimits, generateVisualArtifact, planVisualBatches, renderVisualPage,
  resolveVisualGrounding, validateCitedDocument, visualPilotSettings, type VisualPilotSettings } from "../server/curriculum/visual-pilot.ts";
import { visualArtifactStore, visualDbPath } from "../server/local/visual-artifacts.ts";
import { realVisualProvider, type VisualModelInput } from "../server/visual-provider.ts";
import { GenerationError } from "../src/lib/generation-contract.ts";
import { defaultConfig } from "../src/lib/generation.ts";
import type { Task } from "../src/types.ts";
import { mockAIProvider, mockVisualDocument } from "./fixtures/visual-provider.ts";

const assignmentId = "official-375efc827963afb6f9";
const bookEditionId = "ps-edition-af90ad4f440bab1d9789";
const microscope = "lesson-01-01";
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const installed = existsSync("curriculum-data/catalog/lesson-spans/" + bookEditionId + "/reviewed/pages.jsonl");
const skip = installed ? false : "Private pilot curriculum is not installed";
function request(task: Task, lessonIds = [microscope], unitId = "unit-01") {
  return { task, selection: { assignmentId, gradeId: "grade-08", subjectId: "science", semester: 1,
    unitId, lessonId: lessonIds[0] }, config: { ...defaultConfig(task, lessonIds[0]), lessonIds } };
}
const renderStub = async (_pdf: string, number: number, folder: string) => join(folder, `page-${number}.webp`);

test("paid visual mode explicitly requires local dev, a real provider selection and non-fixture run", () => {
  const env = { AI_PROVIDER: "real", ALLOW_VISUAL_AI_GROUNDING: "true", OPENAI_API_KEY: "unused-test-placeholder" };
  assert.equal(visualPilotSettings({}, true, false), undefined);
  assert.equal(visualPilotSettings(env, false, false), undefined);
  assert.equal(visualPilotSettings(env, true, true), undefined);
  assert.equal(visualPilotSettings({ ...env, E2E_MOCK_ONLY: "1" }, true, false), undefined);
  assert.equal(visualPilotSettings(env, true, false)?.authorizedExternalUse, false);
  assert.equal(visualPilotSettings({ ...env, OPENAI_API_KEY: "" }, true, false)?.provider, undefined);
});

test("three exact source payloads, missing text fallback, unit isolation and large exam splitting", { skip }, () => {
  const repo = textbookRepository();
  const a = resolveVisualGrounding({ ...request("worksheet"), pages: [44, 108] }, true, repo);
  const b = resolveVisualGrounding(request("exam", [microscope, "lesson-02-01"]), true, repo);
  const c = resolveVisualGrounding(request("lesson_plan", ["lesson-04-03"], "unit-04"), true, repo);
  assert.deepEqual(a.provenance.physicalPages, range(8, 14));
  assert.deepEqual(b.provenance.physicalPages, [...range(8, 14), ...range(50, 52)]);
  assert.deepEqual(c.provenance.physicalPages, range(96, 100));
  assert.equal(a.pages[0].printedPage, 4);
  assert.equal(a.pages[0].pdfSha256, repo.source.fileSha256);
  assert.equal(a.pages[0].bookEditionId, bookEditionId);
  if (!repo.activeSources().length) assert.throws(() => resolveVisualGrounding(request("worksheet"), false, repo), /source_unreviewed/);
  assert.throws(() => resolveVisualGrounding(request("worksheet", [microscope], "unit-02"), true, repo));
  assert.throws(() => resolveVisualGrounding(request("exam", [microscope, "rational-0"]), true, repo));
  const rest = repo.audited.map((page) => ({ ...page, reviewStatus: "REVIEW_REQUIRED_AGAIN" as const, normalizedTextHash: "test-fallback" }));
  const visualOnly = resolveVisualGrounding(request("worksheet"), true, { ...repo, audited: rest });
  assert.equal(visualOnly.provenance.groundingMode, "VISUAL_ONLY");
  assert.ok(visualOnly.pages.every((page) => !page.text));
  const index = repo.audited.findIndex((page) => page.pdfPage === 8);
  const reconstructed = resolveVisualGrounding(request("worksheet"), true, {
    ...repo, audited: repo.audited.map((page, i) => i === index ? { ...page, reviewStatus: "REVIEW_REQUIRED_AGAIN" } : page),
  });
  assert.equal(reconstructed.provenance.groundingMode, "RECONSTRUCTED_TEXT_PLUS_VISUAL");
  assert.ok(reconstructed.pages[0].text);
  const whole = resolveVisualGrounding(request("exam", range(1, 4).map((id) => "lesson-01-0" + id)), true, repo);
  assert.deepEqual(whole.provenance.physicalPages, range(8, 43));
  const batches = planVisualBatches(whole, { pages: 16, images: 16, chars: 100000 });
  assert.ok(batches.length > 1);
  assert.deepEqual(batches.flatMap((batch) => batch.pages.map((page) => page.physicalPage)), range(8, 43));
  assert.equal(batches.reduce((sum, batch) => sum + batch.request.config.target, 0), whole.context.config.target);
  assert.throws(() => planVisualBatches(a, { ...defaultLimits, pages: 1 }), /source_too_large/);
});

test("page rendering, single schema repair, exact citations and immutable SQLite provenance", { skip }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "visual-pilot-test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const repo = textbookRepository();
  const imagePath = await renderVisualPage(repo.pdf, 8, folder);
  const bytes = readFileSync(imagePath);
  assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
  assert.ok(bytes.length > 10000);
  const input = resolveVisualGrounding(request("worksheet"), true, repo);
  const repairs: boolean[] = [];
  const provider = mockAIProvider(async (wire, repair) => {
    repairs.push(repair);
    const document = mockVisualDocument(wire);
    if (!repair && "questions" in document) document.questions![0].sourcePages = [44];
    return document;
  });
  const cache = join(folder, "cache");
  const stats: import("../server/curriculum/visual-pilot.ts").VisualRunStats = {};
  const artifact = await generateVisualArtifact(input, provider, defaultLimits, () => {}, repo, { cache, render: renderStub, stats });
  assert.equal(stats.initialSchema, "fail");
  assert.equal(stats.repair, "passed");
  assert.ok(Number.isFinite(stats.renderMs));
  assert.deepEqual(repairs, [false, true]);
  assert.deepEqual(readdirSync(cache), []);
  assert.equal(artifact.questions[0].expression, "CO₂ → H₂O");
  assert.equal(artifact.questions[0].requiresVisualContext, true);
  assert.equal(artifact.questions[0].sources?.[0].page, 8);
  const invalid: boolean[] = [];
  await assert.rejects(() => generateVisualArtifact(input, mockAIProvider(async (_wire, repair) => {
    invalid.push(repair); return "bad JSON";
  }), defaultLimits, () => {}, repo, { cache, render: renderStub }), /invalid_output/);
  assert.deepEqual(invalid, [false, true]);

  const provenance = artifact.generationMeta!.visualGrounding!;
  const store = visualArtifactStore(join(folder, "drafts.sqlite3"));
  store.record({ requestId: provenance.requestId, teacherId: "teacher-a", task: artifact.type, bookEditionId,
    lessonIds: provenance.lessonIds, pageCount: 7, groundingMode: provenance.groundingMode, requestedAt: artifact.createdAt,
    provider: "mock", model: provider.model, durationMs: 4, status: "completed", modelCalls: 2 }, artifact);
  assert.deepEqual(store.list("teacher-b"), []);
  assert.equal(store.update("teacher-b", artifact.id, { ...artifact, title: "wrong owner" }), undefined);
  const changed = store.update("teacher-a", artifact.id, { ...artifact, title: "معدل", curriculumSnapshot: null,
    questions: artifact.questions.map((q) => ({ ...q, sources: [{ page: 44 }] })), generationMeta: null })!;
  assert.equal(changed.title, "معدل");
  assert.equal(changed.questions[0].sources?.[0].page, 8);
  assert.deepEqual(changed.generationMeta?.visualGrounding, JSON.parse(JSON.stringify(provenance)));
  assert.deepEqual(changed.curriculumSnapshot, JSON.parse(JSON.stringify(artifact.curriculumSnapshot)));
});

test("vision adapter sends only selected page data as image parts and never embeds the server key in the body", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "visual-wire-test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = new URL("./fixtures/visual-provider.ts", import.meta.url).pathname;
  const raw = { title: "اختبار", instructions: "مثال" };
  const input: VisualModelInput = {
    request: { task: "worksheet", selection: { gradeId: "grade-08", subjectId: "science", semesterId: "1",
      unitId: "unit-01", lessonId: microscope }, config: defaultConfig("worksheet", microscope) },
    lessons: [{ id: microscope, title: "المجاهر", pages: [8] }],
    pages: [{ physicalPage: 8, printedPage: 4, bookEditionId, pdfSha256: "sha", textSource: "NONE", imagePath: file }],
  };
  const key = "test-only-placeholder";
  const provider = realVisualProvider(key, "test-model", async (_url, init) => {
    assert.equal((init?.headers as Record<string, string>).Authorization, "Bearer " + key);
    const body = JSON.parse(String(init?.body));
    assert.equal(body.store, false);
    assert.doesNotMatch(String(init?.body), new RegExp(key));
    assert.equal(body.input[0].content.filter((part: {type: string}) => part.type === "input_image").length, 1);
    assert.match(body.input[0].content[2].image_url, /^data:image\/webp;base64,/);
    assert.doesNotMatch(String(init?.body), /imagePath/);
    return Response.json({ status: "completed", usage: { input_tokens: 5, output_tokens: 3 }, output: [{ content: [{ type: "output_text", text: JSON.stringify(raw) }] }] });
  });
  assert.deepEqual(await provider.generate(input, false, (usage) => assert.equal(usage.inputTokens, 5)), raw);
  assert.throws(() => validateCitedDocument(raw, input), /invalid_output/);
});

test("teacher gateway fails closed for cross-teacher, wrong origin, absent key and missing rights", { skip }, async (t) => {
  const payload = request("worksheet");
  const folder = mkdtempSync(join(tmpdir(), "visual-gateway-test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  let calls = 0;
  const provider = mockAIProvider(async () => { calls++; throw Error("unexpected"); });
  const visual = { provider, allowUnreviewed: true, authorizedExternalUse: true, limits: defaultLimits };
  async function post(grade: string, settings: VisualPilotSettings = visual, origin = "http://127.0.0.1", options = payload) {
    let status = 0;
    let body: unknown;
    const req = Object.assign(Readable.from([JSON.stringify(options)]), {
      url: "/api/grounding/generate", method: "POST", socket: { remoteAddress: "127.0.0.1" },
      headers: { host: "127.0.0.1", origin, "content-type": "application/json" },
    }) as unknown as IncomingMessage;
    const res = { writeHead(code: number) { status = code; }, end(text: string) { body = JSON.parse(text); } } as unknown as ServerResponse;
    await booksHttp(req, res, () => assert.fail("Unhandled gateway"), async () => ({
      id: "local-fixture", local: true, teachingPairs: [grade + "/science"],
    }), { visual: settings, profileDb: join(folder, "profiles.sqlite3") });
    return { status, body };
  }
  assert.equal((await post("grade-07")).status, 404);
  assert.equal((await post("grade-08", visual, "http://unrelated.test")).status, 403);
  assert.equal((await post("grade-08", { ...visual, authorizedExternalUse: false })).status, 403);
  const local = await post("grade-08", { ...visual, authorizedExternalUse: false, provider: {
    ...provider, name: "ollama", health: async () => { throw new GenerationError("ollama_unreachable"); },
  } });
  assert.equal(local.status, 503);
  assert.deepEqual(local.body, { error: "ollama_unreachable" });
  assert.equal(calls, 0);
  assert.match(visualDbPath(), /\.artifacts\.sqlite3$/);
  assert.equal((await post("grade-08", { ...visual, provider: undefined })).status, 503);
});

test("mock provider completes the selected-lessons exam and plan with exact marks and timing", { skip }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "visual-pilot-mix-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const repo = textbookRepository();
  const made: number[][] = [];
  const provider = mockAIProvider(async (input) => {
    made.push(input.pages.map((page) => page.physicalPage));
    return mockVisualDocument(input);
  });
  const options = { cache: folder, render: renderStub };
  const selected = resolveVisualGrounding(request("exam", [microscope, "lesson-02-01"]), true, repo);
  const exam = await generateVisualArtifact(selected, provider, defaultLimits, () => {}, repo, options);
  assert.equal(exam.questions.reduce((sum, q) => sum + q.marks, 0), selected.context.config.target);
  assert.deepEqual(new Set(exam.questions.map((q) => q.sourceLessonId)), new Set([microscope, "lesson-02-01"]));
  const scope = resolveVisualGrounding(request("lesson_plan", ["lesson-04-03"], "unit-04"), true, repo);
  const plan = await generateVisualArtifact(scope, provider, defaultLimits, () => {}, repo, options);
  assert.equal(plan.sections.reduce((sum, section) => sum + (section.minutes ?? 0), 0), scope.context.config.duration);
  assert.ok(plan.sections.every((section) => section.sources?.[0].page === 96));
  assert.deepEqual(made, [[...range(8, 14), ...range(50, 52)], range(96, 100)]);
  await assert.rejects(() => generateVisualArtifact(scope, mockAIProvider(async () => ({
    insufficientSource: true,
  })), defaultLimits, () => {}, repo, options), /insufficient_source/);
});
