import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { booksHttp } from "../server/curriculum/books.ts";
import { cachedLessonPackKeys } from "../server/curriculum/cached-lesson-source.ts";
import { generationProviderReadiness, serverEnvPrefixes } from "../server/curriculum/provider-readiness.ts";
import { textbookRepository } from "../server/curriculum/textbook.ts";
import { resolveVisualGrounding, visualPilotSettings } from "../server/curriculum/visual-pilot.ts";
import { visualDbPath } from "../server/local/visual-artifacts.ts";
import { defaultConfig } from "../src/lib/generation.ts";
import { failureMessage } from "../src/lib/providers.ts";
import { syntheticGrounding } from "./fixtures/synthetic-success.ts";

const providerKey = "unit-test-only-not-a-real-key";
const configuredEnv = {
  AI_PROVIDER: "openai",
  ALLOW_EXTERNAL_TEXTBOOK_AI: "true",
  OPENAI_API_KEY: providerKey,
  OPENAI_GENERATION_MODEL: "gpt-6-luna",
  OPENAI_GROUNDING_MODEL: "gpt-6.1-terra",
  OPENAI_FALLBACK_MODEL: "gpt-6.1-terra",
};
const selection = { assignmentId: "official-375efc827963afb6f9", gradeId: "grade-08", subjectId: "science",
  semester: 1, unitId: "unit-01", lessonId: "lesson-01-01" } as const;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

async function postWithoutProvider(profileDb: string) {
  const req = Object.assign(Readable.from([JSON.stringify({ task: "worksheet", selection, config: defaultConfig("worksheet", "lesson-01-01") })]), {
    url: "/api/grounding/generate", method: "POST", socket: { remoteAddress: "127.0.0.1" },
    headers: { host: "127.0.0.1", origin: "http://127.0.0.1", "content-type": "application/json",
      "x-generation-request-id": "33333333-3333-4333-8333-333333333333" },
  }) as unknown as IncomingMessage;
  let status = 0;
  let body: Record<string, unknown> = {};
  const res = {
    writeHead(code: number) { status = code; },
    end(value: string) { body = JSON.parse(value) as Record<string, unknown>; },
  } as unknown as ServerResponse;
  await booksHttp(req, res, () => { throw Error("unhandled worksheet route"); },
    async () => ({ id: "teacher-a", local: true, teachingPairs: ["grade-08/science"] }),
    { visual: undefined, profileDb });
  return { status, body };
}

test("provider configured enables the worksheet route; absent provider returns the safe Arabic error", async (t) => {
  const ready = generationProviderReadiness(configuredEnv);
  assert.equal(ready.status, "PASS");
  assert.equal(ready.provider, "openai");
  assert.equal(ready.configured, "YES");
  assert.equal(ready.credentialPresent, "YES");
  assert.equal(ready.generationModel, "gpt-6-luna");
  assert.deepEqual(ready.reasons, []);
  assert.notEqual(visualPilotSettings(configuredEnv, true, false)?.cachedOpenAI?.adapter, undefined);

  const absent = generationProviderReadiness({ ...configuredEnv, AI_PROVIDER: undefined,
    ALLOW_EXTERNAL_TEXTBOOK_AI: undefined, OPENAI_API_KEY: undefined, OPENAI_GENERATION_MODEL: undefined });
  assert.equal(absent.status, "FAIL");
  assert.equal(absent.configured, "NO");
  assert.equal(absent.credentialPresent, "NO");
  assert.equal(failureMessage.provider_unconfigured, "خدمة الإنشاء غير مهيأة.");

  const dir = mkdtempSync(join(tmpdir(), "provider-absent-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const gateway = await postWithoutProvider(join(dir, "profiles.sqlite3"));
  assert.equal(gateway.status, 503);
  assert.deepEqual(gateway.body, { error: "provider_unconfigured" });
});

test("server credential is never part of browser sources, client config or readiness output", () => {
  assert.ok(serverEnvPrefixes.includes("OPENAI_API_KEY"));
  assert.equal(serverEnvPrefixes.some((prefix) => prefix.startsWith("VITE_") && prefix.includes("OPENAI")), false);
  for (const file of sourceFiles("src")) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /OPENAI_API_KEY/);
  }
  const config = readFileSync("vite.config.ts", "utf8");
  assert.doesNotMatch(config, /VITE_OPENAI_API_KEY/);
  assert.doesNotMatch(config, /define:\s*\{/);
  assert.doesNotMatch(JSON.stringify(generationProviderReadiness(configuredEnv)), /unit-test-only-not-a-real-key/);
  assert.doesNotMatch(readFileSync("scripts/check-generation-provider-readiness.ts", "utf8"), /JSON\.stringify\(env/);
});

test("installed lesson resolves to a HIT / VALID GroundingPack with no provider call", { skip: !existsSync(visualDbPath()) }, () => {
  const repository = textbookRepository();
  const scope = resolveVisualGrounding({ task: "worksheet", selection, config: defaultConfig("worksheet", "lesson-01-01") }, true, repository);
  assert.equal(repository.getLessonReviewReadiness("lesson-01-01").lessonGroundingReady, true);
  const keys = cachedLessonPackKeys(scope, visualDbPath());
  assert.deepEqual(Object.keys(keys), ["lesson-01-01"]);

  const db = new DatabaseSync(visualDbPath(), { readOnly: true });
  try {
    const row = db.prepare("SELECT status,payload FROM lesson_grounding_cache WHERE cache_key=?").get(keys["lesson-01-01"]);
    assert.equal(String(row?.status), "VALID");
    const pack = JSON.parse(String(row?.payload)) as { provider: string; model: string };
    assert.equal(pack.provider, "openai");
    assert.equal(pack.model, "gpt-6.1-terra");
  } finally { db.close(); }
});

test("missing GroundingPack maps to the not-ready Arabic error and blocks before any provider call", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "provider-miss-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "empty.sqlite3");
  const emptyDb = new DatabaseSync(path);
  emptyDb.exec("CREATE TABLE lesson_grounding_cache (cache_key TEXT, payload TEXT, status TEXT, created_at TEXT)");
  emptyDb.close();

  assert.throws(() => cachedLessonPackKeys(syntheticGrounding(), path,
    { getLessonReviewReadiness: () => ({ lessonGroundingReady: true }) }), /cached_grounding_pack_missing/);
  assert.equal(failureMessage.cached_grounding_pack_missing, "المصدر غير جاهز للتوليد بعد");

  const cached = readFileSync("server/curriculum/cached-openai.ts", "utf8");
  const missing = cached.indexOf('return fail("cached_grounding_pack_missing")');
  assert.ok(missing >= 0);
  assert.ok(missing < cached.indexOf('await call("ground"'), "missing pack must fail before Terra grounding");
  const pinned = cached.match(/if \(pinnedCacheKey\) \{[\s\S]*?return stored;/)?.[0] ?? "";
  assert.match(pinned, /operation: "cache_hit"/);
  assert.doesNotMatch(pinned, /input_image|renderVisualPage|await adapter/);
  assert.match(cached, /for \(const lesson of scope\.lessons\) packs\.push\(await loadPack\(lesson\)\);[\s\S]*?await call\("generate"/);
});

test("worksheet gateway has no Nuqta, Terra or PDF-rendering grounding route", () => {
  const books = readFileSync("server/curriculum/books.ts", "utf8");
  assert.doesNotMatch(books, /nuqtaProvider|buildBundle|grounding-source/);
  const keys = readFileSync("server/curriculum/cached-lesson-source.ts", "utf8");
  assert.match(keys, /lessonGroundingReady/);
  assert.match(keys, /status='VALID'/);
  const config = readFileSync("vite.config.ts", "utf8");
  assert.doesNotMatch(config, /renderPage:\s*renderVisualPage/);
});
