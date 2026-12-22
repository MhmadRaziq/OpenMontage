import OpenAI from "openai";
import type { ResponseCreateParamsNonStreaming } from "openai/resources/responses/responses";
import { GenerationError } from "../src/lib/generation-contract.ts";
import { strictObject } from "./curriculum/context.ts";
import { executeGuardedOpenAIRequest } from "./local/guarded-openai.ts";
import { estimatedUsd, openAIPilotStore } from "./local/openai-ledger.ts";
import { visualDbPath } from "./local/visual-artifacts.ts";
import { readFile } from "node:fs/promises";
import { estimateVisionRequestMaxCost } from "./local/vision-cost-profile.ts";

export const defaultOpenAIModels = { generation: "gpt-6-luna", grounding: "gpt-6.1-terra", fallback: "gpt-6.1-terra" };
export type OpenAIModels = typeof defaultOpenAIModels;
export function openAIModels(env: Record<string, string | undefined>): OpenAIModels {
  return { generation: env.OPENAI_GENERATION_MODEL || defaultOpenAIModels.generation,
    grounding: env.OPENAI_GROUNDING_MODEL || defaultOpenAIModels.grounding,
    fallback: env.OPENAI_FALLBACK_MODEL || defaultOpenAIModels.fallback };
}

export type OpenAIUsage = { inputTokens?: number; cachedInputTokens?: number; outputTokens?: number };
export type ResponsesCall = {
  model: string; instructions: string; input: ResponseCreateParamsNonStreaming["input"];
  schema: Record<string, unknown>; name: string; outputLimit: number; cacheKey?: string; generationRequestId?: string; groundingAttemptId?:string; imagePaths?: string[];
};
/** Safe, non-content provider metadata passed back to the ledger for diagnostics. */
export type ResponsesMeasuredMetadata = {
  providerRequestId?: string;
  httpStatus?: number;
  providerStatus?: string;
  incompleteReason?: string;
};
export type ResponsesAdapter = (call: ResponsesCall, measured: (usage: OpenAIUsage, responseModel?: string, metadata?: ResponsesMeasuredMetadata) => void) => Promise<unknown>;

export function classifyOpenAIError(error: unknown): string {
  if (error instanceof OpenAI.APIConnectionTimeoutError) return "TIMEOUT";
  if (error instanceof OpenAI.APIConnectionError) return "NETWORK_ERROR";
  if (!(error instanceof OpenAI.APIError)) return "UNKNOWN_PROVIDER_ERROR";
  if (error.status === 401) return "AUTH_INVALID";
  if (error.status === 403) return "PERMISSION_DENIED";
  if (error.status === 404) return error.code === "model_not_found" ? "MODEL_NOT_FOUND" : "INVALID_REQUEST";
  if (error.status === 429) {
    const kinds: Record<string, string> = { credit_balance_exhausted: "CREDIT_BALANCE_EXHAUSTED",
      project_spend_limit_exceeded: "PROJECT_SPEND_LIMIT_REACHED", organization_spend_limit_exceeded: "ORGANIZATION_SPEND_LIMIT_REACHED",
      organization_usage_limit_exceeded: "USAGE_LIMIT_REACHED" };
    return (error.code && kinds[error.code]) || "RATE_LIMITED";
  }
  if (error.status === 400) return "INVALID_REQUEST";
  if (error.status === 408) return "TIMEOUT";
  if (error.status && error.status >= 500) return "PROVIDER_UNAVAILABLE";
  return "UNKNOWN_PROVIDER_ERROR";
}

export function openAIResponses(key: string, transport?: typeof fetch, budget?: { path?: string; limitMicroUsd: number }): ResponsesAdapter {
  // Multi-lesson exams can legitimately take more than 85 seconds.
  const client = new OpenAI({ apiKey: key, baseURL: "https://api.openai.com/v1", timeout: 240_000,
    maxRetries: 0, logLevel: "off", fetch: (url, init) => (transport ?? fetch)(url, { ...init, redirect: "error" }) });
  return async (call, measured) => {
    const serialized = JSON.stringify([call.instructions, call.input, call.schema]);
    const input = Array.isArray(call.input) ? call.input : [];
    const imageParts = input.flatMap((item) => "content" in item && Array.isArray(item.content) ? item.content.filter((part) => part.type === "input_image") : []);
    let estimateMicro: number;
    if (imageParts.length) {
      if (!call.imagePaths || call.imagePaths.length !== imageParts.length) throw new GenerationError("PILOT_IMAGE_COST_ESTIMATE_UNAVAILABLE");
      for (const [index, part] of imageParts.entries()) {
        try {
          if (part.type !== "input_image" || part.detail !== "high" || part.image_url !== "data:image/webp;base64," + (await readFile(call.imagePaths[index])).toString("base64"))
            throw Error("mismatch");
        } catch { throw new GenerationError("PILOT_IMAGE_COST_ESTIMATE_UNAVAILABLE"); }
      }
      const textOnly = JSON.stringify([call.instructions, call.schema, input.map((item) => "content" in item && Array.isArray(item.content)
        ? { ...item, content: item.content.filter((part) => part.type !== "input_image") } : item)]);
      const estimate = await estimateVisionRequestMaxCost({ model: call.model, imagePaths: call.imagePaths,
        textTokenUpperBound: textOnly.length * 4, maxOutputTokens: call.outputLimit });
      estimateMicro = estimate.estimatedMaxCostMicroUsd;
    } else {
      const estimate = estimatedUsd(call.model, { inputTokens: serialized.length * 4 + 1024, outputTokens: call.outputLimit });
      if (estimate === undefined) throw new GenerationError("PILOT_COST_ESTIMATE_UNAVAILABLE");
      estimateMicro = Math.max(1, Math.ceil(estimate * 1_000_000));
    }
    if (!call.generationRequestId) throw new GenerationError("PILOT_COST_ESTIMATE_UNAVAILABLE");
    const store = openAIPilotStore(budget?.path ?? visualDbPath());
    try {
      return await executeGuardedOpenAIRequest({ store, generationRequestId: call.generationRequestId, model: call.model,
        estimatedMaxCostMicroUsd: estimateMicro, limitMicroUsd: budget?.limitMicroUsd ?? 1_000_000,
        execute: async (recordUsage) => {
      const { data: result, response } = await client.responses.create({ model: call.model, instructions: call.instructions,
        input: call.input, store: false, service_tier: "default", max_output_tokens: call.outputLimit,
        ...(call.cacheKey ? { prompt_cache_key: call.cacheKey } : {}),
        text: { format: { type: "json_schema", name: call.name, strict: true, schema: call.schema } } }).withResponse();
      const incompleteReason = result.status === "incomplete"
        ? (result.incomplete_details?.reason ?? "unspecified") : undefined;
      if (result.usage) { const usage = { inputTokens: result.usage.input_tokens,
        cachedInputTokens: result.usage.input_tokens_details?.cached_tokens, outputTokens: result.usage.output_tokens }; recordUsage(usage); measured(usage, result.model, {
        providerRequestId: response.headers.get("x-request-id") ?? undefined, httpStatus: response.status,
        providerStatus: result.status, ...(incompleteReason ? { incompleteReason } : {}),
      }); }
      if (incompleteReason === "max_output_tokens") throw new GenerationError("OUTPUT_LIMIT_EXCEEDED", {
        path: "provider.result", validator: "openai_responses", expected: "completed",
        actual: `incomplete:${incompleteReason}`,
      });
      if (result.status !== "completed" || !result.output_text) throw new GenerationError("invalid_output");
      try { return JSON.parse(result.output_text) as unknown; } catch { throw new GenerationError("invalid_output"); }
        } });
    } catch (error) {
      if (error instanceof GenerationError) throw error;
      throw new GenerationError(classifyOpenAIError(error));
    } finally { store.close(); }
  };
}

export async function checkOpenAIConnectivity(adapter: ResponsesAdapter, reservationId: string,
  measured: Parameters<ResponsesAdapter>[1]) {
  const result = await adapter({ model: "gpt-6-luna", name: "pilot_connection", instructions: "Return ok as true.",
    input: "Return the connectivity status.", outputLimit: 32, generationRequestId: reservationId,
    schema: strictObject({ ok: { type: "boolean" } }) }, measured);
  if ((result as { ok?: unknown } | null)?.ok !== true) throw new GenerationError("invalid_output");
  return { ok: true };
}
