import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ollamaVisualProvider } from "../server/ollama-provider.ts";
import { visualPilotSettings } from "../server/curriculum/visual-pilot.ts";
import { defaultConfig } from "../src/lib/generation.ts";
import type { ModelUsage, VisualModelInput } from "../server/visual-provider.ts";

const model = "qwen3-vl:4b";
const localhost = "http://localhost:11434";
const modelRow = { name: model, size: 3_300_000_000 };
const imagePath = fileURLToPath(new URL("./fixtures/visual-provider.ts", import.meta.url));
const lessonId = "lesson-01-01";
const input: VisualModelInput = {
  request: { task: "worksheet", selection: { gradeId: "grade-08", subjectId: "science", semesterId: "1",
    unitId: "unit-01", lessonId }, config: defaultConfig("worksheet", lessonId) },
  lessons: [{ id: lessonId, title: "المجاهر", pages: [8] }],
  pages: [{ physicalPage: 8, printedPage: 4, bookEditionId: "edition", pdfSha256: "test",
    textSource: "NONE", imagePath }],
};
const healthy = { "/api/version": { version: "0.12.7" }, "/api/tags": { models: [modelRow] },
  "/api/show": { capabilities: ["completion", "vision"] } };

test("Ollama configuration rejects remote endpoints and cloud names and remains off in test and production modes", () => {
  for (const url of ["https://ollama.com", "http://localhost.example.com", "http://127.0.0.2:11434",
    "http://localhost:11434/not-ollama", "http://key@localhost:11434", "http://localhost:11434?cloud=1"])
    assert.throws(() => ollamaVisualProvider(url, model), /ollama_invalid_config/);
  for (const tag of ["qwen3-vl:235b-cloud", "qwen3-vl:cloud", "ollama.com/x:4b"])
    assert.throws(() => ollamaVisualProvider(localhost, tag), /ollama_invalid_config/);
  const env = { AI_PROVIDER: "ollama", ALLOW_VISUAL_AI_GROUNDING: "true" };
  const settings = visualPilotSettings(env, true, false);
  assert.equal(settings?.provider?.name, "ollama");
  assert.equal(settings.authorizedExternalUse, false);
  assert.equal(visualPilotSettings(env, false, false), undefined);
  assert.equal(visualPilotSettings(env, true, true), undefined);
  assert.equal(visualPilotSettings({ ...env, E2E_MOCK_ONLY: "1" }, true, false), undefined);
});

test("Ollama health rejects old, uninstalled, remote and non-vision models before any page transmission", async () => {
  const cases = [
    { path: "/api/version", data: { version: "0.12.6" }, code: "ollama_version_unsupported" },
    { path: "/api/tags", data: { models: [] }, code: "ollama_model_missing" },
    { path: "/api/tags", data: { models: [{ ...modelRow, remote_model: "upstream" }] }, code: "ollama_remote_model" },
    { path: "/api/show", data: { capabilities: ["vision"], remote_host: "https://ollama.com" }, code: "ollama_remote_model" },
    { path: "/api/show", data: { capabilities: ["completion"] }, code: "ollama_model_not_vision" },
  ];
  for (const fixture of cases) {
    const provider = ollamaVisualProvider(localhost, model, async (path) => {
      assert.notEqual(path, "/api/chat");
      return { status: 200, data: fixture.path === path ? fixture.data : healthy[path as keyof typeof healthy] };
    });
    await assert.rejects(() => provider.generate(input, false, () => {}), new RegExp(fixture.code));
  }
  const unavailable = ollamaVisualProvider(localhost, model, async () => { throw Error("offline"); });
  await assert.rejects(() => unavailable.health(), /ollama_unreachable/);
});

test("Ollama adapter sends ordered image bytes with the existing schema and reports local timings", async () => {
  let malformed = false;
  const interpretations = { page: 8, mainTopics: [], importantTerms: [], facts: [], visibleTables: [],
    visibleFigures: [], scientificNotation: ["cm³"] };
  const provider = ollamaVisualProvider(localhost, model, async (path, payload) => {
    if (path !== "/api/chat") return { status: 200, data: healthy[path as keyof typeof healthy] };
    const body = payload as { model: string; format: { properties: object }; truncate: boolean; shift: boolean;
      messages: { images?: string[]; content: string }[] };
    assert.equal(body.model, model);
    assert.equal(body.truncate, false);
    assert.equal(body.shift, false);
    assert.equal(body.messages[1].images?.length, 1);
    assert.doesNotMatch(JSON.stringify(payload), /imagePath/);
    const prompt = JSON.parse(body.messages[1].content);
    if (prompt.pages) {
      assert.ok("questions" in body.format.properties);
      assert.deepEqual(prompt.pages, [{ imageNumber: 1, physicalPage: 8, printedPage: 4, textSource: "NONE" }]);
    } else {
      assert.ok("visibleFigures" in body.format.properties);
      assert.equal(prompt.page, 8);
    }
    return { status: 200, data: { done: true, eval_count: 30, total_duration: 24_000_000,
      load_duration: 3_000_000, eval_duration: 20_000_000,
      message: { content: malformed ? "{" : JSON.stringify(interpretations) } } };
  });
  const usage: ModelUsage[] = [];
  assert.deepEqual(await provider.generate(input, false, entry => usage.push(entry)), interpretations);
  assert.equal(usage[0].modelLoadMs, 3);
  assert.equal(usage[0].modelGenerationMs, 20);
  assert.equal(usage[0].modelTotalMs, 24);
  assert.equal(usage[0].cost, 0);
  assert.deepEqual(await provider.readPage(8, imagePath, () => {}), interpretations);
  malformed = true;
  await assert.rejects(() => provider.generate(input, false, () => {}), /invalid_output/);
});
