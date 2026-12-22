import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openAIPilotStore } from "../server/local/openai-ledger.ts";
import { migrateProfileDb } from "../server/local/profile-db.ts";
import { visualDbPath } from "../server/local/visual-artifacts.ts";
import { checkOpenAIConnectivity, classifyOpenAIError, defaultOpenAIModels, openAIResponses } from "../server/openai-responses.ts";
import OpenAI from "openai";
import { packIdentity } from "../server/curriculum/grounding-pack.ts";
import { visualPilotSettings, type PageSource } from "../server/curriculum/visual-pilot.ts";
import { DatabaseSync } from "node:sqlite";
import { executeGuardedOpenAIRequest } from "../server/local/guarded-openai.ts";
import { providerAttemptId } from "../server/curriculum/cached-openai.ts";

test("connectivity probe issues one bounded synthetic Luna request", async (t) => {
  const adapter = t.mock.fn(async (call: Parameters<Parameters<typeof checkOpenAIConnectivity>[0]>[0]) => {
    assert.equal(call.model, "gpt-6-luna");
    assert.equal(call.generationRequestId, "probe-fixture");
    assert.equal(call.outputLimit, 32);
    assert.equal(call.input, "Return the connectivity status.");
    assert.deepEqual(call.schema.properties, { ok: { type: "boolean" } });
    return { ok: true };
  });
  assert.deepEqual(await checkOpenAIConnectivity(adapter, "probe-fixture", () => {}), { ok: true });
  assert.equal(adapter.mock.callCount(), 1);
});

test("OpenAI server failures map to the grounding retry classification", () => {
  const error = OpenAI.APIError.generate(503, { error: { message: "temporary", type: "server_error", code: "server_error" } }, "temporary", new Headers());
  assert.equal(classifyOpenAIError(error), "PROVIDER_UNAVAILABLE");
});

test("provider retry ordinals retain logical request and separate generation stages", () => {
  const pages = [8, 9, 10];
  assert.equal(providerAttemptId("logical", "ground", pages, 1), "logical:ground:8,9,10:1");
  assert.equal(providerAttemptId("logical", "ground", pages, 2), "logical:ground:8,9,10:2");
  for (const stage of ["generate", "repair", "fallback"]) assert.equal(providerAttemptId("logical", stage, pages, 1), `logical:${stage}:8,9,10:1`);
});

test("budget reservations persist, reject duplicate in-flight calls, and recover expired rows", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "pilot-concurrency-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const path = join(folder, "budget.sqlite3");
  migrateProfileDb(path);
  const a = openAIPilotStore(path), b = openAIPilotStore(path);
  let calls = 0;
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const first = executeGuardedOpenAIRequest({ store: a, generationRequestId: "same", model: defaultOpenAIModels.generation,
    estimatedMaxCostMicroUsd: 200_000, limitMicroUsd: 1_000_000, execute: async (usage) => {
      calls++; await pending; usage({ inputTokens: 10, outputTokens: 10 }); return "ok";
    } });
  await assert.rejects(() => executeGuardedOpenAIRequest({ store: b, generationRequestId: "same", model: defaultOpenAIModels.generation,
    estimatedMaxCostMicroUsd: 200_000, limitMicroUsd: 1_000_000, execute: async () => { calls++; return "bad"; } }), /REQUEST_ALREADY_IN_PROGRESS/);
  release(); assert.equal(await first, "ok"); assert.equal(calls, 1);
  await assert.rejects(() => executeGuardedOpenAIRequest({ store: b, generationRequestId: "same", model: defaultOpenAIModels.generation,
    estimatedMaxCostMicroUsd: 200_000, limitMicroUsd: 1_000_000, execute: async () => { calls++; return "bad"; } }), /REQUEST_ALREADY_COMPLETED/);
  assert.equal(a.reserveBudget("active", 300_000), true);
  a.close(); b.close();
  const db = new DatabaseSync(path);
  db.prepare("UPDATE pilot_budget_reservations SET expires_at='2000-01-01T00:00:00.000Z' WHERE request_id='active'").run();
  db.close();
  const reopened = openAIPilotStore(path);
  assert.equal(reopened.reserveBudget("new", 999_000), true);
  reopened.close();
  const verify = new DatabaseSync(path);
  assert.equal(verify.prepare("SELECT status FROM pilot_budget_reservations WHERE request_id='active'").get()?.status, "RELEASED");
  assert.equal(verify.prepare("SELECT COUNT(*) AS n FROM pilot_budget_reservations WHERE request_id='same'").get()?.n, 1);
  verify.close();
});

test("a retry of a released provider attempt re-adopts its reservation instead of being blocked", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "pilot-released-retry-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const path = join(folder, "budget.sqlite3");
  migrateProfileDb(path);
  const store = openAIPilotStore(path);
  t.after(() => store.close());
  // Provider attempt ids are deterministic, so a client retry of the same
  // logical request recomputes the same id.
  const attempt = "logical:generate:8,9:1";
  const guarded = (execute: (recordUsage: (usage: { inputTokens: number; outputTokens: number }) => void) => Promise<string>) =>
    executeGuardedOpenAIRequest({
      store, generationRequestId: attempt, model: defaultOpenAIModels.generation,
      estimatedMaxCostMicroUsd: 200_000, limitMicroUsd: 1_000_000, execute,
    });
  // The first attempt fails before the provider reports usage: nothing is spent.
  await assert.rejects(() => guarded(async () => { throw Error("provider timeout"); }), /provider timeout/);
  // The retry must settle, not return REQUEST_ID_REQUIRES_REPLACEMENT.
  assert.equal(await guarded(async (usage) => { usage({ inputTokens: 10, outputTokens: 10 }); return "ok"; }), "ok");
  const db = new DatabaseSync(path);
  const row = db.prepare("SELECT status, actual_microusd FROM pilot_budget_reservations WHERE request_id=?").get(attempt) as
    | { status: string; actual_microusd: number | null } | undefined;
  assert.equal(row?.status, "COMPLETED");
  assert.equal(typeof row?.actual_microusd, "number");
  db.close();
});

test("provider adapters settle budget reservations in the configured teacher database", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "pilot-ledger-path-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const profileDb = join(folder, "profiles.sqlite3");
  const settings = visualPilotSettings({
    AI_PROVIDER: "openai", OPENAI_API_KEY: "test-key", ALLOW_EXTERNAL_TEXTBOOK_AI: "true", LOCAL_TEACHER_DB: profileDb,
  }, true, false);
  const adapter = settings?.cachedOpenAI?.adapter;
  assert.ok(adapter, "the cached OpenAI adapter must be configured");
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = (async () => Response.json(
    { error: { message: "fixture", type: "server_error", code: "server_error" } }, { status: 503 },
  )) as typeof fetch;
  await assert.rejects(() => adapter({
    model: defaultOpenAIModels.generation, instructions: "test", input: "test", outputLimit: 64,
    name: "fixture", generationRequestId: "ledger-path-attempt",
    schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  }, () => {}));
  const db = new DatabaseSync(visualDbPath(profileDb));
  assert.equal(db.prepare("SELECT status FROM pilot_budget_reservations WHERE request_id='ledger-path-attempt'").get()?.status, "RELEASED");
  db.close();
});

test("real provider blocks requests above budget and releases a failed request", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "openai-provider-guard-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const path = join(folder, "budget.sqlite3");
  let calls = 0;
  const transport: typeof fetch = async () => { calls++; return Response.json({ error: { message: "fixture", type: "authentication_error", code: "invalid_api_key" } }, { status: 401 }); };
  const spec = { model: defaultOpenAIModels.generation, instructions: "test", input: "test", outputLimit: 64,
    name: "fixture", generationRequestId: "blocked", schema: { type: "object", properties: {}, required: [], additionalProperties: false } };
  await assert.rejects(() => openAIResponses("fake", transport, { path, limitMicroUsd: 1 })(spec, () => {}), /PILOT_BUDGET_EXCEEDED/);
  assert.equal(calls, 0);
  await assert.rejects(() => openAIResponses("fake", transport, { path, limitMicroUsd: 1_000_000 })({ ...spec, generationRequestId: "failed" }, () => {}), /AUTH_INVALID/);
  assert.equal(calls, 1);
  const db = new DatabaseSync(path);
  assert.equal(db.prepare("SELECT status FROM pilot_budget_reservations WHERE request_id='failed'").get()?.status, "RELEASED");
  db.close();
});

test("Responses adapter uses strict JSON, server-side auth and never stores a response", async (t) => {
  const secret = "test-server-only-key";
  const folder = mkdtempSync(join(tmpdir(), "openai-provider-test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  let requested = false;
  const adapter = openAIResponses(secret, async (_url, init) => {
    requested = true;
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer " + secret);
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, defaultOpenAIModels.generation);
    assert.equal(body.store, false);
    assert.equal(body.text.format.type, "json_schema");
    assert.equal(body.text.format.strict, true);
    assert.doesNotMatch(String(init?.body), new RegExp(secret));
    return Response.json({ status: "completed", model: defaultOpenAIModels.generation,
      usage: { input_tokens: 17, input_tokens_details: { cached_tokens: 5 }, output_tokens: 9 },
      output: [{ content: [{ type: "output_text", text: '{"ok":true}' }] }], output_text: '{"ok":true}' });
  }, { path: join(folder, "budget.sqlite3"), limitMicroUsd: 1_000_000 });
  let usage = {};
  const result = await adapter({ model: defaultOpenAIModels.generation, instructions: "Return JSON only.", input: "fixture",
    outputLimit: 64, name: "fixture", generationRequestId: "fixture-request", schema: { type: "object", additionalProperties: false, properties: { ok: { type: "boolean" } }, required: ["ok"] } },
  (value) => { usage = value; });
  assert.equal(requested, true);
  assert.deepEqual(result, { ok: true });
  assert.deepEqual(usage, { inputTokens: 17, cachedInputTokens: 5, outputTokens: 9 });
  const db = new DatabaseSync(join(folder, "budget.sqlite3"));
  const row = db.prepare("SELECT status, actual_microusd FROM pilot_budget_reservations WHERE request_id='fixture-request'").get();
  assert.equal(row?.status, "COMPLETED");
  assert.equal(typeof row?.actual_microusd, "number");
  db.close();
});

test("grounding cache identity invalidates on textbook data, page scope, prompt and model changes", () => {
  const base = {
    provenance: { assignmentId: "official-fixture", bookEditionId: "edition-fixture", pdfSha256: "a".repeat(64) },
    context: { lessons: [{ id: "lesson-a", unitId: "unit-a" }] },
  } as never;
  const lesson = { id: "lesson-a", title: "درس تجريبي", pages: [8, 9] };
  const pages: PageSource[] = [
    { physicalPage: 8, printedPage: 4, textSource: "HUMAN_REVIEWED", text: "نص أ", bookEditionId: "edition-fixture", pdfSha256: "a".repeat(64) },
    { physicalPage: 9, printedPage: 5, textSource: "HUMAN_REVIEWED", text: "نص ب", bookEditionId: "edition-fixture", pdfSha256: "a".repeat(64) },
  ];
  const original = packIdentity(base, lesson, pages, defaultOpenAIModels.grounding);
  assert.notEqual(packIdentity(base, lesson, [{ ...pages[0], text: "نص مختلف" }], defaultOpenAIModels.grounding).key, original.key);
  assert.notEqual(packIdentity(base, lesson, pages, "another-grounding-model").key, original.key);
  assert.deepEqual(original.physicalPages, [8, 9]);
});

test("SQLite grounding cache permits one lease, records a reusable pack and maintains private usage accounting", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "openai-cache-test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  migrateProfileDb(join(folder, "private.sqlite3"));
  const store = openAIPilotStore(join(folder, "private.sqlite3"));
  t.after(() => store.close());
  const key = "cache-key";
  assert.equal(store.claim(key, "lease-a"), true);
  assert.equal(store.claim(key, "lease-b"), false);
  assert.equal(store.store(key, "lease-a", JSON.stringify({ id: "only-private-grounding" })), true);
  assert.equal(store.read(key)?.status, "VALID");
  store.event({ requestId: "request-a", teacherId: "teacher-a", operation: "ground", model: defaultOpenAIModels.grounding,
    task: "worksheet", pages: [8], status: "completed", inputTokens: 1000, outputTokens: 100 });
  store.event({ requestId: "request-a", teacherId: "teacher-a", operation: "cache_hit", model: defaultOpenAIModels.grounding,
    task: "worksheet", pages: [8], status: "reused", groundingCacheHit: true, avoidedInputTokens: 1000, avoidedUsd: 0.0006 });
  assert.equal(store.events("teacher-a", "request-a").length, 2);
  assert.deepEqual(store.events("teacher-b", "request-a"), []);
  store.review(key);
  assert.equal(store.read(key)?.status, "NEEDS_REVIEW");
});

test("budget reconciliation retains actual cost when the estimate is exceeded", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "openai-budget-test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  migrateProfileDb(join(folder, "budget.sqlite3"));
  const store = openAIPilotStore(join(folder, "budget.sqlite3"));
  t.after(() => store.close());
  assert.equal(store.reserveBudget("first", 20_000), true);
  assert.throws(() => store.reconcileBudget("first", 25_000), /COST_ESTIMATE_UNDERRUN/);
  assert.equal(store.reserveBudget("second", 975_001), false);
  assert.equal(store.reserveBudget("third", 975_000), true);
});
