import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { generateCachedOpenAI } from "../server/curriculum/cached-openai.ts";
import { defaultLimits, type Grounding } from "../server/curriculum/visual-pilot.ts";
import { openAIPilotStore } from "../server/local/openai-ledger.ts";
import { defaultOpenAIModels, openAIResponses } from "../server/openai-responses.ts";

for (const failTwice of [false, true]) test(`grounding retry creates separate reservations (${failTwice ? "two failures" : "then success"})`, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ground-retry-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ppm = join(dir, "fixture.ppm"), image = join(dir, "fixture.webp"), dbPath = join(dir, "budget.sqlite3");
  writeFileSync(ppm, Buffer.concat([Buffer.from("P6\n64 64\n255\n"), Buffer.alloc(64 * 64 * 3, 255)]));
  execFileSync("cwebp", ["-quiet", ppm, "-o", image]);
  const scope = { provenance: { requestId: "logical", bookEditionId: "edition", assignmentId: "assignment", pdfSha256: "sha", physicalPages: [8] },
    context: { task: "worksheet", lessons: [{ id: "lesson", unitId: "unit" }], config: { rows: [], lessonIds: ["lesson"] } },
    lessons: [{ id: "lesson", title: "درس تجريبي", pages: [8] }],
    pages: [{ physicalPage: 8, printedPage: 4, textSource: "NONE", bookEditionId: "edition", pdfSha256: "sha" }] } as unknown as Grounding;
  let calls = 0;
  const transport: typeof fetch = async () => {
    calls++;
    if (calls === 1 || failTwice) return Response.json({ error: { message: "fixture", type: "server_error", code: "server_error" } }, { status: 503 });
    const pack = { concepts: [{ id: "c1", label: "مفهوم", explanation: "تفسير", sourcePages: [8] }], facts: [], definitions: [], relationships: [], scientificNotation: [], tables: [], figures: [], learningObjectivesSuggested: [], questionOpportunities: [] };
    return Response.json({ status: "completed", model: defaultOpenAIModels.grounding, output_text: JSON.stringify(pack),
      usage: { input_tokens: 100, input_tokens_details: { cached_tokens: 0 }, output_tokens: 20 }, output: [] });
  };
  const store = openAIPilotStore(dbPath);
  const real = openAIResponses("fixture", transport, { path: dbPath, limitMicroUsd: 1_000_000 });
  const adapter: typeof real = (spec, measured) => spec.name === "lesson_grounding_pack" ? real(spec, measured) : Promise.reject(Error("stop after grounding"));
  await assert.rejects(() => generateCachedOpenAI(scope, "unused", defaultLimits, defaultOpenAIModels, adapter, store, "teacher",
    { cache: join(dir, "cache"), render: async () => image }), failTwice ? /PROVIDER_UNAVAILABLE/ : /stop after grounding/);
  assert.equal(calls, 2);
  const db = new DatabaseSync(dbPath);
  const rows = db.prepare("SELECT request_id,status,actual_microusd FROM pilot_budget_reservations ORDER BY request_id").all();
  assert.deepEqual(rows.map((row) => row.request_id), ["logical:ground:8:1", "logical:ground:8:2"]);
  assert.deepEqual(rows.map((row) => row.status), failTwice ? ["RELEASED", "RELEASED"] : ["RELEASED", "COMPLETED"]);
  if (!failTwice) assert.ok(Number(rows[1].actual_microusd) > 0);
  db.close(); store.close();
});
