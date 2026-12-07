import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { booksHttp } from "../server/curriculum/books.ts";
import { buildTextbookContext } from "../server/curriculum/textbook.ts";
import { defaultLimits } from "../server/curriculum/visual-pilot.ts";
import {
  monthlyExamLiveGenerationEnabled,
  monthlyExamLiveGenerationEnabledFromEnv,
  parseMonthlyExamLiveGenerationFlag,
} from "../server/curriculum/assessment-route.ts";
import { loadServerConfig } from "../server/curriculum/server-config.ts";
import { openAIPilotStore } from "../server/local/openai-ledger.ts";
import { visualDbPath } from "../server/local/visual-artifacts.ts";
import { defaultOpenAIModels, openAIResponses, type ResponsesAdapter } from "../server/openai-responses.ts";
import {
  assessmentResponseSchemaVersion,
  grade8ScienceMonthlyExamResponse,
  monthlyExamPromptCompilerVersion,
  monthlyExamQualityValidatorVersion,
} from "../src/assessment-generation/index.ts";
import { adaptArtifactToAssessmentDocument } from "../src/document-engine/adapter.ts";
import { demoAssessmentProfile } from "../src/document-engine/fixtures.ts";
import { renderAssessmentDocument } from "../src/document-engine/renderer.ts";
import type { Artifact } from "../src/types.ts";
import {
  documentTypeFromSearch,
  examCreateHref,
  isExamCreatePath,
  monthlyExamCreateHref,
  searchWithDocumentType,
} from "../src/lib/creation-route.ts";
import {
  examTypeLabel,
  examTypeOptions,
  isSupportedExamDocumentType,
  supportedExamDocumentType,
} from "../src/lib/exam-types.ts";
import {
  buildLiveTeacherGenerationRequest,
  buildTeacherGenerationRequest,
  monthlyExamConfigForLesson,
} from "../src/lib/generation-request.ts";
import { resolveLiveDocumentType } from "../src/lib/generation-contract.ts";
import { defaultConfig } from "../src/lib/generation.ts";

type BookOptions = NonNullable<Parameters<typeof booksHttp>[4]>;

const generationToken = "55555555-5555-4555-8555-555555555555";

const selection = {
  gradeId: "grade-08",
  subjectId: "science",
  semester: 1,
  assignmentId: "official-375efc827963afb6f9",
  unitId: "unit-01",
  lessonId: "lesson-01-01",
};

/** The exact serialized body intercepted in the teacher UI interaction test. */
const interceptedUiBody: unknown = JSON.parse(
  readFileSync("tests/fixtures/monthly-exam-ui-body.json", "utf8"),
);

function roundTrip<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function monthlyRequest(includeDocumentType = true) {
  const input = {
    task: "exam" as const,
    ...(includeDocumentType ? { documentType: "monthly_exam" as const } : {}),
    selection,
    config: monthlyExamConfigForLesson("lesson-01-01"),
  };
  return includeDocumentType
    ? buildLiveTeacherGenerationRequest(input)
    : buildTeacherGenerationRequest(input);
}

function worksheetRequest() {
  return buildTeacherGenerationRequest({
    task: "worksheet",
    selection,
    config: defaultConfig("worksheet", "lesson-01-01"),
  });
}

function noProviderAdapter(calls: { count: number }): ResponsesAdapter {
  return async () => {
    calls.count++;
    throw Error("provider execution is forbidden in this dry run");
  };
}

function visualOptions(calls: { count: number }) {
  return {
    cachedOpenAI: { models: defaultOpenAIModels, adapter: noProviderAdapter(calls) },
    allowUnreviewed: true,
    authorizedExternalUse: true,
    limits: defaultLimits,
  };
}

function visualOptionsWithAdapter(adapter: ResponsesAdapter) {
  return {
    cachedOpenAI: { models: defaultOpenAIModels, adapter },
    allowUnreviewed: true,
    authorizedExternalUse: true,
    limits: defaultLimits,
  };
}

function fakeMonthlyAdapter(options: {
  profileDb: string;
  calls: { luna: number; terra: number; total: number };
  response?: unknown;
  blockUntil?: Promise<void>;
}): ResponsesAdapter {
  return openAIResponses("fixture", async (_url, init) => {
    const body = JSON.parse(String(init?.body)) as { model?: string; text?: { format?: { name?: string } } };
    if (body.model === defaultOpenAIModels.grounding || body.text?.format?.name === "lesson_grounding_pack") {
      options.calls.terra++;
      throw Error("Terra grounding calls are forbidden on the monthly live route");
    }
    if (body.model !== defaultOpenAIModels.generation) throw Error(`unexpected provider model: ${String(body.model)}`);
    options.calls.luna++;
    options.calls.total++;
    if (options.blockUntil) await options.blockUntil;
    return Response.json({
      status: "completed",
      model: body.model,
      output_text: JSON.stringify(options.response ?? grade8ScienceMonthlyExamResponse),
      output: [],
      usage: { input_tokens: 100, input_tokens_details: { cached_tokens: 0 }, output_tokens: 20 },
    });
  }, { path: visualDbPath(options.profileDb), limitMicroUsd: 1_000_000 });
}

function tableCount(path: string, sql: string): number {
  const db = new DatabaseSync(path, { readOnly: true });
  try { return Number((db.prepare(sql).get() as { n?: number } | undefined)?.n ?? 0); }
  finally { db.close(); }
}

async function post(payload: unknown, options: BookOptions, token = generationToken) {
  const req = Object.assign(Readable.from([JSON.stringify(payload)]), {
    url: "/api/grounding/generate",
    method: "POST",
    socket: { remoteAddress: "127.0.0.1" },
    headers: {
      host: "127.0.0.1", origin: "http://127.0.0.1", "content-type": "application/json",
      "x-generation-request-id": token,
    },
  }) as unknown as IncomingMessage;
  let status = 0;
  let body: Record<string, unknown> = {};
  const res = {
    writeHead(code: number) { status = code; },
    end(value: string) { body = JSON.parse(value) as Record<string, unknown>; },
  } as unknown as ServerResponse;
  await booksHttp(req, res, () => { throw Error("unhandled generation route"); },
    async () => ({ id: "teacher-a", local: true, teachingPairs: ["grade-08/science"] }), options);
  return { status, body };
}

function seedValidCache(target: string) {
  const source = visualDbPath();
  if (!existsSync(source)) return false;
  const sourceDb = new DatabaseSync(source, { readOnly: true });
  const rows = sourceDb.prepare("SELECT cache_key,status,payload,created_at,last_used_at FROM lesson_grounding_cache WHERE status='VALID' AND payload IS NOT NULL").all() as {
    cache_key: string; status: string; payload: string; created_at: string; last_used_at: string;
  }[];
  sourceDb.close();
  const store = openAIPilotStore(target);
  store.close();
  const targetDb = new DatabaseSync(target);
  for (const row of rows) {
    targetDb.prepare("INSERT OR REPLACE INTO lesson_grounding_cache VALUES (?,?,?,?,?,?,?)")
      .run(row.cache_key, row.status, row.payload, null, null, row.created_at, row.last_used_at);
  }
  targetDb.close();
  return rows.length > 0;
}

function zeroLiveBoundaries(path: string) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const count = (table: string) => {
      try { return Number(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.n ?? 0); }
      catch (error) {
        if (/no such table/u.test(String(error))) return 0;
        throw error;
      }
    };
    return {
      provider: count("ai_usage_events"),
      diagnostics: count("provider_response_diagnostics"),
      budget: count("pilot_budget_reservations"),
      artifacts: count("visual_artifacts"),
    };
  } finally { db.close(); }
}

test("monthly canary reads server environment with a safe default", () => {
  assert.deepEqual(
    [undefined, "", "false", "0", "true", "1"].map(parseMonthlyExamLiveGenerationFlag),
    [false, false, false, false, true, true],
  );
  assert.equal(monthlyExamLiveGenerationEnabledFromEnv({ ALLOW_MONTHLY_EXAM_LIVE_GENERATION: "false" }), false);
  assert.equal(monthlyExamLiveGenerationEnabledFromEnv({ ALLOW_MONTHLY_EXAM_LIVE_GENERATION: "1" }), true);
  assert.equal(monthlyExamLiveGenerationEnabled, false);
  assert.deepEqual(loadServerConfig({ ALLOW_MONTHLY_EXAM_LIVE_GENERATION: "true" }), {
    monthlyExamLiveGenerationEnabled: true,
  });
  assert.deepEqual(loadServerConfig({}), { monthlyExamLiveGenerationEnabled: false });
});

test("canary is server-only and loaded through one startup config path", () => {
  const vite = readFileSync("vite.config.ts", "utf8");
  assert.match(vite, /const env = loadEnv\(mode, process\.cwd\(\), serverEnvPrefixes\)/u);
  assert.match(vite, /const serverConfig = loadServerConfig\(env\)/u);
  assert.match(vite, /monthlyExamLiveGenerationEnabled: serverConfig\.monthlyExamLiveGenerationEnabled/u);
  assert.match(vite, /logAssessmentCanaryStartup\(serverConfig, localDevelopment\)/u);
  assert.doesNotMatch(vite, /define:\s*\{/u);
  const http = readFileSync("server/http.ts", "utf8");
  assert.match(http, /serverConfig: ServerConfig = loadServerConfig\(\)/u);
  assert.match(http, /monthlyExamLiveGenerationEnabled: serverConfig\.monthlyExamLiveGenerationEnabled/u);
  assert.match(readFileSync("server/index.ts", "utf8"), /logAssessmentCanaryStartup\(serverConfig, process\.env\.NODE_ENV !== "production"\)/u);
  const configSource = readFileSync("server/curriculum/server-config.ts", "utf8");
  assert.match(configSource, /monthlyExamLiveGenerationEnabled=\$\{String\(config\.monthlyExamLiveGenerationEnabled\)\}/u);
  assert.doesNotMatch(configSource, /OPENAI_API_KEY|Object\.entries\(env\)|console\.log\(env/u);
  const scripts = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };
  assert.match(scripts.scripts["dev:server"], /--env-file-if-exists=\.env\s+--env-file-if-exists=\.env\.local\s/u);
  assert.match(readFileSync(".gitignore", "utf8"), /^\.env\.\*$/mu);
  const canaryLines = readFileSync(".env.local", "utf8").split(/\r?\n/u)
    .filter((line) => line.startsWith("ALLOW_MONTHLY_EXAM_LIVE_GENERATION="));
  assert.deepEqual(canaryLines, ["ALLOW_MONTHLY_EXAM_LIVE_GENERATION=true"]);
  for (const file of ["src/main.tsx", "src/lib/generation-request.ts"]) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /ALLOW_MONTHLY_EXAM_LIVE_GENERATION/u);
  }
});

test("dev:server startup reads the canary from an env file into real process.env config", () => {
  const dir = mkdtempSync(join(tmpdir(), "monthly-config-"));
  try {
    const envPath = join(dir, "canary.env");
    writeFileSync(envPath, "ALLOW_MONTHLY_EXAM_LIVE_GENERATION=true\n");
    const configModule = pathToFileURL(resolve("server/curriculum/server-config.ts")).href;
    const child = spawnSync(process.execPath, [
      "--disable-warning=ExperimentalWarning",
      "--experimental-strip-types",
      `--env-file-if-exists=${envPath}`,
      "--input-type=module",
      "-e",
      `import { loadServerConfig } from ${JSON.stringify(configModule)}; process.stdout.write(String(loadServerConfig().monthlyExamLiveGenerationEnabled));`,
    ], { cwd: process.cwd(), encoding: "utf8" });
    assert.equal(child.status, 0, child.stderr);
    assert.equal(child.stdout.trim(), "true");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("startup config handoff leaves the Worksheet V2.1 route unchanged", () => {
  const books = readFileSync("server/curriculum/books.ts", "utf8");
  assert.match(books, /if \(documentType !== "worksheet"\) throw new GenerationError\("unsupported_document_type"\)/u);
  assert.match(books, /await generateCachedOpenAI\(grounding, resolved\.pdf, settings\.limits, models, adapter, store, principal\.id,/u);
  assert.match(books, /useAssessmentEngine: !options\.resolveGrounding/u);
  assert.doesNotMatch(books, /monthlyExamLiveGenerationEnabledFromEnv/u);
});

test("teacher UI builder sends explicit monthly documentType and leaves worksheets unchanged", () => {
  const monthly = roundTrip(monthlyRequest());
  assert.deepEqual(Object.keys(monthly).sort(), ["config", "documentType", "selection", "task"]);
  assert.equal(monthly.task, "exam");
  assert.equal(monthly.documentType, "monthly_exam");
  assert.equal(resolveLiveDocumentType(monthly), "monthly_exam");

  const worksheet = roundTrip(worksheetRequest());
  assert.equal("documentType" in worksheet, false);
  assert.equal(resolveLiveDocumentType(worksheet), "worksheet");

  const bare = roundTrip(monthlyRequest(false));
  assert.equal("documentType" in bare, false);
  assert.equal(resolveLiveDocumentType(bare), undefined);

  const main = readFileSync("src/main.tsx", "utf8");
  assert.match(main, /setupIntent\(type, curriculumFixtureMode \? selection : officialSelection\)/u);
  assert.match(main, /setup\(\{ task: "exam", documentType: "monthly_exam", selection: curriculumFixtureMode \? selection : officialSelection \}\)/u);
  assert.match(main, /developmentAllowed \? buildTeacherGenerationRequest : buildLiveTeacherGenerationRequest/u);
  assert.doesNotMatch(main, /setup\(type, curriculumFixtureMode \? selection : officialSelection\)/u);
  assert.match(main, /const creationTasks = tasks/u);
  assert.match(main, /monthlyExamCreateHref\(location\.search\)/u);
  assert.match(main, /if \(id === "exam"\) history\.replaceState\(null, "", examCreateHref\(location\.search\)\)/u);
  // SmartSelector forwards lesson/unit coordinates directly; keep the subtype guard.
  assert.match(main, /setupIntent\(requestedTask, \{ \.\.\.officialSelection, lessonId, unitId \}, requestedDocumentType\)/u);
  assert.match(main, /setupIntent\(type, chosen, requestedDocumentType\)/u);
  assert.match(main, /addEventListener\("popstate", syncDocumentTypeFromLocation\)/u);
  assert.match(main, /data-testid="document-type-indicator"/u);
  assert.match(main, /\[monthly-exam\] pre-submit state/u);

  // Route is the only source of truth; no competing documentType state writes.
  assert.match(main, /const documentType = documentTypeFromSearch\(location.search\)/u);
  assert.match(main, /const requestedDocumentType = documentType/u);
  assert.doesNotMatch(main, /setDocumentType\(/u);
  assert.doesNotMatch(main, /setRequestedDocumentType\(/u);

  const setupBody = main.match(/function setup\(\{ task: nextTask[\s\S]*?\n  \}/u)?.[0] ?? "";
  assert.match(setupBody, /nextTask === "exam"[\s\S]*isSupportedExamDocumentType\(nextDocumentType\)/u);
  assert.match(setupBody, /syncRouteDocumentType\(resolvedDocumentType\)/u);

  const setupIntent = main.match(/function setupIntent<[\s\S]*?\n  \}/u)?.[0] ?? "";
  assert.match(setupIntent, /if \(task === "exam"\) setup\(\{ task, documentType, selection \}\)/u);
  assert.match(setupIntent, /else setup\(\{ task, selection \}\)/u);

  const monthlyEntry = main.match(/function openMonthlyExam\(\) \{[\s\S]*?\n  \}/u)?.[0] ?? "";
  assert.match(monthlyEntry, /setRequestedTask\("exam"\)/u);
  assert.match(monthlyEntry, /history.replaceState\(null, "", monthlyExamCreateHref\(location.search\)\)/u);
  assert.doesNotMatch(monthlyEntry, /setDocumentType\(/u);
});

test("exam setup input requires an explicit documentType", () => {
  const main = readFileSync("src/main.tsx", "utf8");
  const input = main.match(/type SetupInput<[\s\S]*?\n\);/u)?.[0] ?? "";
  assert.match(input, /\{ task: "exam"; documentType: LiveDocumentType \| undefined \}/u);
  assert.match(input, /\{ task: Exclude<Task, "exam">; documentType\?: undefined \}/u);
  assert.doesNotMatch(input, /task: Task;\s*selection: S;\s*documentType\?: LiveDocumentType/u);
});

test("monthly create route carries the subtype through query state", () => {
  assert.equal(examCreateHref(), "/app/create/exam");
  assert.equal(examCreateHref("?documentType=monthly_exam"), "/app/create/exam");
  assert.equal(monthlyExamCreateHref(), "/app/create/exam?documentType=monthly_exam");
  assert.equal(
    monthlyExamCreateHref("?grade=grade-08&subject=science"),
    "/app/create/exam?grade=grade-08&subject=science&documentType=monthly_exam",
  );
  assert.equal(documentTypeFromSearch("?documentType=monthly_exam"), "monthly_exam");
  assert.equal(documentTypeFromSearch("?grade=grade-08"), undefined);
  assert.equal(searchWithDocumentType("?grade=grade-08&documentType=monthly_exam"), "?grade=grade-08");
  assert.equal(isExamCreatePath("/app/create/exam"), true);
  assert.equal(isExamCreatePath("/create/exam"), true);
  assert.equal(isExamCreatePath("/app/create/worksheet"), false);
});

test("exam type mapping exposes school assessments and preserves monthly", () => {
  assert.deepEqual(examTypeOptions.map((option) => option.value), [
    "daily_exam", "monthly_exam", "daily_exam_2", "midterm_exam", "final_exam",
  ]);
  assert.deepEqual(examTypeOptions.map((option) => option.labelAr), [
    "يومي 1", "اختبار شهري", "يومي 2", "اختبار نصفي", "اختبار نهائي",
  ]);
  assert.deepEqual(examTypeOptions.map((option) => option.enabled), [true, true, true, false, true]);
  assert.equal(supportedExamDocumentType, "monthly_exam");
  assert.equal(examTypeLabel("monthly_exam"), "اختبار شهري");
  assert.equal(examTypeLabel("midterm_exam"), "اختبار نصفي");
  assert.equal(examTypeLabel("final_exam"), "اختبار نهائي");
  assert.equal(examTypeLabel(undefined), undefined);
  assert.equal(isSupportedExamDocumentType("monthly_exam"), true);
  assert.equal(isSupportedExamDocumentType("midterm_exam"), false);
  assert.equal(isSupportedExamDocumentType("final_exam"), true);

  const main = readFileSync("src/main.tsx", "utf8");
  assert.match(main, /examTypeOptions\.filter\([\s\S]*?\.map\(\(option\) =>/u);
  assert.match(main, /onChange=\{\(\) => selectExamType\(option\.value\)\}/u);
  assert.match(main, /disabled=\{!option\.enabled \|\| busy\}/u);
  assert.match(main, /قريبًا/u);
  assert.doesNotMatch(main, /value=\{option\.value\}/u);
  assert.match(main, /!curriculumFixtureMode && !developmentAllowed && task === "exam" && !documentType/u);
});

test("config edits and return-to-settings never clear the create-page document type", () => {
  const main = readFileSync("src/main.tsx", "utf8");
  const configStart = main.indexOf('{page === "config" && (');
  const configEnd = main.indexOf('{page === "editor" && artifact && (', configStart);
  assert.ok(configStart >= 0 && configEnd > configStart);
  const configPage = main.slice(configStart, configEnd);
  assert.match(configPage, /data-testid="document-type-indicator"/u);
  assert.match(configPage, /exam-type-picker/u);
  assert.match(configPage, /نوع الاختبار:/u);
  assert.match(configPage, /examTypeLabel\(documentType\)/u);
  assert.doesNotMatch(configPage, /setDocumentType\(/u);
  assert.doesNotMatch(configPage, /setRequestedDocumentType\(/u);
  // The compact wizard keeps the task back-link in fixture mode and returns
  // real teachers to tools; whitespace is not part of the route contract.
  assert.match(configPage, /onClick=\{\(\)\s*=>\s*setPage\("task"\)\}/u);
  assert.match(configPage, /onClick=\{\(\)\s*=>\s*go\("tools"\)\}/u);
  assert.match(main, /onClick=\{\(\) => setFailure\(null\)\}/u);
  assert.doesNotMatch(main.match(/onClick=\{\(\) => setFailure\(null\)\}[\s\S]{0,120}/u)?.[0] ?? "", /setDocumentType\(/u);
  assert.match(main, /artifact\.generationMeta\?\.assessmentEngine\?\.documentType === "monthly_exam"/u);
  assert.match(main, /searchWithDocumentType\(location.search, nextType\)/u);
  assert.doesNotMatch(main, /setTask\(artifact\.type\);[\s\S]{0,160}setDocumentType\(/u);
});

test("live request builder blocks a bare exam before any POST and keeps worksheets unchanged", () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => {
    throw Error("network is forbidden in this offline UI guard test");
  }) as typeof fetch;
  try {
    assert.throws(() => buildLiveTeacherGenerationRequest({
      task: "exam",
      selection,
      config: monthlyExamConfigForLesson("lesson-01-01"),
    }), /document_type_required/u);
    assert.throws(() => buildLiveTeacherGenerationRequest({
      task: "exam",
      documentType: "worksheet",
      selection,
      config: monthlyExamConfigForLesson("lesson-01-01"),
    }), /document_type_required/u);

    const monthly = roundTrip(monthlyRequest());
    assert.equal(monthly.task, "exam");
    assert.equal(monthly.documentType, "monthly_exam");
    assert.deepEqual(monthly.config.lessonIds, ["lesson-01-01"]);
    assert.equal(monthly.config.target, 20);
    assert.equal(monthly.config.duration, 35);
    assert.equal(monthly.config.difficulty, "متوازن");

    const worksheet = roundTrip(buildLiveTeacherGenerationRequest({
      task: "worksheet",
      selection,
      config: defaultConfig("worksheet", "lesson-01-01"),
    }));
    assert.equal("documentType" in worksheet, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("same server parser validates the exact serialized UI monthly payload", () => {
  assert.deepEqual(interceptedUiBody, monthlyRequest());
  const monthly = buildTextbookContext(roundTrip(interceptedUiBody), true);
  assert.equal(monthly.input.task, "exam");
  assert.equal(monthly.input.documentType, "monthly_exam");
  assert.deepEqual(monthly.config.lessonIds, ["lesson-01-01"]);
  assert.equal(monthly.config.target, 20);
  assert.equal(monthly.config.duration, 35);
  assert.equal(monthly.config.difficulty, "متوازن");

  const worksheet = buildTextbookContext(roundTrip(worksheetRequest()), true);
  assert.equal(resolveLiveDocumentType(worksheet.input), "worksheet");
});

test("flag OFF blocks the exact UI monthly payload before grounding or any provider", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "monthly-ui-off-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let resolverCalls = 0;
  const providerCalls = { count: 0 };
  const result = await post(roundTrip(interceptedUiBody), {
    profileDb: join(dir, "profiles.sqlite3"),
    monthlyExamLiveGenerationEnabled: false,
    visual: visualOptions(providerCalls),
    resolveGrounding: () => { resolverCalls++; throw Error("flag-off must block before grounding"); },
  });
  assert.deepEqual(result, { status: 403, body: { error: "monthly_exam_disabled" } });
  assert.equal(resolverCalls, 0);
  assert.equal(providerCalls.count, 0);
});

test("flag ON reaches fake Luna once through the exact UI body and persists a monthly artifact", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "monthly-ui-on-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const profileDb = join(dir, "profiles.sqlite3");
  const artifactsDb = visualDbPath(profileDb);
  if (!seedValidCache(artifactsDb)) { t.skip("no installed cached GroundingPack"); return; }

  const calls = { luna: 0, terra: 0, total: 0 };
  const adapter = fakeMonthlyAdapter({ profileDb, calls });
  const options = {
    profileDb,
    monthlyExamLiveGenerationEnabled: true,
    visual: visualOptionsWithAdapter(adapter),
  };
  const result = await post(roundTrip(interceptedUiBody), options);
  assert.equal(result.status, 200, JSON.stringify(result.body));
  const artifact = result.body as unknown as Artifact;
  assert.equal(artifact.type, "exam");
  assert.equal(artifact.title.includes("اختبار شهري"), true);
  const meta = artifact.generationMeta!;
  assert.equal(meta.artifactState, "DRAFT");
  assert.equal(meta.reviewStatus, "HUMAN_REVIEW_REQUIRED");
  const engine = meta.assessmentEngine!;
  assert.equal(engine.documentType, "monthly_exam");
  assert.equal(engine.compilerVersion, monthlyExamPromptCompilerVersion);
  assert.equal(engine.qualityValidatorVersion, monthlyExamQualityValidatorVersion);
  assert.equal(engine.responseSchemaVersion, assessmentResponseSchemaVersion);
  assert.equal(engine.adapterVersion, "assessment-response-adapter-v2.1");
  assert.equal(engine.blueprintSections, 3);
  assert.notEqual(engine.validationStatus, "FAIL");
  assert.deepEqual(calls, { luna: 1, terra: 0, total: 1 });

  assert.equal(tableCount(artifactsDb,
    `SELECT COUNT(*) AS n FROM ai_usage_events WHERE operation='generate' AND model='${defaultOpenAIModels.generation}'`), 1);
  assert.equal(tableCount(artifactsDb, "SELECT COUNT(*) AS n FROM ai_usage_events WHERE operation='ground'"), 0);
  assert.equal(tableCount(artifactsDb, "SELECT COUNT(*) AS n FROM pilot_budget_reservations WHERE status='COMPLETED'"), 1);
  assert.equal(tableCount(artifactsDb, "SELECT COUNT(*) AS n FROM visual_artifacts"), 1);
  const db = new DatabaseSync(artifactsDb, { readOnly: true });
  const logical = db.prepare("SELECT status,artifact_id FROM logical_generation_requests WHERE generation_request_id=?").get(generationToken) as
    { status: string; artifact_id: string } | undefined;
  db.close();
  assert.equal(logical?.status, "COMPLETED");
  assert.equal(logical?.artifact_id, artifact.id);

  const document = adaptArtifactToAssessmentDocument(artifact, {
    template: "monthly_exam",
    profile: demoAssessmentProfile,
  });
  const html = renderAssessmentDocument(document, "STUDENT", demoAssessmentProfile);
  assert.match(html, /اختبار شهري/u);
  assert.match(html, /السؤال الأول/u);
  assert.match(html, /السؤال الثاني/u);
  assert.doesNotMatch(html, /نشاط\s*[（(]/u);

  const replay = await post(roundTrip(interceptedUiBody), options);
  assert.equal(replay.status, 200);
  assert.deepEqual(replay.body, result.body);
  assert.deepEqual(calls, { luna: 1, terra: 0, total: 1 });
});

test("flag ON with a missing cached pack blocks before the monthly blueprint", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "monthly-ui-missing-pack-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const profileDb = join(dir, "profiles.sqlite3");
  const artifactsDb = visualDbPath(profileDb);
  openAIPilotStore(artifactsDb).close();
  const providerCalls = { count: 0 };
  const result = await post(roundTrip(monthlyRequest()), {
    profileDb,
    monthlyExamLiveGenerationEnabled: true,
    visual: visualOptions(providerCalls),
  });
  assert.equal(result.status, 422);
  assert.deepEqual(result.body, { error: "cached_grounding_pack_missing" });
  assert.equal(providerCalls.count, 0);
  assert.deepEqual(zeroLiveBoundaries(artifactsDb), { provider: 0, diagnostics: 0, budget: 0, artifacts: 0 });
});

test("flag ON never infers a monthly exam from bare task exam", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "monthly-ui-bare-exam-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const profileDb = join(dir, "profiles.sqlite3");
  const artifactsDb = visualDbPath(profileDb);
  openAIPilotStore(artifactsDb).close();
  const providerCalls = { count: 0 };
  const resolverCalls = { count: 0 };
  const result = await post(roundTrip(monthlyRequest(false)), {
    profileDb,
    monthlyExamLiveGenerationEnabled: true,
    visual: visualOptions(providerCalls),
    resolveGrounding: () => {
      resolverCalls.count++;
      throw Error("bare exam must block before grounding");
    },
  });
  assert.equal(result.status, 400);
  assert.deepEqual(result.body, { error: "unsupported_document_type" });
  assert.equal(resolverCalls.count, 0);
  assert.equal(providerCalls.count, 0);
  assert.deepEqual(zeroLiveBoundaries(artifactsDb), { provider: 0, diagnostics: 0, budget: 0, artifacts: 0 });
});

test("monthly live route reuses the guarded provider path without a dry-run terminal", () => {
  const books = readFileSync("server/curriculum/books.ts", "utf8");
  assert.match(books, /planMonthlyExamLiveRouteFromScope/u);
  assert.match(books, /monthlyExamPlan: plan/u);
  assert.match(books, /singleGenerationAttempt: true/u);
  assert.doesNotMatch(books, /The frozen canary stops here/u);
  assert.doesNotMatch(books, /expected: "task=exam;documentType=monthly_exam;status=READY"/u);
  const cached = readFileSync("server/curriculum/cached-openai.ts", "utf8");
  assert.match(cached, /monthlyExamPlan/u);
  assert.match(cached, /generateMonthlyExam/u);
  assert.match(cached, /reconcileMonthlyExamResponse/u);
  assert.match(cached, /liveRouteGates\(\{ response: value, plan, pack, grade, subject \}\)/u);
  const components = readFileSync("src/components.tsx", "utf8");
  assert.match(components, /assessmentDocumentType === "monthly_exam"/u);
  assert.match(components, /template: assessmentDocumentType/u);
});

test("flag ON with an invalid cached pack blocks before any provider", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "monthly-ui-invalid-pack-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const profileDb = join(dir, "profiles.sqlite3");
  const artifactsDb = visualDbPath(profileDb);
  if (!seedValidCache(artifactsDb)) { t.skip("no installed cached GroundingPack"); return; }
  const db = new DatabaseSync(artifactsDb);
  db.prepare("UPDATE lesson_grounding_cache SET payload=? WHERE status='VALID'").run(JSON.stringify({ broken: true }));
  db.close();

  const calls = { luna: 0, terra: 0, total: 0 };
  const result = await post(roundTrip(interceptedUiBody), {
    profileDb,
    monthlyExamLiveGenerationEnabled: true,
    visual: visualOptionsWithAdapter(fakeMonthlyAdapter({ profileDb, calls })),
  });
  assert.equal(result.status, 422, JSON.stringify(result.body));
  assert.equal(result.body.error, "cached_grounding_pack_missing", JSON.stringify(result.body));
  assert.deepEqual(calls, { luna: 0, terra: 0, total: 0 });
  assert.deepEqual(zeroLiveBoundaries(artifactsDb), { provider: 0, diagnostics: 0, budget: 0, artifacts: 0 });
});

test("flag ON with an invalid provider response persists no monthly artifact", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "monthly-ui-invalid-response-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const profileDb = join(dir, "profiles.sqlite3");
  const artifactsDb = visualDbPath(profileDb);
  if (!seedValidCache(artifactsDb)) { t.skip("no installed cached GroundingPack"); return; }
  const invalid = JSON.parse(JSON.stringify(grade8ScienceMonthlyExamResponse)) as typeof grade8ScienceMonthlyExamResponse;
  invalid.metadata!.documentType = "worksheet";
  const calls = { luna: 0, terra: 0, total: 0 };
  const token = "66666666-6666-4666-8666-666666666666";
  const result = await post(roundTrip(interceptedUiBody), {
    profileDb,
    monthlyExamLiveGenerationEnabled: true,
    visual: visualOptionsWithAdapter(fakeMonthlyAdapter({ profileDb, calls, response: invalid })),
  }, token);
  assert.equal(result.status, 502, JSON.stringify(result.body));
  assert.equal(result.body.error, "invalid_output", JSON.stringify(result.body));
  assert.deepEqual(calls, { luna: 1, terra: 0, total: 1 });
  assert.equal(zeroLiveBoundaries(artifactsDb).artifacts, 0);
  assert.equal(tableCount(artifactsDb,
    "SELECT COUNT(*) AS n FROM ai_usage_events WHERE json_extract(event,'$.status')='invalid_output'"), 1);
  const db = new DatabaseSync(artifactsDb, { readOnly: true });
  const logical = db.prepare("SELECT status FROM logical_generation_requests WHERE generation_request_id=?").get(token) as
    { status: string } | undefined;
  db.close();
  assert.equal(logical?.status, "FAILED");
});

test("duplicate in-flight monthly requests are protected", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "monthly-ui-in-flight-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const profileDb = join(dir, "profiles.sqlite3");
  const artifactsDb = visualDbPath(profileDb);
  if (!seedValidCache(artifactsDb)) { t.skip("no installed cached GroundingPack"); return; }
  let release!: () => void;
  const blockUntil = new Promise<void>((resolve) => { release = resolve; });
  const calls = { luna: 0, terra: 0, total: 0 };
  const options = {
    profileDb,
    monthlyExamLiveGenerationEnabled: true,
    visual: visualOptionsWithAdapter(fakeMonthlyAdapter({ profileDb, calls, blockUntil })),
  };
  const token = "77777777-7777-4777-8777-777777777777";
  const first = post(roundTrip(interceptedUiBody), options, token);
  for (let attempt = 0; attempt < 20 && calls.luna === 0; attempt++)
    await new Promise<void>((resolve) => setTimeout(resolve, 5));
  assert.equal(calls.luna, 1);
  const duplicate = await post(roundTrip(interceptedUiBody), options, token);
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error, "REQUEST_ALREADY_IN_PROGRESS");
  release();
  const completed = await first;
  assert.equal(completed.status, 200, JSON.stringify(completed.body));
  assert.deepEqual(calls, { luna: 1, terra: 0, total: 1 });
  assert.equal(tableCount(artifactsDb, "SELECT COUNT(*) AS n FROM visual_artifacts"), 1);
});
