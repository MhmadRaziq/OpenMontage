import OpenAI from "openai";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { GenerationError } from "../src/lib/generation-contract.ts";
import { executeGuardedOpenAIRequest } from "./local/guarded-openai.ts";
import { openAIPilotStore } from "./local/openai-ledger.ts";
import { visualDbPath } from "./local/visual-artifacts.ts";
import { nvidiaGenerationModel, nvidiaGenerationMaxOutputTokens } from "./nvidia-model.ts";
import { classifyOpenAIError, type ResponsesAdapter, type ResponsesCall } from "./openai-responses.ts";

function messagesFor(call: ResponsesCall): ChatCompletionMessageParam[] {
  const messages: ChatCompletionMessageParam[] = [{ role: "system", content: call.instructions }];
  if (typeof call.input === "string") return [...messages, { role: "user", content: call.input }];
  if (!Array.isArray(call.input)) throw new GenerationError("invalid_request");
  for (const item of call.input) {
    if (!("role" in item) || item.role !== "user" || !("content" in item))
      throw new GenerationError("invalid_request");
    if (typeof item.content === "string") {
      messages.push({ role: "user", content: item.content });
      continue;
    }
    if (!Array.isArray(item.content)) throw new GenerationError("invalid_request");
    const parts = item.content.map(part => {
      if (part.type !== "input_text") throw new GenerationError("invalid_request");
      return part.text;
    });
    messages.push({ role: "user", content: parts.join("\n") });
  }
  return messages;
}

export function nvidiaGeneration(key: string, transport?: typeof fetch, ledgerPath?: string): ResponsesAdapter {
  const client = new OpenAI({ apiKey: key, baseURL: "https://integrate.api.nvidia.com/v1",
    // Multi-lesson exams legitimately take 60-120s on the NVIDIA endpoint.
    timeout: 240_000, maxRetries: 0, logLevel: "off",
    fetch: (url, init) => (transport ?? fetch)(url, { ...init, redirect: "error" }) });

  return async (call, measured) => {
    if (call.model !== nvidiaGenerationModel || !call.generationRequestId)
      throw new GenerationError("invalid_request");
    // Cap output tokens to NVIDIA model maximum to avoid OUTPUT_LIMIT_EXCEEDED
    const outputLimit = Math.min(call.outputLimit, nvidiaGenerationMaxOutputTokens);
    const messages = messagesFor(call);
    const store = openAIPilotStore(ledgerPath ?? visualDbPath());
    try {
      return await executeGuardedOpenAIRequest({
        store, generationRequestId: call.generationRequestId, model: call.model,
        // NVIDIA Build is used only in local development, under its prototype allowance.
        estimatedMaxCostMicroUsd: 1, limitMicroUsd: 1_000_000,
        execute: async recordUsage => {
          const { data, response } = await client.chat.completions.create({
            model: call.model, messages, max_tokens: outputLimit,
            response_format: { type: "json_schema", json_schema: {
              name: call.name, strict: true, schema: call.schema,
            } },
            ...{ chat_template_kwargs: { enable_thinking: false } },
          }).withResponse();
          const choice = data.choices[0];
          if (data.usage) {
            const usage = { inputTokens: data.usage.prompt_tokens, outputTokens: data.usage.completion_tokens };
            recordUsage(usage);
            measured(usage, data.model, {
              providerRequestId: response.headers.get("x-request-id") ?? data.id,
              httpStatus: response.status, providerStatus: choice?.finish_reason,
              ...(choice?.finish_reason === "length" ? { incompleteReason: "max_output_tokens" } : {}),
            });
          }
          // Content diagnostics stay off by default: logs must never expose
          // document text, and teacher-facing errors never include provider details.
          if (process.env.NVIDIA_DEBUG === "1")
            console.error(`[NVIDIA] finish_reason: ${choice?.finish_reason}, content_length: ${choice?.message?.content?.length ?? 0}`);
          if (choice?.finish_reason === "length") throw new GenerationError("OUTPUT_LIMIT_EXCEEDED");
          if (choice?.finish_reason !== "stop" || !choice.message.content) {
            throw new GenerationError("invalid_output");
          }
          try { return JSON.parse(choice.message.content) as unknown; }
          catch {
            if (process.env.NVIDIA_DEBUG === "1") console.error("[NVIDIA] JSON parse error");
            throw new GenerationError("invalid_output");
          }
        },
      });
    } catch (error) {
      if (error instanceof GenerationError) throw error;
      throw new GenerationError(classifyOpenAIError(error));
    } finally {
      store.close();
    }
  };
}
