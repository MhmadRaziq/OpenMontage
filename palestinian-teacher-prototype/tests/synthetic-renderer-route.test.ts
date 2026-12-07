import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";
import { booksHttp } from "../server/curriculum/books.ts";
import { defaultLimits, type Grounding } from "../server/curriculum/visual-pilot.ts";
import { defaultOpenAIModels, openAIResponses } from "../server/openai-responses.ts";
import { visualDbPath } from "../server/local/visual-artifacts.ts";
import { defaultConfig } from "../src/lib/generation.ts";
import { DatabaseSync } from "node:sqlite";

test("real route uses injected synthetic renderer and guarded fake provider", { skip: !existsSync("curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reviewed/pages.jsonl") }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "route-renderer-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ppm = join(dir, "synthetic.ppm"), image = join(dir, "synthetic.webp"), profileDb = join(dir, "profiles.sqlite3");
  writeFileSync(ppm, Buffer.concat([Buffer.from("P6\n64 64\n255\n"), Buffer.alloc(64 * 64 * 3, 255)]));
  execFileSync("cwebp", ["-quiet", ppm, "-o", image]);
  const bytes = readFileSync(image), rendered: number[] = [];
  let calls = 0, resolverCalls = 0;
  let signalEntered!: () => void, release!: () => void;
  const entered = new Promise<void>((resolve) => { signalEntered = resolve; });
  const barrier = new Promise<void>((resolve) => { release = resolve; });
  const adapter = openAIResponses("fixture", async (_url, init) => {
    calls++;
    signalEntered(); await barrier;
    const body = JSON.parse(String(init?.body));
    const texts = body.input[0].content.filter((part: { type: string }) => part.type === "input_text").map((part: { text: string }) => part.text).join(" ");
    assert.match(texts, /المادة التجريبية/);
    return Response.json({ error: { message: "fixture", type: "authentication_error", code: "invalid_api_key" } }, { status: 401 });
  }, { path: visualDbPath(profileDb), limitMicroUsd: 1_000_000 });
  const payload = { task: "worksheet", selection: { assignmentId: "official-375efc827963afb6f9", gradeId: "grade-08", subjectId: "science", semester: 1, unitId: "unit-01", lessonId: "lesson-01-01" }, config: defaultConfig("worksheet", "lesson-01-01") };
  const options = {
    profileDb, visual: { cachedOpenAI: { models: defaultOpenAIModels, adapter }, allowUnreviewed: true, authorizedExternalUse: true, limits: defaultLimits },
    renderPage: async (_pdf: string, page: number, folder: string) => { rendered.push(page); const output = join(folder, `synthetic-${page}.webp`); writeFileSync(output, bytes); return output; },
    resolveGrounding: () => {
      resolverCalls++;
      const pages = Array.from({ length: 7 }, (_, i) => i + 8);
      const grounding = { provenance: { requestId: "placeholder", assignmentId: "synthetic-assignment", bookEditionId: "synthetic-edition", pdfSha256: "synthetic-sha", physicalPages: pages },
        context: { task: "worksheet", lessons: [{ id: "synthetic-lesson", unitId: "synthetic-unit" }], config: { rows: [], lessonIds: ["synthetic-lesson"] } },
        lessons: [{ id: "synthetic-lesson", title: "درس تجريبي", pages }],
        pages: pages.map((physicalPage) => ({ physicalPage, printedPage: physicalPage - 4, text: "المادة التجريبية", textSource: "HUMAN_REVIEWED", bookEditionId: "synthetic-edition", pdfSha256: "synthetic-sha" })) } as unknown as Grounding;
      return { grounding, pdf: "synthetic-unused.pdf" };
    },
  };
  async function post(token: string, body = payload) {
    const req = Object.assign(Readable.from([JSON.stringify(body)]), { url: "/api/grounding/generate", method: "POST", socket: { remoteAddress: "127.0.0.1" }, headers: { host: "127.0.0.1", origin: "http://127.0.0.1", "content-type": "application/json", "x-generation-request-id": token } }) as unknown as IncomingMessage;
    let response = 0, data: { error?: string } = {};
    const res = { writeHead(code: number) { response = code; }, end(value: string) { data = JSON.parse(value); } } as unknown as ServerResponse;
    await booksHttp(req, res, () => assert.fail("unhandled"), async () => ({ id: "teacher-a", local: true, teachingPairs: ["grade-08/science"] }), options);
    return { response, data };
  }
  const id = "11111111-1111-4111-8111-111111111111", other = "22222222-2222-4222-8222-222222222222";
  const first = post(id); await entered;
  assert.equal((await post(id)).data.error, "REQUEST_ALREADY_IN_PROGRESS");
  assert.equal((await post(id, { ...payload, config: { ...payload.config, difficulty: "changed" } })).data.error, "GENERATION_REQUEST_ID_CONFLICT");
  assert.equal((await post(other)).data.error, "backend_busy");
  assert.equal(calls, 1);
  release();
  assert.notEqual((await first).response, 200);
  assert.equal((await post(id)).data.error, "REPLACEMENT_ID_REQUIRED");
  assert.deepEqual(rendered, [8, 9, 10, 11, 12, 13, 14]);
  assert.equal(calls, 1);
  assert.equal(resolverCalls, 1);
  const db = new DatabaseSync(visualDbPath(profileDb));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM pilot_budget_reservations WHERE status='RELEASED'").get()?.n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM logical_generation_requests WHERE status='FAILED'").get()?.n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM logical_generation_requests WHERE generation_request_id=?").get(other)?.n, 0);
  db.close();
  const reclaimed = await post(other);
  assert.notEqual(reclaimed.data.error, "backend_busy");
  assert.notEqual(reclaimed.data.error, "REQUEST_ALREADY_IN_PROGRESS");
  assert.equal(calls, 2);
  const after = new DatabaseSync(visualDbPath(profileDb));
  assert.equal(after.prepare("SELECT status FROM logical_generation_requests WHERE generation_request_id=?").get(other)?.status, "FAILED");
  after.close();
});
