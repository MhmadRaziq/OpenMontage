import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { estimateVisionRequestMaxCost, imagePatchUpperBound, readLocalImageDimensions } from "../server/local/vision-cost-profile.ts";
import { openAIResponses } from "../server/openai-responses.ts";
import { DatabaseSync } from "node:sqlite";

test("local WebP metadata and seven-image request cost are bounded without path disclosure", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "vision-cost-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ppm = join(dir, "synthetic.ppm"), webp = join(dir, "synthetic.webp");
  writeFileSync(ppm, Buffer.concat([Buffer.from("P6\n1200 1600\n255\n"), Buffer.alloc(1200 * 1600 * 3, 255)]));
  execFileSync("cwebp", ["-quiet", ppm, "-o", webp]);
  assert.deepEqual(await readLocalImageDimensions(webp), { width: 1200, height: 1600 });
  assert.equal(imagePatchUpperBound(1024, 1024).tokenUpperBound, 3072);
  const result = await estimateVisionRequestMaxCost({ model: "gpt-6.1-terra", imagePaths: Array(7).fill(webp), textTokenUpperBound: 100, maxOutputTokens: 10 });
  assert.equal(result.images.length, 7);
  assert.equal(result.imageTokenUpperBound, 7 * 38 * 50 * 3);
  assert.equal(result.inputCostMicroUsd, result.inputTokenUpperBound);
  assert.equal(result.outputCostMicroUsd, 50);
  assert.equal(result.estimatedMaxCostMicroUsd, result.inputTokenUpperBound + 50);
  assert.ok(!JSON.stringify(result).includes(dir));
  await assert.rejects(() => readLocalImageDimensions(join(dir, "missing.webp")), /PILOT_IMAGE_COST_ESTIMATE_UNAVAILABLE/);
  await assert.rejects(() => readLocalImageDimensions(ppm), /PILOT_IMAGE_COST_ESTIMATE_UNAVAILABLE/);
  await assert.rejects(() => estimateVisionRequestMaxCost({ model: "unknown", imagePaths: [webp], textTokenUpperBound: 0, maxOutputTokens: 1 }), /PILOT_IMAGE_COST_ESTIMATE_UNAVAILABLE/);
  assert.throws(() => imagePatchUpperBound(100_000, 100_000), /IMAGE_EXCEEDS_SAFE_PATCH_LIMIT/);
  let calls = 0;
  const transport: typeof fetch = async () => { calls++; return Response.json({ status: "completed", model: "gpt-6.1-terra",
    usage: { input_tokens: 20, input_tokens_details: { cached_tokens: 0 }, output_tokens: 5 },
    output_text: '{"ok":true}', output: [{ content: [{ type: "output_text", text: '{"ok":true}' }] }] }); };
  const path = join(dir, "budget.sqlite3");
  const provider = openAIResponses("synthetic", transport, { path, limitMicroUsd: 1_000_000 });
  const image = { type: "input_image" as const, detail: "high" as const, image_url: "data:image/webp;base64," + readFileSync(webp).toString("base64") };
  const spec = { model: "gpt-6.1-terra", instructions: "fixture", name: "fixture", outputLimit: 100,
    generationRequestId: "vision-1", imagePaths: [webp], input: [{ role: "user" as const, content: [image] }],
    schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false } };
  assert.deepEqual(await provider(spec, () => {}), { ok: true });
  assert.equal(calls, 1);
  const db = new DatabaseSync(path);
  const row = db.prepare("SELECT status,reserved_microusd,actual_microusd FROM pilot_budget_reservations WHERE request_id='vision-1'").get();
  assert.equal(row?.status, "COMPLETED");
  assert.ok(Number(row?.reserved_microusd) > Number(row?.actual_microusd));
  db.close();
  await assert.rejects(() => openAIResponses("synthetic", transport, { path, limitMicroUsd: 1 })({ ...spec, generationRequestId: "blocked" }, () => {}), /PILOT_BUDGET_EXCEEDED/);
  await assert.rejects(() => provider({ ...spec, imagePaths: [join(dir, "missing.webp")] }, () => {}), /PILOT_IMAGE_COST_ESTIMATE_UNAVAILABLE/);
  await assert.rejects(() => provider({ ...spec, imagePaths: [ppm] }, () => {}), /PILOT_IMAGE_COST_ESTIMATE_UNAVAILABLE/);
  await assert.rejects(() => provider({ ...spec, model: "unknown" }, () => {}), /PILOT_IMAGE_COST_ESTIMATE_UNAVAILABLE/);
  assert.equal(calls, 1);
});
