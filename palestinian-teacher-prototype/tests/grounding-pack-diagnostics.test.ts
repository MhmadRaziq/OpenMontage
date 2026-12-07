import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { GenerationError } from "../src/lib/generation-contract.ts";
import { validatePack } from "../server/curriculum/grounding-pack.ts";
import { generateCachedOpenAI } from "../server/curriculum/cached-openai.ts";
import { defaultLimits } from "../server/curriculum/visual-pilot.ts";
import { openAIPilotStore } from "../server/local/openai-ledger.ts";
import { defaultOpenAIModels, type ResponsesAdapter } from "../server/openai-responses.ts";
import { syntheticGrounding, syntheticPack } from "./fixtures/synthetic-success.ts";

test("grounding-pack validator records a safe field diagnostic without changing its failure code", () => {
  const invalid = { ...syntheticPack(), concepts: [{ ...syntheticPack().concepts[0], sourcePages: [999] }] };
  assert.throws(() => validatePack(invalid, [8, 9, 10, 11, 12, 13, 14]), (error: unknown) => {
    assert.ok(error instanceof GenerationError);
    assert.equal(error.code, "invalid_grounding_pack");
    assert.deepEqual(error.diagnostic, {
      path: "$.concepts[0].sourcePages",
      validator: "page_scope",
      expected: "non-empty unique integer pages within the selected physical page set",
      actual: "array(length=1)",
    });
    return true;
  });
});

test("grounding-pack diagnostics summarize malformed text without retaining source text", () => {
  const invalid = { ...syntheticPack(), concepts: [{ ...syntheticPack().concepts[0], label: "PRIVATE SOURCE TEXT" }] };
  assert.throws(() => validatePack(invalid, [8]), (error: unknown) => {
    assert.ok(error instanceof GenerationError);
    assert.equal(error.diagnostic?.path, "$.concepts[0].label");
    assert.equal(error.diagnostic?.validator, "arabic_text_required");
    assert.equal(error.diagnostic?.actual, "string(length=19, arabic=false)");
    assert.equal(JSON.stringify(error.diagnostic).includes("PRIVATE SOURCE TEXT"), false);
    return true;
  });
});

test("failed grounding usage event retains only the safe validator diagnostic", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "grounding-diagnostic-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const image = join(dir, "synthetic.webp");
  writeFileSync(image, Buffer.from("synthetic image fixture"));
  const scope = syntheticGrounding();
  scope.provenance.requestId = "diagnostic-request";
  const store = openAIPilotStore(join(dir, "pilot.sqlite3"));
  t.after(() => store.close());
  const adapter: ResponsesAdapter = async (_request, measured) => {
    measured({ inputTokens: 12, cachedInputTokens: 0, outputTokens: 4 }, defaultOpenAIModels.grounding);
    const pack = syntheticPack();
    pack.concepts[0].sourcePages = [999];
    return pack;
  };
  await assert.rejects(() => generateCachedOpenAI(scope, "unused.pdf", defaultLimits, defaultOpenAIModels, adapter, store, "teacher",
    { cache: join(dir, "cache"), render: async () => image }), /invalid_grounding_pack/);
  const event = store.events("teacher", "diagnostic-request").find((entry) => entry.operation === "ground");
  assert.equal(event?.status, "invalid_grounding_pack");
  assert.deepEqual(event?.validationDiagnostic, {
    path: "$.concepts[0].sourcePages",
    validator: "page_scope",
    expected: "non-empty unique integer pages within the selected physical page set",
    actual: "array(length=1)",
  });
  assert.equal(JSON.stringify(event).includes("المادة التجريبية"), false);
});
