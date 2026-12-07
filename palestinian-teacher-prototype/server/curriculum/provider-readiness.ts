import { defaultOpenAIModels, openAIModels } from "../openai-responses.ts";
import { visualPilotSettings } from "./visual-pilot.ts";

/** Server-only env keys used by the Vite middleware and the readiness check. */
export const serverEnvPrefixes = [
  "TEACHER_", "LOCAL_TEACHER_DB", "VITE_GENERATION_MODE", "VITE_LOCAL_ACCOUNT_SWITCHER", "VITE_AUTH_TEST_MODE", "GENERATION_PORT",
  "ALLOW_RECOVERED_CURRICULUM", "ALLOW_AUTO_TEXTBOOK_GROUNDING", "GROUNDING_REQUIRE_HUMAN_REVIEW",
  "AI_PROVIDER", "OLLAMA_BASE_URL", "OLLAMA_MODEL", "ALLOW_VISUAL_AI_GROUNDING",
  "ALLOW_EXTERNAL_TEXTBOOK_AI", "OPENAI_API_KEY", "OPENAI_MODEL", "OPENAI_GENERATION_MODEL",
  "OPENAI_GROUNDING_MODEL", "OPENAI_FALLBACK_MODEL", "MAX_AI_", "E2E_MOCK_ONLY",
  // Server-only monthly canary; consumed by assessment-route when the generation
  // middleware is configured. Never forwarded to the browser bundle.
  "ALLOW_MONTHLY_EXAM_LIVE_GENERATION",
];

export type GenerationProviderReadiness = {
  provider: "openai";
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
  const credentialPresent = Boolean(env.OPENAI_API_KEY?.trim());
  const generationModel = openAIModels(env).generation;
  const reasons: string[] = [];
  if (!configured) reasons.push("OPENAI_PROVIDER_NOT_CONFIGURED");
  if (!credentialPresent) reasons.push("OPENAI_API_KEY_MISSING");
  if (generationModel !== defaultOpenAIModels.generation) reasons.push("GENERATION_MODEL_MISMATCH");
  return {
    provider: "openai",
    configured: configured ? "YES" : "NO",
    credentialPresent: credentialPresent ? "YES" : "NO",
    generationModel,
    status: reasons.length ? "FAIL" : "PASS",
    reasons,
  };
}
