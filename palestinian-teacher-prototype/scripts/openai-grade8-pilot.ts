import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { DatabaseSync } from "node:sqlite";
import { checkOpenAIConnectivity, openAIModels, openAIResponses, type OpenAIUsage } from "../server/openai-responses.ts";
import { visualDbPath } from "../server/local/visual-artifacts.ts";
import { defaultConfig } from "../src/lib/generation.ts";
import { GenerationError } from "../src/lib/generation-contract.ts";
import type { Artifact, Task } from "../src/types.ts";

async function probe() {
  process.env.ALLOW_EXTERNAL_TEXTBOOK_AI = "false";
  const model = "gpt-6-luna";
  const reservationId = crypto.randomUUID();
  const path = visualDbPath();
  let attempts = 0;
  let status: number | undefined, requestId: string | undefined;
  let code: string | undefined, type: string | undefined, modelReturned: string | undefined;
  let usage: OpenAIUsage | undefined, result: { ok: boolean } | undefined, classification: string | undefined;
  const safeTag = (value: unknown) => typeof value === "string" && /^[a-z][a-z0-9_]{0,63}$/.test(value) ? value : undefined;
  try {
    const env = await readFile(".env.local", "utf8").catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return "";
      throw error;
    });
    const key = parseEnv(env).OPENAI_API_KEY?.trim();
    if (!key) throw new GenerationError("PROVIDER_CONFIG_MISSING");
    const adapter = openAIResponses(key, async (url, init) => {
      if (attempts !== 0) throw new Error("probe_attempt_limit");
      attempts++;
      const response = await fetch(url, init);
      status = response.status;
      const header = response.headers.get("x-request-id");
      if (header && /^req_[a-zA-Z0-9_-]{1,96}$/.test(header)) requestId = header;
      if (!response.ok) {
        const body = await response.clone().json().catch(() => null);
        code = safeTag(body?.error?.code);
        type = safeTag(body?.error?.type);
      }
      return response;
    });
    result = await checkOpenAIConnectivity(adapter, reservationId, (measured, returned) => {
      usage = measured;
      modelReturned = returned && /^gpt-[a-zA-Z0-9.-]{1,64}$/.test(returned) ? returned : undefined;
    });
  } catch (error) {
    classification = error instanceof GenerationError ? error.code : "probe_local_error";
  }
  let reservation;
  if (attempts || result) {
    const db = new DatabaseSync(path, { readOnly: true });
    try {
      reservation = db.prepare("SELECT status, reserved_microusd, actual_microusd, owner_id IS NOT NULL AND lease_token IS NOT NULL AND lease_expires_at IS NOT NULL AS lease_owned FROM pilot_budget_reservations WHERE request_id=?")
        .get(reservationId);
    } finally { db.close(); }
  }
  if (!classification && (reservation?.status !== "COMPLETED" || !reservation.lease_owned))
    classification = "PROBE_RECONCILIATION_UNVERIFIED";
  console.log(JSON.stringify({ model, modelReturned, status, requestId, code, type, result, classification, usage,
    reservationId, reservation, attempts, textbookPagesSent: 0 }, null, 2));
  if (classification) process.exitCode = 1;
}

async function main() {
  if (process.argv.slice(2).includes("--connectivity")) return probe();
  const key = process.env.OPENAI_API_KEY?.trim();
  if (process.env.AI_PROVIDER !== "openai" || process.env.E2E_MOCK_ONLY === "1")
    throw new GenerationError("Set AI_PROVIDER=openai outside mock-only CI to run this pilot.");
  if (!key) throw new GenerationError("OpenAI provider is not configured. Set OPENAI_API_KEY in .env.local.");
  console.log("OPENAI_API_KEY: configured");
  const models = openAIModels(process.env);
  if (process.env.ALLOW_EXTERNAL_TEXTBOOK_AI !== "true")
    throw new GenerationError("Textbook transmission is disabled. Authorize this edition before setting ALLOW_EXTERNAL_TEXTBOOK_AI=true.");

  const port = process.env.OPENAI_PILOT_PORT ?? "5173";
  if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) throw new GenerationError("invalid_local_port");
  const origin = "http://127.0.0.1:" + port;
  const login = await fetch(origin + "/api/local/session", { method: "POST", redirect: "error",
    headers: { "Content-Type": "application/json", Origin: origin }, body: "{}" });
  const cookie = login.headers.get("set-cookie")?.split(";")[0];
  if (!login.ok || !cookie?.startsWith("teacher_local_session=")) throw new GenerationError("local_pilot_sign_in_failed");
  const headers = { "Content-Type": "application/json", Cookie: cookie, Origin: origin };
  try {
    const ready = await fetch(origin + "/api/dev/grounding/openai-status", { headers, redirect: "error" });
    const status = ready.ok ? await ready.json() : null;
    if (!status?.configured || !status.authorized || JSON.stringify(status.models) !== JSON.stringify(models))
      throw new GenerationError("Start the local app with matching OpenAI pilot settings and an authorized Grade 8 Science profile.");
    const scenarios: { name: string; task: Task; unitId: string; ids: string[]; expectedPages: number[]; changed?: boolean }[] = [
      { name: "worksheet-first", task: "worksheet", unitId: "unit-01", ids: ["lesson-01-01"], expectedPages: [8, 9, 10, 11, 12, 13, 14] },
      { name: "worksheet-repeat", task: "worksheet", unitId: "unit-01", ids: ["lesson-01-01"], expectedPages: [8, 9, 10, 11, 12, 13, 14], changed: true },
      { name: "selected-lessons-exam", task: "exam", unitId: "unit-01", ids: ["lesson-01-01", "lesson-02-01"], expectedPages: [8, 9, 10, 11, 12, 13, 14, 50, 51, 52] },
      { name: "lesson-preparation", task: "lesson_plan", unitId: "unit-04", ids: ["lesson-04-03"], expectedPages: [96, 97, 98, 99, 100] },
    ];
    await mkdir(".ai-cache", { recursive: true, mode: 0o700 });
    const folder = await mkdtemp(".ai-cache/openai-grade8-pilot-");
    for (const { name, task, unitId, ids, expectedPages, changed } of scenarios) {
      const config = { ...defaultConfig(task, ids[0]), lessonIds: ids,
        ...(changed ? { instructions: "استخدم صياغة واضحة وموجزة." } : {}) };
      const reply = await fetch(origin + "/api/grounding/generate", { method: "POST", redirect: "error",
        headers: { ...headers, "X-Generation-Request-Id": crypto.randomUUID() },
        signal: AbortSignal.timeout(720_000),
        body: JSON.stringify({ task, selection: { assignmentId: "official-375efc827963afb6f9", gradeId: "grade-08",
          subjectId: "science", semester: 1, unitId, lessonId: ids[0] }, config }) });
      if (!reply.ok) throw new GenerationError(name + " failed with HTTP " + reply.status);
      const artifact = await reply.json() as Artifact;
      const meta = artifact.generationMeta;
      const provenance = meta?.visualGrounding;
      if (!meta?.cachedGrounding || meta.provider !== "openai" || !provenance ||
        JSON.stringify(provenance.physicalPages) !== JSON.stringify(expectedPages)) throw new GenerationError(name + " has unexpected provenance");
      const ledger = await fetch(origin + "/api/dev/grounding/openai-status?requestId=" + encodeURIComponent(provenance.requestId),
        { headers, redirect: "error" });
      if (!ledger.ok) throw new GenerationError(name + " is missing ledger data");
      const metrics = await ledger.json();
      await writeFile(join(folder, name + ".json"), JSON.stringify({ artifact, metrics }, null, 2) + "\n", { mode: 0o600 });
      if (changed && (!meta.cachedGrounding.groundingCacheHit || metrics.events.some((event: { operation: string }) => event.operation === "ground")))
        throw new GenerationError("Repeat worksheet did not reuse the cached grounding pack.");
      console.log(JSON.stringify({ name, resourceId: artifact.id, requestId: provenance.requestId,
        estimatedCostUsd: metrics.estimatedCostUsd, avoidedGroundingCalls: metrics.avoidedGroundingCalls }));
    }
    console.log("Private artifacts saved in " + folder + ". Manual evidence and answer review is still required.");
  } finally {
    await fetch(origin + "/api/local/logout", { method: "POST", headers, body: "{}", redirect: "error" }).catch(() => {});
  }
}

await main().catch((error) => {
  console.error(error instanceof GenerationError ? error.code : "openai_pilot_failed");
  process.exitCode = 1;
});
