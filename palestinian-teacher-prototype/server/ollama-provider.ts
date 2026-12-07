import { readFile } from "node:fs/promises";
import { request } from "node:http";
import { GenerationError, sectionTypes, timedSections } from "../src/lib/generation-contract.ts";
import { strictObject } from "./curriculum/context.ts";
import { visualInstructions, visualSchema, type AIProvider, type ModelUsage, type VisualModelInput } from "./visual-provider.ts";

type LocalRequest = (path: string, payload?: object, timeout?: number) => Promise<{ status: number; data: unknown }>;
const fail = (code: string): never => { throw new GenerationError(code); };
const record = (value: unknown) => (value ?? {}) as Record<string, unknown>;
const number = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
const milliseconds = (value: unknown) => number(value) === undefined ? undefined : Math.round(Number(value) / 1e6);

function directRequest(origin: URL): LocalRequest {
  return (path, payload, timeout = 4000) => new Promise((done, reject) => {
    const body = payload && JSON.stringify(payload);
    // Connect directly to a literal loopback address. No environment proxy or redirects.
    const req = request(new URL(path, origin), {
      agent: false, method: body ? "POST" : "GET", signal: AbortSignal.timeout(timeout),
      headers: body ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } : undefined,
    }, (res) => {
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > 4 * 1024 * 1024) req.destroy(new Error("Local response too large"));
        else chunks.push(chunk);
      });
      res.on("error", reject);
      res.on("end", () => {
        let data: unknown;
        try { data = JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown; } catch { /* rejected by caller */ }
        done({ status: res.statusCode ?? 0, data });
      });
    });
    req.on("error", reject);
    req.end(body);
  });
}

export function ollamaVisualProvider(base: string, model: string, transport?: LocalRequest) {
  let origin: URL;
  try { origin = new URL(base); } catch { return fail("ollama_invalid_config"); }
  if (origin.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(origin.hostname) ||
    origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash ||
    !/^[a-z0-9][a-z0-9._-]*:[a-z0-9][a-z0-9._-]*$/i.test(model) || /cloud/i.test(model))
    return fail("ollama_invalid_config");
  origin.hostname = "127.0.0.1";
  const local = transport ?? directRequest(origin);

  async function health() {
    const get = async (path: string, payload?: object) => {
      try { return await local(path, payload); } catch { return fail("ollama_unreachable"); }
    };
    const version = await get("/api/version");
    const versionString = record(version.data).version;
    if (version.status !== 200 || typeof versionString !== "string" || !/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(versionString)) return fail("ollama_unreachable");
    const [major, minor, patch] = versionString.split(".").map((part) => parseInt(part, 10));
    if (/^qwen3-vl:/i.test(model) && major === 0 && (minor < 12 || (minor === 12 && patch < 7)))
      return fail("ollama_version_unsupported");
    const list = await get("/api/tags");
    const models = record(list.data).models;
    if (list.status !== 200 || !Array.isArray(models)) return fail("ollama_unreachable");
    const installed = models.map(record).find((entry) => entry.name === model || entry.model === model);
    if (!installed) return fail("ollama_model_missing");
    if (installed.remote_host || installed.remote_model || !number(installed.size)) return fail("ollama_remote_model");
    const shown = await get("/api/show", { model });
    const details = record(shown.data);
    if (shown.status !== 200) return fail("ollama_model_missing");
    if (details.remote_host || details.remote_model) return fail("ollama_remote_model");
    if (!Array.isArray(details.capabilities) || !details.capabilities.includes("vision")) return fail("ollama_model_not_vision");
    return { provider: "ollama", model, execution: "LOCAL", version: versionString, modelBytes: number(installed.size) };
  }

  async function chat(instructions: string, content: string, imagePaths: string[], format: object, usage: (value: ModelUsage) => void) {
    const images = await Promise.all(imagePaths.map(async (path) => (await readFile(path)).toString("base64")));
    let response;
    try {
      response = await local("/api/chat", {
        model, stream: false, think: false, truncate: false, shift: false, format, keep_alive: 0,
        options: { temperature: 0, num_ctx: 24576, num_predict: 6000 },
        messages: [{ role: "system", content: instructions }, { role: "user", content, images }],
      }, 300_000);
    } catch (error) {
      return fail(error instanceof Error && error.name === "AbortError" ? "ai_timeout" : "model_error");
    }
    if (response.status !== 200) return fail("model_error");
    const result = record(response.data);
    usage({ inputTokens: number(result.prompt_eval_count), outputTokens: number(result.eval_count), cost: 0,
      modelLoadMs: milliseconds(result.load_duration), modelGenerationMs: milliseconds(result.eval_duration),
      modelTotalMs: milliseconds(result.total_duration) });
    const output = record(result.message).content;
    if (result.done !== true || result.done_reason === "length" || typeof output !== "string") return fail("invalid_output");
    try { return JSON.parse(output) as unknown; } catch { return fail("invalid_output"); }
  }

  const provider: AIProvider & { health: typeof health } = {
    name: "ollama", model, health,
    async generate(input: VisualModelInput, repair, usage) {
      await health();
      const plan = input.request.task === "lesson_plan";
      const content = JSON.stringify({
        task: input.request.task, configuration: input.request.config, lessons: input.lessons,
        ...(plan ? { requiredSections: sectionTypes, timedSections } : {}),
        pages: input.pages.map(({ physicalPage, printedPage, text, textSource }, index) =>
          ({ imageNumber: index + 1, physicalPage, printedPage, textSource, text })),
      });
      return chat(visualInstructions + " Images correspond in order to the numbered pages." +
        (repair ? " The previous response failed validation. Recheck all required fields, counts, marks, lesson IDs, citations and timing." : ""),
      content, input.pages.map((page) => page.imagePath), visualSchema(plan), usage);
    },
  };

  async function readPage(page: number, imagePath: string, usage: (value: ModelUsage) => void) {
    await health();
    const fields = ["mainTopics", "importantTerms", "facts", "visibleTables", "visibleFigures", "scientificNotation"];
    const schema = strictObject({ page: { type: "integer" }, ...Object.fromEntries(fields.map((key) =>
      [key, { type: "array", items: { type: "string" } }])) });
    const result = record(await chat(
      "Read the supplied single textbook image. Return short semantic observations in Arabic. Do not transcribe the page or infer unseen content. Preserve numbers and notation. Use empty arrays for absent features.",
      JSON.stringify({ page }), [imagePath], schema, usage));
    if (result.page !== page || fields.some((key) => !Array.isArray(result[key]) || (result[key] as unknown[]).some((item) => typeof item !== "string")))
      return fail("invalid_output");
    return result;
  }
  return { ...provider, readPage };
}
