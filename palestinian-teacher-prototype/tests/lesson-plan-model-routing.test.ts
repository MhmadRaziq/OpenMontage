import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { booksHttp } from "../server/curriculum/books.ts";
import { defaultLimits, visualPilotSettings, type Grounding } from "../server/curriculum/visual-pilot.ts";
import { visualArtifactStore, visualDbPath } from "../server/local/visual-artifacts.ts";
import { estimatedUsd, openAIPilotStore } from "../server/local/openai-ledger.ts";
import { defaultOpenAIModels, openAIResponses } from "../server/openai-responses.ts";
import { nvidiaGenerationModel } from "../server/nvidia-model.ts";
import { migrateProfileDb, seedProfiles } from "../server/local/profile-db.ts";
import { usageStore } from "../server/usage/store.ts";
import { defaultConfig } from "../src/lib/generation.ts";
import { GenerationError } from "../src/lib/generation-contract.ts";
import { syntheticConfig, syntheticGrounding, syntheticPack, syntheticWorksheet } from "./fixtures/synthetic-success.ts";

test("no document type has a separate generation model routing table", () => {
  // Lesson Plan follows the configured models.generation like every other
  // document type. There is no per-document-type model override module.
  assert.equal(existsSync("server/curriculum/lesson-plan-model.ts"), false);
});

test("central pricing ledger prices known model ids regardless of document type", (t) => {
  const usage = { inputTokens: 10_000, cachedInputTokens: 2_000, outputTokens: 1_000 };
  const cost = estimatedUsd("gpt-6.2-sol", usage);
  assert.equal(cost, 0.0355); // (8000*2.50 + 2000*0.25 + 1000*15) / 1e6
  assert.equal(estimatedUsd("gpt-unknown-sol", usage), undefined);
  const dir = mkdtempSync(join(tmpdir(), "sol-ledger-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = openAIPilotStore(join(dir, "ledger.sqlite3"));
  t.after(() => store.close());
  store.event({ requestId: "sol-request", teacherId: "local-teacher-1", operation: "generate", model: "gpt-6.2-sol",
    task: "worksheet", status: "completed", ...usage });
  const [event] = store.events("local-teacher-1", "sol-request");
  assert.equal(event?.model, "gpt-6.2-sol");
  assert.deepEqual({ input: event?.inputTokens, cached: event?.cachedInputTokens, output: event?.outputTokens },
    { input: 10_000, cached: 2_000, output: 1_000 });
  assert.equal(event?.estimatedCostUsd, 0.0355);
  assert.equal((event as { provider?: string }).provider, "openai");
});

test("visualPilotSettings respects DEFAULT_GENERATION_PROVIDER=nvidia", () => {
  const env = {
    AI_PROVIDER: "openai",
    OPENAI_API_KEY: "fixture",
    ALLOW_EXTERNAL_TEXTBOOK_AI: "true",
    DEFAULT_GENERATION_PROVIDER: "nvidia",
    NVIDIA_API_KEY: "fixture-key",
  };
  const settings = visualPilotSettings(env, true, false);
  assert.ok(settings?.cachedOpenAI?.adapter);
  assert.equal(settings.cachedOpenAI.models.generation, nvidiaGenerationModel);
  assert.equal(settings.cachedOpenAI.models.fallback, nvidiaGenerationModel);
  // Grounding stays on Terra.
  assert.equal(settings.cachedOpenAI.models.grounding, "gpt-6.1-terra");
  // Exams bypass NVIDIA and always generate with OpenAI Luna.
  assert.equal(settings.cachedOpenAI.examModels?.generation, "gpt-6-luna");
  assert.ok(settings.cachedOpenAI.examAdapter);
});

test("visualPilotSettings defaults to OpenAI when DEFAULT_GENERATION_PROVIDER is not set", () => {
  const env = {
    AI_PROVIDER: "openai",
    OPENAI_API_KEY: "fixture",
    ALLOW_EXTERNAL_TEXTBOOK_AI: "true",
  };
  const settings = visualPilotSettings(env, true, false);
  assert.ok(settings?.cachedOpenAI?.adapter);
  assert.equal(settings.cachedOpenAI.models.generation, "gpt-6-luna");
  assert.equal(settings.cachedOpenAI.models.fallback, "gpt-6.1-terra");
});

test("the OpenAI pilot budget ceiling is explicit configuration", () => {
  const env = { AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture", ALLOW_EXTERNAL_TEXTBOOK_AI: "true" };
  assert.ok(visualPilotSettings(env, true, false)?.cachedOpenAI?.adapter);
  assert.ok(visualPilotSettings({ ...env, OPENAI_PILOT_BUDGET_MICROUSD: "5000000" }, true, false)?.cachedOpenAI?.adapter);
  assert.throws(() => visualPilotSettings({ ...env, OPENAI_PILOT_BUDGET_MICROUSD: "0" }, true, false),
    /Invalid OPENAI_PILOT_BUDGET_MICROUSD/);
});

// --- Route-level behavioural proof through the real /api/grounding/generate route ---

function syntheticPlanConfig() {
  const config = defaultConfig("lesson_plan", "synthetic-lesson");
  return { ...config, lessonIds: ["synthetic-lesson"], approach: "تفاعلي" };
}

function syntheticPlanGrounding(): Grounding {
  const grounding = syntheticGrounding() as any;
  const config = syntheticPlanConfig();
  const selection = { ...grounding.context.input.selection, lessonId: "synthetic-lesson" };
  return {
    ...grounding,
    context: { ...grounding.context, task: "lesson_plan", config,
      input: { task: "lesson_plan", documentType: "lesson_plan", selection, config } },
  } as Grounding;
}

const planSection = (type: string, title: string, text: string, minutes: number | null) => ({
  type, title, text, minutes, sourceEvidence: ["synthetic-lesson:concept:c1"], sourcePages: [8], requiresVisualContext: false,
});

function syntheticPlanResponse() {
  return {
    title: "خطة درس تجريبية", instructions: "ابدأ بالتمهيد ثم النشاط العملي واختم بالتقويم.",
    insufficientSource: false, lowConfidence: false, groundingSuspect: false,
    sections: [
      planSection("objectives", "الأهداف", "يحدد الطالب المفهوم التجريبي ويصفه.", null),
      planSection("materials", "المواد والأدوات", "سبورة، أقلام، دفاتر.", null),
      planSection("introduction", "التمهيد", "يعرض المعلم المفهوم التجريبي ويربطه بخبرة الطلبة.", 10),
      planSection("main_activity", "النشاط الرئيس", "يناقش الطلاب المفهوم التجريبي في مجموعات صغيرة.", 20),
      planSection("teacher_role", "دور المعلم", "يوجه المعلم النقاش ويسجل ملاحظاته على أداء الطلاب.", null),
      planSection("student_role", "دور الطالب", "يصف الطالب المفهوم التجريبي ويسجل ملاحظاته.", null),
      planSection("practice", "التدريب", "يحل الطالب تدريبا قصيرا على المفهوم التجريبي.", 10),
      planSection("assessment", "التقويم", "يجيب الطالب عن سؤال تقويمي في المفهوم التجريبي.", 5),
      planSection("homework", "الواجب المنزلي", "يكتب الطالب ملخصا قصيرا للمفهوم التجريبي.", null),
    ],
  };
}

type CapturedCall = { name: string; model: string; body?: any };

function harness(t: { after: (run: () => void) => void }, useNvidia = true) {
  const dir = mkdtempSync(join(tmpdir(), "nvidia-route-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const profileDb = join(dir, "profiles.sqlite3");
  migrateProfileDb(profileDb); seedProfiles(profileDb);
  const ppm = join(dir, "blank.ppm"), image = join(dir, "blank.webp");
  writeFileSync(ppm, Buffer.concat([Buffer.from("P6\n64 64\n255\n"), Buffer.alloc(64 * 64 * 3, 255)]));
  execFileSync("cwebp", ["-quiet", ppm, "-o", image]);
  const bytes = readFileSync(image);
  const calls: CapturedCall[] = [];
  const adapter = openAIResponses("fixture", async (_url, init) => {
    const bodyText = typeof init?.body === "string" ? init.body : init?.body instanceof ReadableStream ? await new Response(init.body).text() : String(init?.body ?? "");
    const body = JSON.parse(bodyText);
    const name = body.text.format.name as string;
    calls.push({ name, model: body.model, body });
    const output = name === "lesson_grounding_pack"
      ? syntheticPack()
      : String(body.instructions).includes("lesson plan") ? syntheticPlanResponse() : syntheticWorksheet();
    return Response.json({ status: "completed", model: body.model, output_text: JSON.stringify(output), output: [],
      usage: { input_tokens: 100, input_tokens_details: { cached_tokens: 0 }, output_tokens: 20 } });
  }, { path: visualDbPath(profileDb), limitMicroUsd: 5_000_000 });
  const usageConfig = { trialLimit: 3, monthlyLimit: 4, costCeiling: 5_000_000, overrideIds: [] };
  const models = useNvidia
    ? { ...defaultOpenAIModels, generation: nvidiaGenerationModel, fallback: nvidiaGenerationModel }
    : defaultOpenAIModels;
  const options = { usageControl: true, usageConfig, profileDb,
    visual: { cachedOpenAI: { models, adapter }, allowUnreviewed: true, authorizedExternalUse: true, limits: defaultLimits },
    renderPage: async (_pdf: string, page: number, folder: string) => { const p = join(folder, `${page}.webp`); writeFileSync(p, bytes); return p; },
    resolveGrounding: (payload: any) => ({
      grounding: payload?.task === "lesson_plan" ? syntheticPlanGrounding() : syntheticGrounding(), pdf: "synthetic-unused.pdf" }),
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
  return { profileDb, calls, options, post, usageConfig };
}

const planPayload = () => ({
  task: "lesson_plan", documentType: "lesson_plan",
  selection: { assignmentId: "official-375efc827963afb6f9", gradeId: "grade-08", subjectId: "science", semester: 1,
    unitId: "unit-01", lessonId: "lesson-01-01" },
  config: defaultConfig("lesson_plan", "lesson-01-01"),
});
const worksheetPayload = () => ({
  task: "worksheet",
  selection: { assignmentId: "official-375efc827963afb6f9", gradeId: "grade-08", subjectId: "science", semester: 1,
    unitId: "unit-01", lessonId: "lesson-01-01" },
  config: syntheticConfig,
});

test("the real route sends Lesson Plan generation through the configured models.generation (NVIDIA)", async (t) => {
  const h = harness(t, true);
  const plan = await h.post(planPayload());
  assert.equal(plan.status, 200, JSON.stringify(plan.result));
  assert.equal(plan.result.type, "lesson_plan");
  // Lesson Plan follows the global provider selection, with no per-document override.
  assert.equal((plan.result as any).generationMeta.model, nvidiaGenerationModel);
  assert.equal((plan.result as any).generationMeta.provider, "nvidia");
  assert.equal((plan.result as any).generationMeta.cachedGrounding.generationModel, nvidiaGenerationModel);
  const planGenerate = h.calls.filter((call) => call.name === "grounded_teacher_resource");
  assert.ok(planGenerate.length >= 1);
  for (const call of planGenerate) assert.equal(call.model, nvidiaGenerationModel);
  for (const call of h.calls.filter((call) => call.name === "lesson_grounding_pack")) assert.equal(call.model, "gpt-6.1-terra");
  const s = usageStore(h.profileDb, h.usageConfig as any); t.after(() => s.close());
  assert.equal(s.summary("local-teacher-1").used, 1);
});

test("the real route sends Worksheet generation to NVIDIA", async (t) => {
  const h = harness(t, true);
  const worksheet = await h.post(worksheetPayload());
  assert.equal(worksheet.status, 200, JSON.stringify(worksheet.result));
  assert.equal(worksheet.result.type, "worksheet");
  const worksheetCalls = h.calls.filter((call) => call.name === "grounded_teacher_resource");
  assert.ok(worksheetCalls.length >= 1);
  for (const call of worksheetCalls) assert.equal(call.model, nvidiaGenerationModel);
  const s = usageStore(h.profileDb, h.usageConfig as any); t.after(() => s.close());
  assert.equal(s.summary("local-teacher-1").used, 1);
});

test("no production generation route currently selects gpt-6.2-sol", async (t) => {
  const h = harness(t, true);
  const plan = await h.post(planPayload());
  assert.equal(plan.status, 200);
  const genCalls = h.calls.filter((call) => call.name === "grounded_teacher_resource");
  for (const call of genCalls) assert.notEqual(call.model, "gpt-6.2-sol");
  const worksheet = await h.post(worksheetPayload());
  assert.equal(worksheet.status, 200);
  const wsCalls = h.calls.filter((call) => call.name === "grounded_teacher_resource");
  for (const call of wsCalls) assert.notEqual(call.model, "gpt-6.2-sol");
});

test("Lesson Plan request omits assessment fields (rows, target)", async () => {
  const { buildTeacherGenerationRequest } = await import("../src/lib/generation-request.ts");
  const { defaultConfig } = await import("../src/lib/generation.ts");
  type CurriculumCoordinates = import("../src/data/teacher-curriculum.ts").CurriculumCoordinates;

  const selection: CurriculumCoordinates = {
    assignmentId: "official-375efc827963afb6f9",
    gradeId: "grade-08",
    subjectId: "science",
    semester: 1,
    unitId: "unit-01",
    lessonId: "lesson-01-01",
  };
  const config = defaultConfig("lesson_plan", "lesson-01-01");
  const request = buildTeacherGenerationRequest({
    task: "lesson_plan",
    documentType: "lesson_plan",
    selection,
    config,
  });

  // Verify Lesson Plan request does NOT contain assessment fields
  assert.ok(!("rows" in request.config), "Lesson Plan config must not have rows property");
  assert.ok(!("target" in request.config), "Lesson Plan config must not have target property");
  assert.ok(!("rows" in request), "Lesson Plan root must not have rows property");
  assert.ok(!("target" in request), "Lesson Plan root must not have target property");
});

test("Worksheet request includes assessment fields (rows, target)", async () => {
  const { buildTeacherGenerationRequest } = await import("../src/lib/generation-request.ts");
  const { defaultConfig } = await import("../src/lib/generation.ts");
  type CurriculumCoordinates = import("../src/data/teacher-curriculum.ts").CurriculumCoordinates;

  const selection: CurriculumCoordinates = {
    assignmentId: "official-375efc827963afb6f9",
    gradeId: "grade-08",
    subjectId: "science",
    semester: 1,
    unitId: "unit-01",
    lessonId: "lesson-01-01",
  };
  const config = defaultConfig("worksheet", "lesson-01-01");
  const request = buildTeacherGenerationRequest({
    task: "worksheet",
    selection,
    config,
  });

  // Worksheet should have rows and target
  assert.ok("config" in request);
  assert.ok(Array.isArray(request.config.rows), "Worksheet config must have rows array");
  assert.ok(request.config.rows.length > 0, "Worksheet config rows must not be empty");
  assert.ok(typeof request.config.target === "number", "Worksheet config must have target number");
});

test("a failed Lesson Plan call charges no successful quota", async (t) => {
  const h = harness(t, true); // Use the configured NVIDIA generation model
  const failing = openAIResponses("fixture", async (_url, init) => {
    const bodyText = typeof init?.body === "string" ? init.body : init?.body instanceof ReadableStream ? await new Response(init.body).text() : String(init?.body ?? "");
    const body = JSON.parse(bodyText);
    const name = body.text.format.name as string;
    h.calls.push({ name, model: body.model });
    if (name !== "lesson_grounding_pack") throw new GenerationError("NETWORK_ERROR");
    return Response.json({ status: "completed", model: body.model, output_text: JSON.stringify(syntheticPack()), output: [],
      usage: { input_tokens: 100, input_tokens_details: { cached_tokens: 0 }, output_tokens: 20 } });
  }, { path: visualDbPath(h.profileDb), limitMicroUsd: 5_000_000 });
  (h.options.visual.cachedOpenAI as any).adapter = failing;

  const before = h.calls.length;
  const failed = await h.post(planPayload());
  assert.notEqual(failed.status, 200);
  assert.equal(failed.result.error, "NETWORK_ERROR");
  const generation = h.calls.slice(before).filter((call) => call.name === "grounded_teacher_resource");
  assert.deepEqual(generation.map((call) => call.model), [nvidiaGenerationModel]);
  // No fallback to Sol or any other hard-coded model
  assert.equal(h.calls.slice(before).some((call) => call.model === "gpt-6.2-sol"), false);

  const s = usageStore(h.profileDb, h.usageConfig as any); t.after(() => s.close());
  assert.equal(s.summary("local-teacher-1").used, 0);
  assert.deepEqual(visualArtifactStore(visualDbPath(h.profileDb)).list("local-teacher-1"), []);
  const db = new DatabaseSync(h.profileDb); t.after(() => db.close());
  const costs = db.prepare("SELECT kind,state,actual FROM teacher_cost_usage WHERE teacher_id='local-teacher-1'").all() as any[];
  assert.equal(costs.some((row) => row.kind === "luna" && row.state === "settled"), false);
  assert.equal(costs.every((row) => row.kind !== "luna" || row.actual === null), true);
});