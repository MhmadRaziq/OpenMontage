import { defaultOpenAIModels, openAIModels } from "../openai-responses.ts";
import { nvidiaGenerationModel } from "../nvidia-model.ts";
import { visualPilotSettings } from "./visual-pilot.ts";
import type { ProviderConfigState } from "../../src/lib/activation-readiness-health.ts";

/** Server-only env keys used by the Vite middleware and the readiness check. */
export const serverEnvPrefixes = [
  "TEACHER_", "LOCAL_TEACHER_DB", "VITE_GENERATION_MODE", "VITE_LOCAL_ACCOUNT_SWITCHER", "VITE_AUTH_TEST_MODE", "VITE_ALLOW_LAN_LOCAL_LOGIN", "GENERATION_PORT",
  "ALLOW_RECOVERED_CURRICULUM", "ALLOW_AUTO_TEXTBOOK_GROUNDING", "GROUNDING_REQUIRE_HUMAN_REVIEW",
  "AI_PROVIDER", "OLLAMA_BASE_URL", "OLLAMA_MODEL", "ALLOW_VISUAL_AI_GROUNDING",
  "ALLOW_EXTERNAL_TEXTBOOK_AI", "OPENAI_API_KEY", "OPENAI_MODEL", "OPENAI_GENERATION_MODEL", "OPENAI_PILOT_BUDGET_MICROUSD",
  "DEFAULT_GENERATION_PROVIDER", "NVIDIA_GENERATION_ENABLED", "NVIDIA_API_KEY", "OPENAI_GROUNDING_MODEL", "OPENAI_FALLBACK_MODEL", "MAX_AI_", "E2E_MOCK_ONLY",
  // Server-only monthly canary; consumed by assessment-route when the generation
  // middleware is configured. Never forwarded to the browser bundle.
  "ALLOW_MONTHLY_EXAM_LIVE_GENERATION",
];

export type GenerationProviderReadiness = {
  provider: "openai" | "nvidia";
  configured: "YES" | "NO";
  credentialPresent: "YES" | "NO";
  generationModel: string;
  status: "PASS" | "FAIL";
  reasons: string[];
};

/**
 * Reads the existing server config only. It constructs the same adapter the
 * generation route uses, but never invokes it: no provider, Luna, Terra or
 * budget reservation calls occur here.
 */
export function generationProviderReadiness(
  env: Record<string, string | undefined>,
  development = true,
  fixture = false,
): GenerationProviderReadiness {
  let configured = false;
  try {
    const settings = visualPilotSettings(env, development, fixture);
    configured = settings?.cachedOpenAI?.adapter !== undefined && settings.authorizedExternalUse === true;
  } catch {
    // Invalid existing config is reported as not configured.
  }
  // Use the new DEFAULT_GENERATION_PROVIDER setting (defaults to "openai" for backward compatibility).
  const generationProvider = (env.DEFAULT_GENERATION_PROVIDER ?? "openai").toLowerCase();
  const useNvidia = generationProvider === "nvidia";
  const credentialPresent = Boolean((useNvidia ? env.NVIDIA_API_KEY : env.OPENAI_API_KEY)?.trim());
  const generationModel = useNvidia ? nvidiaGenerationModel : openAIModels(env).generation;
  const reasons: string[] = [];
  if (!configured) reasons.push(useNvidia ? "NVIDIA_PROVIDER_NOT_CONFIGURED" : "OPENAI_PROVIDER_NOT_CONFIGURED");
  if (!credentialPresent) reasons.push(useNvidia ? "NVIDIA_API_KEY_MISSING" : "OPENAI_API_KEY_MISSING");
  if (!useNvidia && generationModel !== defaultOpenAIModels.generation) reasons.push("GENERATION_MODEL_MISMATCH");
  return {
    provider: useNvidia ? "nvidia" : "openai",
    configured: configured ? "YES" : "NO",
    credentialPresent: credentialPresent ? "YES" : "NO",
    generationModel,
    status: reasons.length ? "FAIL" : "PASS",
    reasons,
  };
}

/**
 * Sanitized provider credential presence for /api/ready. Credential names are
 * inspected here, server-side only; the result carries no key material and no
 * environment values, so it is safe to pass into readiness reporting.
 */
export function providerCredentialsPresence(env: Record<string, string | undefined> = process.env): ProviderConfigState {
  if (env.OPENAI_API_KEY) return { configured: true, source: "OPENAI" };
  if (env.TERRA_API_KEY || env.FAL_KEY) return { configured: true, source: "TERRA" };
  return { configured: false, source: "NONE" };
}
