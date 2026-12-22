import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { nvidiaGeneration } from "../server/nvidia-generation.ts";
import { nvidiaGenerationModel } from "../server/nvidia-model.ts";
import { generationProviderReadiness } from "../server/curriculum/provider-readiness.ts";
import { visualPilotSettings } from "../server/curriculum/visual-pilot.ts";

test("NVIDIA adapter sends structured chat and reports usage through the ledger callback", async t => {
  const dir = mkdtempSync(join(tmpdir(), "nvidia-fixture-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const schema = { type: "object", properties: { title: { type: "string" } }, required: ["title"], additionalProperties: false };
  let requests = 0;
  const adapter = nvidiaGeneration("test-key", async (url, init) => {
    requests++;
    assert.equal(String(url), "https://integrate.api.nvidia.com/v1/chat/completions");
    assert.equal(init?.redirect, "error");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, nvidiaGenerationModel);
    assert.deepEqual(body.response_format.json_schema.schema, schema);
    assert.equal(body.messages[1].content, "تعليمات\nمحتوى");
    return Response.json({ id: "completion-test", model: body.model, choices: [
      { index: 0, finish_reason: "stop", message: { role: "assistant", content: '{"title":"ورقة عمل"}' } },
    ], usage: { prompt_tokens: 24, completion_tokens: 9 } });
  }, join(dir, "pilot.sqlite"));
  const call = { model: nvidiaGenerationModel, name: "worksheet", instructions: "التزم بالمخطط",
    input: [{ role: "user" as const, content: [{ type: "input_text" as const, text: "تعليمات" }, { type: "input_text" as const, text: "محتوى" }] }],
    schema, generationRequestId: "trial-attempt-1", outputLimit: 128 };
  const value = await adapter(call, (usage, model) => {
    assert.deepEqual(usage, { inputTokens: 24, outputTokens: 9 });
    assert.equal(model, nvidiaGenerationModel);
  });
  assert.deepEqual(value, { title: "ورقة عمل" });
  assert.equal(requests, 1);
});

test("NVIDIA generation provider is configurable, keeps grounding pinned and requires a server key", () => {
  const env = { AI_PROVIDER: "openai", DEFAULT_GENERATION_PROVIDER: "nvidia",
    NVIDIA_API_KEY: "test-key", ALLOW_EXTERNAL_TEXTBOOK_AI: "true" };
  assert.equal(generationProviderReadiness(env).status, "PASS");
  const config = visualPilotSettings(env, true, false)?.cachedOpenAI;
  assert.equal(config?.models.generation, nvidiaGenerationModel);
  assert.equal(config?.models.grounding, "gpt-6.1-terra");
  // Without the provider setting, defaults to OpenAI
  assert.equal(visualPilotSettings({ ...env, DEFAULT_GENERATION_PROVIDER: "openai" }, false, false)?.cachedOpenAI?.models.generation, "gpt-6-luna");
  assert.equal(generationProviderReadiness({ ...env, NVIDIA_API_KEY: undefined }).status, "FAIL");
});
