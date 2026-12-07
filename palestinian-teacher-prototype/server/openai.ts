import { GenerationError } from "../src/lib/generation-contract.ts";
import type { ModelAdapter } from "./service.ts";
import { buildGenerationContext } from "./curriculum/context.ts";

export function openAI(
  apiKey: string | undefined,
  model: string,
  fetcher: typeof fetch = fetch,
): ModelAdapter {
  return {
    name: "openai",
    model,
    async generate(input, sources) {
      if (!apiKey) throw new GenerationError("provider_unconfigured");
      const context = buildGenerationContext(input, sources);
      const signal = AbortSignal.timeout(65_000);
      try {
        const response = await fetcher("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          signal,
          body: JSON.stringify({
            model,
            store: false,
            ...context,
            input: JSON.stringify(context.input),
            max_output_tokens: 16000,
          }),
        });
        if (!response.ok) throw new GenerationError("model_error");
        const result = await response.json();
        if (result.status !== "completed" || !Array.isArray(result.output))
          throw new GenerationError("invalid_output");
        const output = result.output
          .flatMap(
            (message: { content?: { type: string; text?: string }[] }) =>
              message.content ?? [],
          )
          .find((item: { type: string }) => item.type === "output_text");
        if (!output || typeof output.text !== "string")
          throw new GenerationError("invalid_output");
        try {
          return JSON.parse(output.text);
        } catch {
          throw new GenerationError("invalid_output");
        }
      } catch (error) {
        if (error instanceof GenerationError) throw error;
        throw new GenerationError(
          signal.aborted ? "ai_timeout" : "model_error",
        );
      }
    },
  };
}
