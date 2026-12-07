import { mkdirSync, writeFileSync } from "node:fs";
import { initialSelection } from "../src/data/curriculum.ts";
import { defaultConfig } from "../src/lib/generation.ts";
import type { Task } from "../src/types.ts";
import { GenerationError } from "../src/lib/generation-contract.ts";
import { openAI } from "./openai.ts";
import { generate, retrieveSources, validateRequest } from "./service.ts";

const candidates = [
  { task: "worksheet", lessonIds: ["rational-0"] },
  { task: "exam", lessonIds: ["rational-0", "rational-1"] },
  { task: "lesson_plan", lessonIds: ["rational-2"] },
] satisfies { task: Task; lessonIds: string[] }[];

const edition = "synthetic-math7-s1-u2-v1";
const requests = candidates.map(({ task, lessonIds }) => {
  const lessonId = lessonIds[0];
  const selection = { ...initialSelection, lessonId };
  const config = { ...defaultConfig(task, lessonId), lessonIds };
  const input = validateRequest({ task, selection, config });
  const sources = retrieveSources(input);
  if (sources.length !== lessonIds.length || sources.some((source, index) =>
    !source.synthetic || source.bookEditionId !== edition || source.lessonId !== lessonIds[index]))
    throw new Error(`Candidate source preflight failed for ${task}`);
  return input;
});

if (process.argv.includes("--preflight")) {
  console.log(JSON.stringify({ candidates: requests.map(({ task, config }) => ({ task, lessonIds: config.lessonIds })),
    model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
    keyAvailable: Boolean(process.env.OPENAI_API_KEY?.trim()) }, null, 2));
} else {
  if (process.env.PHASE_3C_LIVE !== "1") throw new Error("Explicit Phase 3C live mode is required.");
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("OPENAI_API_KEY is unavailable to the server process.");
  const model = process.env.OPENAI_MODEL || "gpt-4.1-mini";
  const raw = new URL("../live-ai-review/raw/", import.meta.url);
  // Exclusive creation prevents accidental reruns and concurrent batches.
  mkdirSync(raw, { mode: 0o700 });
  for (const input of requests) {
    const folder = new URL(`${input.task}/`, raw);
    mkdirSync(folder, { mode: 0o700 });
    const save = (name: string, contents: string) =>
      writeFileSync(new URL(name, folder), contents.split(apiKey).join("[REDACTED]"), { mode: 0o600, flag: "wx" });
    const saveJson = (name: string, value: unknown) => save(name, JSON.stringify(value, null, 2) + "\n");
    let received = false;
    const adapter = openAI(apiKey, model, async (url, init) => {
      save("request.json", String(init?.body));
      const requestedAt = new Date().toISOString();
      const started = performance.now();
      const response = await fetch(url, { ...init, redirect: "error" });
      received = true;
      const body = await response.clone().text();
      save("provider-response.txt", body);
      const latencyMs = Math.round(performance.now() - started);
      let reported: { model?: string; usage?: unknown } | null = null;
      try { reported = JSON.parse(body); } catch { /* The exact response is saved above. */ }
      saveJson("usage.json", {
        requestedAt, latencyMs, status: response.status, model: reported?.model ?? model,
        requestId: response.headers.get("x-request-id"), usage: reported?.usage ?? null,
      });
      return response;
    });
    try {
      const artifact = await generate(input, {
        ...adapter,
        async generate(request, sources) {
          const parsed = await adapter.generate(request, sources);
          saveJson("parsed.json", parsed);
          return parsed;
        },
      });
      saveJson("artifact.json", artifact);
      saveJson("validation.json", { status: "PASS" });
      console.log(`${input.task}: saved and structurally valid`);
    } catch (error) {
      const code = error instanceof GenerationError ? error.code : "technical_error";
      saveJson("validation.json", { status: "FAIL", code, providerResponseReceived: received });
      console.error(`${input.task}: ${code}. Stopping without a retry.`);
      process.exitCode = 1;
      break;
    }
  }
}
