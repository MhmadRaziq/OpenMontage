import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { defaultConfig } from "../src/lib/generation.ts";
import { generateCachedOpenAI } from "../server/curriculum/cached-openai.ts";
import { defaultLimits } from "../server/curriculum/visual-pilot.ts";
import { packVersion } from "../server/curriculum/grounding-pack.ts";
import { openAIPilotStore } from "../server/local/openai-ledger.ts";
import { defaultOpenAIModels, type ResponsesAdapter } from "../server/openai-responses.ts";
import { syntheticGrounding } from "./fixtures/synthetic-success.ts";

const pages = [8, 9, 10, 11, 12, 13, 14];
function scopeForTest() {
  const scope = syntheticGrounding();
  const config = defaultConfig("worksheet", "synthetic-lesson");
  config.target = 13;
  config.instructions = "ورقة عمل تجريبية";
  scope.context.config = config;
  scope.context.input.config = config;
  return scope;
}
function packForTest() {
  const scope = scopeForTest();
  const lesson = scope.lessons[0]!;
  return { key: "pinned-test-pack", assignmentId: scope.provenance.assignmentId,
    bookEditionId: scope.provenance.bookEditionId, pdfSha256: scope.provenance.pdfSha256,
    unitId: lesson.id === "synthetic-lesson" ? "synthetic-unit" : "", lessonId: lesson.id,
    physicalPages: pages, printedPages: pages.map((page) => page - 4), lessonTitle: lesson.title,
    schemaVersion: packVersion.schema, promptVersion: packVersion.prompt, provider: "openai" as const,
    model: defaultOpenAIModels.grounding, groundingMode: "VISUAL_ONLY", generatedAt: new Date(0).toISOString(),
    concepts: ["concept", "concept-2", "concept-3"].map((id) => ({ id, label: "مفهوم تجريبي", explanation: "وصف تجريبي", sourcePages: pages })),
    facts: [], definitions: [], relationships: [], scientificNotation: [], tables: [], figures: [],
    learningObjectivesSuggested: [], questionOpportunities: [] };
}
function worksheetWire() {
  const prompts = [
    "ما المفهوم التجريبي الذي تعرضه الصفحة الأولى؟",
    "اختر العبارة المرتبطة بالشرح العلمي في الدرس.",
    "أي وصف يوافق الفكرة الواردة في هذا الموضع؟",
    "حدد المعنى الذي تؤيده المعلومة المعروضة هنا.",
    "تذكر الصفحة فكرة المفهوم التجريبي ضمن الدرس.",
    "يعرض النص وصفا مرتبطا بموضوع التعلم.",
    "تتضمن المادة شرحا لفكرة علمية محددة.",
    "ما الذي توضحه المعلومة المذكورة في المصدر؟",
    "اكتب الفكرة التي يسندها المحتوى التعليمي.",
    "لخص المعنى الذي يقدمه الدليل في هذا الجزء.",
  ];
  const types = ["mcq", "mcq", "mcq", "mcq", "true_false", "true_false", "true_false", "short", "short", "short"];
  return { title: "ورقة عمل تجريبية", instructions: "أجب عن الأسئلة الآتية.", insufficientSource: false,
    lowConfidence: false, groundingSuspect: false, questions: prompts.map((prompt, index) => {
      const page = pages[index % pages.length]!;
      const concept = ["concept", "concept-2", "concept-3"][index % 3]!;
      const evidence = `synthetic-lesson:concept:${concept}`;
      const type = types[index]!;
      const options = type === "mcq" ? ["المفهوم التجريبي", "الخيار الثاني", "الخيار الثالث", "الخيار الرابع"] : [];
      return { type, lessonId: "synthetic-lesson", prompt, expression: null, options,
        answer: type === "mcq" ? options[0] : type === "true_false" ? (index === 5 ? "خطأ" : "صحيح") : "المفهوم التجريبي",
        marks: type === "short" ? 2 : 1, rubric: type === "short" ? "تمنح العلامتان لإجابة صحيحة." : "علامة واحدة للإجابة الصحيحة.",
        sourcePages: [page], requiresVisualContext: false,
        sourceEvidence: [evidence], answerEvidence: [evidence] };
    }) };
}

async function withPinnedPack(t: test.TestContext, adapter: ResponsesAdapter, response: unknown) {
  const dir = mkdtempSync(join(tmpdir(), "luna-single-worksheet-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dbPath = join(dir, "artifacts.sqlite3");
  const store = openAIPilotStore(dbPath);
  t.after(() => store.close());
  const pack = packForTest();
  const lease = "test-pack-lease";
  assert.equal(store.claim(pack.key, lease), true);
  assert.equal(store.store(pack.key, lease, JSON.stringify(pack)), true);
  const scope = scopeForTest();
  assert.equal(store.read(pack.key)?.status, "VALID");
  assert.equal(store.read(pack.key)?.cache_key, pack.key);
  assert.equal(pack.assignmentId, scope.provenance.assignmentId);
  assert.equal(pack.bookEditionId, scope.provenance.bookEditionId);
  assert.equal(pack.pdfSha256, scope.provenance.pdfSha256);
  assert.equal(pack.lessonTitle, scope.lessons[0]?.title);
  assert.equal(pack.lessonId, scope.lessons[0]?.id);
  assert.equal(pack.unitId, scope.context.lessons.find((lesson) => lesson.id === pack.lessonId)?.unitId);
  assert.equal(pack.provider, "openai");
  assert.equal(pack.model, defaultOpenAIModels.grounding);
  assert.equal(pack.schemaVersion, packVersion.schema);
  assert.equal(pack.promptVersion, packVersion.prompt);
  assert.deepEqual(pack.physicalPages, scope.pages.map((page) => page.physicalPage));
  let renders = 0;
  const artifact = response === undefined ? undefined : await generateCachedOpenAI(scope, "never-read.pdf", defaultLimits,
    defaultOpenAIModels, adapter, store, "test-teacher", {
      cachedPackKeys: { "synthetic-lesson": pack.key }, singleGenerationAttempt: true,
      render: async () => { renders++; throw Error("renderer must not run for pinned cached pack"); },
    });
  return { dir, dbPath, store, pack, scope, artifact, renders };
}

test("single worksheet generation uses only the pinned valid pack and stays draft", async (t) => {
  let calls = 0;
  let observedModel = "";
  let observedImages = false;
  const adapter: ResponsesAdapter = async (call, measured) => {
    calls++;
    observedModel = call.model;
    observedImages = JSON.stringify(call.input).includes("input_image");
    measured({ inputTokens: 1234, cachedInputTokens: 0, outputTokens: 700 }, call.model);
    return worksheetWire();
  };
  const result = await withPinnedPack(t, adapter, true);
  assert.equal(calls, 1);
  assert.equal(observedModel, "gpt-6-luna");
  assert.equal(observedImages, false);
  assert.equal(result.renders, 0);
  assert.equal(result.artifact?.questions.length, 10);
  assert.equal(result.artifact?.questions.reduce((sum, question) => sum + question.marks, 0), 13);
  assert.equal(result.artifact?.questions.filter((question) => question.type === "mcq").length, 4);
  assert.equal(result.artifact?.questions.filter((question) => question.type === "true_false").length, 3);
  assert.equal(result.artifact?.questions.filter((question) => question.type === "short").length, 3);
  assert.equal(result.artifact?.generationMeta?.artifactState, "DRAFT");
  assert.equal(result.artifact?.generationMeta?.reviewStatus, "HUMAN_REVIEW_REQUIRED");
  assert.equal(result.artifact?.generationMeta?.coveragePages, undefined);
  assert.ok(result.artifact?.questions.every((question) => question.sourceEvidence?.length && question.answerEvidence?.length));
});

test("single worksheet generation does not repair or fall back after local validation failure", async (t) => {
  let calls = 0;
  const adapter: ResponsesAdapter = async (_call, measured) => {
    calls++;
    measured({ inputTokens: 1000, cachedInputTokens: 0, outputTokens: 20 }, "gpt-6-luna");
    return { invalid: true };
  };
  const dir = mkdtempSync(join(tmpdir(), "luna-single-no-retry-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dbPath = join(dir, "artifacts.sqlite3");
  const store = openAIPilotStore(dbPath);
  t.after(() => store.close());
  const pack = packForTest();
  assert.equal(store.claim(pack.key, "lease"), true);
  assert.equal(store.store(pack.key, "lease", JSON.stringify(pack)), true);
  const scope = scopeForTest();
  await assert.rejects(() => generateCachedOpenAI(scope, "unused.pdf", defaultLimits, defaultOpenAIModels, adapter, store,
    "test-teacher", { cachedPackKeys: { "synthetic-lesson": pack.key }, singleGenerationAttempt: true }));
  assert.equal(calls, 1);
  const operations = store.events("test-teacher", scope.provenance.requestId).map((event) => event.operation);
  assert.equal(operations.filter((operation) => operation === "generate").length, 1);
  assert.equal(operations.includes("repair"), false);
  assert.equal(operations.includes("fallback"), false);
  assert.equal(operations.includes("ground"), false);
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try { assert.equal(Number(db.prepare("SELECT COUNT(*) AS n FROM pilot_budget_reservations").get()?.n), 0); }
  finally { db.close(); }
});

for (const kind of ["unknown", "other-lesson", "duplicate", "page", "valid", "empty", "excessive"] as const) test(`evidence diagnostics retain ${kind} response before validation`, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "evidence-diagnostic-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "test.sqlite3");
  const store = openAIPilotStore(path);
  t.after(() => store.close());
  const pack = packForTest();
  const other = { ...pack, key: "other", lessonId: "other-lesson", unitId: "other-unit" };
  const scope = scopeForTest();
  if (kind === "other-lesson") {
    scope.lessons.push({ id: other.lessonId, title: other.lessonTitle, pages });
    scope.context.lessons.push({ ...scope.context.lessons[0]!, id: other.lessonId, unitId: other.unitId });
    scope.context.config.lessonIds.push(other.lessonId);
  }
  for (const p of kind === "other-lesson" ? [pack, other] : [pack]) {
    if (kind === "page") p.concepts[0]!.sourcePages = [9];
    store.claim(p.key, "lease"); store.store(p.key, "lease", JSON.stringify(p));
  }
  const raw = worksheetWire();
  const first = raw.questions[0]!;
  if (kind === "unknown") first.sourceEvidence = ["unknown-ref"];
  if (kind === "other-lesson") {
    first.sourceEvidence = ["other-lesson:concept:concept"];
    const last = raw.questions.at(-1)!;
    last.lessonId = "other-lesson";
    last.sourceEvidence = ["other-lesson:concept:concept"];
    last.answerEvidence = ["other-lesson:concept:concept"];
  }
  if (kind === "duplicate") first.sourceEvidence.push(first.sourceEvidence[0]!);
  if (kind === "empty") first.sourceEvidence = [];
  if (kind === "excessive") first.sourceEvidence = Array.from({length:13}, (_, i) => "unknown-" + i);
  const db = new DatabaseSync(path, { readOnly: true });
  t.after(() => db.close());
  const originalValidation = store.responseValidation;
  let retainedBeforeValidation = false;
  store.responseValidation = (id, state, diagnostic) => {
    const row = db.prepare("SELECT validation_state,structured_response FROM provider_response_diagnostics WHERE provider_attempt_id=?").get(id);
    retainedBeforeValidation = row?.validation_state === "PROVIDER_RESPONSE_RECEIVED_UNVALIDATED";
    assert.deepEqual(JSON.parse(String(row?.structured_response)), raw);
    originalValidation(id, state, diagnostic);
  };
  const adapter: ResponsesAdapter = async (_, measured) => { measured({ inputTokens: 2, outputTokens: 3 }, "gpt-6-luna", { httpStatus: 200, providerRequestId: "req_test" }); return raw; };
  const run = () => generateCachedOpenAI(scope, "unused", defaultLimits, defaultOpenAIModels, adapter, store, "teacher", {
    singleGenerationAttempt: true, cachedPackKeys: { "synthetic-lesson": pack.key, "other-lesson": other.key },
  });
  if (kind === "valid") await run(); else await assert.rejects(run, /unsupported_evidence/);
  assert.equal(retainedBeforeValidation, true);
  const row = db.prepare("SELECT * FROM provider_response_diagnostics").get()!;
  assert.equal(row.http_status, 200);
  assert.equal(row.provider_request_id, "req_test");
  assert.equal(row.validation_state, kind === "valid" ? "VALIDATION_PASS" : "VALIDATION_FAIL");
  if (kind !== "valid") {
    const diagnostic = JSON.parse(String(row.validation_diagnostic));
    assert.equal(diagnostic.itemIndex, 1);
    assert.equal(diagnostic.validationErrorCode, "unsupported_evidence");
    if (kind === "unknown") assert.deepEqual(diagnostic.unsupportedEvidenceIds, ["unknown-ref"]);
    if (kind === "other-lesson") assert.deepEqual(diagnostic.lessonMismatch, first.sourceEvidence);
    if (kind === "duplicate") assert.deepEqual(diagnostic.duplicateEvidenceIds, [first.sourceEvidence[0]]);
    if (kind === "page") assert.ok(diagnostic.pageSupportMismatch.length);
  }
  // The migration owns the empty table; failed generation still persists no artifact/version.
  assert.equal(db.prepare("SELECT COUNT(*) n FROM visual_artifacts").get()?.n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM document_versions").get()?.n, 0);
});
