import { monthlyExamLiveGenerationEnabledFromEnv } from "./assessment-route.ts";

export type ServerConfig = {
  monthlyExamLiveGenerationEnabled: boolean;
};

/**
 * One server-owned startup path: load server environment, parse the monthly
 * canary flag, then hand the boolean to every booksHttp/monthly route caller.
 */
export function loadServerConfig(env: Record<string, string | undefined> = process.env): ServerConfig {
  return {
    monthlyExamLiveGenerationEnabled: monthlyExamLiveGenerationEnabledFromEnv(env),
  };
}

/** Development-only, boolean-only canary log. Never prints env values or secrets. */
export function logAssessmentCanaryStartup(config: ServerConfig, development: boolean): void {
  if (!development) return;
  process.stdout.write(`[assessment-canary] monthlyExamLiveGenerationEnabled=${String(config.monthlyExamLiveGenerationEnabled)}\n`);
}
