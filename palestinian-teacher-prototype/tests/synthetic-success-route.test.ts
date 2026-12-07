import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { booksHttp } from "../server/curriculum/books.ts";
import { defaultLimits } from "../server/curriculum/visual-pilot.ts";
import { visualDbPath } from "../server/local/visual-artifacts.ts";
import { defaultOpenAIModels, openAIResponses } from "../server/openai-responses.ts";
import { syntheticConfig, syntheticGrounding, syntheticPack, syntheticWorksheet } from "./fixtures/synthetic-success.ts";
import { openAIPilotStore } from "../server/local/openai-ledger.ts";

test("synthetic source completes the real guarded generation route", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "success-route-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ppm = join(dir, "blank.ppm"), image = join(dir, "blank.webp"), profileDb = join(dir, "profiles.sqlite3");
  writeFileSync(ppm, Buffer.concat([Buffer.from("P6\n64 64\n255\n"), Buffer.alloc(64 * 64 * 3, 255)]));
  execFileSync("cwebp", ["-quiet", ppm, "-o", image]);
  const bytes = readFileSync(image);
  let calls = 0;
  const adapter = openAIResponses("fixture", async (_url, init) => {
    calls++;
    const body = JSON.parse(String(init?.body));
    const output = body.text.format.name === "lesson_grounding_pack" ? syntheticPack() : syntheticWorksheet();
    return Response.json({ status: "completed", model: body.model, output_text: JSON.stringify(output), output: [],
      usage: { input_tokens: 100, input_tokens_details: { cached_tokens: 0 }, output_tokens: 20 } });
  }, { path: visualDbPath(profileDb), limitMicroUsd: 1_000_000 });
  const payload = { task: "worksheet", selection: { assignmentId: "official-375efc827963afb6f9", gradeId: "grade-08", subjectId: "science", semester: 1, unitId: "unit-01", lessonId: "lesson-01-01" }, config: syntheticConfig };
  const id = "11111111-1111-4111-8111-111111111111";
  const options = {
    profileDb, visual: { cachedOpenAI: { models: defaultOpenAIModels, adapter }, allowUnreviewed: true, authorizedExternalUse: true, limits: defaultLimits },
    renderPage: async (_pdf: string, page: number, folder: string) => { const path = join(folder, `${page}.webp`); writeFileSync(path, bytes); return path; },
    resolveGrounding: () => ({ grounding: syntheticGrounding(), pdf: "synthetic-unused.pdf" }),
  };
  async function post(token: string, teacher = "teacher-a", teachingPairs = ["grade-08/science"]) {
    const req = Object.assign(Readable.from([JSON.stringify(payload)]), { url: "/api/grounding/generate", method: "POST", socket: { remoteAddress: "127.0.0.1" }, headers: { host: "127.0.0.1", origin: "http://127.0.0.1", "content-type": "application/json", "x-generation-request-id": token } }) as unknown as IncomingMessage;
    let status = 0, result: Record<string, unknown> = {};
    const res = { writeHead(code: number) { status = code; }, end(value: string) { result = JSON.parse(value); } } as unknown as ServerResponse;
    await booksHttp(req, res, () => assert.fail("unhandled"), async () => ({ id: teacher, local: true, teachingPairs }), options);
    return { status, result };
  }
  const { status, result } = await post(id);
  assert.equal(status, 200, JSON.stringify(result));
  assert.equal(result.type, "worksheet"); assert.equal(calls, 2); assert.ok(result.id);
  const db = new DatabaseSync(visualDbPath(profileDb));
  const logical = db.prepare("SELECT status,artifact_id FROM logical_generation_requests WHERE generation_request_id=?").get(id);
  assert.equal(logical?.status, "COMPLETED"); assert.equal(logical?.artifact_id, result.id);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM pilot_budget_reservations WHERE status='RESERVED'").get()?.n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM pilot_budget_reservations WHERE status='COMPLETED'").get()?.n, 2);
  const before = db.prepare("SELECT * FROM logical_generation_requests WHERE generation_request_id=?").get(id);
  db.close();
  const duplicate = await post(id);
  assert.equal(duplicate.status, 200); assert.equal(duplicate.result.id, result.id); assert.equal(calls, 2);
  const reopened = openAIPilotStore(visualDbPath(profileDb)); reopened.close();
  const afterReopen = await post(id);
  assert.equal(afterReopen.status, 200); assert.equal(afterReopen.result.id, result.id); assert.equal(calls, 2);
  const verify = new DatabaseSync(visualDbPath(profileDb));
  assert.deepEqual(verify.prepare("SELECT * FROM logical_generation_requests WHERE generation_request_id=?").get(id), before);
  assert.equal(verify.prepare("SELECT COUNT(*) AS n FROM pilot_budget_reservations").get()?.n, 2);
  verify.close();
  const second = await post("22222222-2222-4222-8222-222222222222");
  assert.equal(second.status, 200, JSON.stringify(second.result));
  assert.notEqual(second.result.id, result.id);
  assert.equal(calls, 3); // Grounding was cached; only the second generation calls the provider.
  const teacherB = await post(id, "teacher-b");
  assert.equal(teacherB.status, 200, JSON.stringify(teacherB.result));
  assert.notEqual(teacherB.result.id, result.id);
  assert.equal(calls, 4);
  const unauthorized = await post(id, "teacher-c", ["grade-07/science"]);
  assert.equal(unauthorized.status, 404);
  assert.equal(calls, 4);
  const finalDb = new DatabaseSync(visualDbPath(profileDb));
  const rows = finalDb.prepare("SELECT teacher_id,generation_request_id,request_fingerprint,status,artifact_id FROM logical_generation_requests ORDER BY teacher_id,generation_request_id").all();
  assert.equal(rows.length, 3);
  assert.equal(rows[0].request_fingerprint, rows[1].request_fingerprint);
  assert.deepEqual(rows.map((row) => row.status), ["COMPLETED", "COMPLETED", "COMPLETED"]);
  assert.deepEqual(rows.map((row) => row.teacher_id), ["teacher-a", "teacher-a", "teacher-b"]);
  assert.equal(finalDb.prepare("SELECT owner FROM visual_artifacts WHERE id=?").get(String(result.id))?.owner, "teacher-a");
  assert.equal(finalDb.prepare("SELECT owner FROM visual_artifacts WHERE id=?").get(String(teacherB.result.id))?.owner, "teacher-b");
  assert.equal(finalDb.prepare("SELECT COUNT(*) AS n FROM pilot_budget_reservations").get()?.n, 4);
  finalDb.close();
});
