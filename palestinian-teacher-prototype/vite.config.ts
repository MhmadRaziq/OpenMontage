import { usageConfig } from "./server/usage/store.ts";
import { resolve } from "node:path";
import { defineConfig, loadEnv } from "vite";
import { curriculumDev } from "./server/curriculum/dev.ts";
import { localIdentity } from "./server/local/session.ts";
import { teacherPrincipal } from "./server/curriculum/teacher-access.ts";
import { booksHttp } from "./server/curriculum/books.ts";
import { visualPilotSettings } from "./server/curriculum/visual-pilot.ts";
import { visualDbPath } from "./server/local/visual-artifacts.ts";
import { groundingDev } from "./server/curriculum/grounding-dev.ts";
import { serverEnvPrefixes } from "./server/curriculum/provider-readiness.ts";
import { loadServerConfig, logAssessmentCanaryStartup } from "./server/curriculum/server-config.ts";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), serverEnvPrefixes);
  const serverConfig = loadServerConfig(env);
  const proxy = {
    "/api/local": "http://127.0.0.1:" + (env.GENERATION_PORT || "8787"),
    "/api/curriculum": "http://127.0.0.1:" + (env.GENERATION_PORT || "8787"),
    "/api/grounding": "http://127.0.0.1:" + (env.GENERATION_PORT || "8787"),
    "/api/generate": "http://127.0.0.1:" + (env.GENERATION_PORT || "8787"),
  };
  const localDevelopment = mode !== "production" && process.env.NODE_ENV !== "production";
  logAssessmentCanaryStartup(serverConfig, localDevelopment);
  const dbPath = env.LOCAL_TEACHER_DB || undefined;
  const local = localIdentity({ dbPath, usage: usageConfig(env), publicOrigin: env.TEACHER_PUBLIC_ORIGIN, allowLocalLogin: localDevelopment, allowLanLogin: localDevelopment && env.VITE_ALLOW_LAN_LOCAL_LOGIN === "1", allowDemo: localDevelopment, allowSwitch: localDevelopment && env.VITE_LOCAL_ACCOUNT_SWITCHER === "1" });
  const authenticate = teacherPrincipal({ local, fixture: localDevelopment && env.VITE_AUTH_TEST_MODE === "1" });
  const visual = visualPilotSettings(env, localDevelopment, env.VITE_AUTH_TEST_MODE === "1");
  return {
    plugins: [{
      name: "local-curriculum-inspector",
      configureServer(server) {
        server.middlewares.use((req, res, next) => { void local.localHttp(req, res, next); });
        server.middlewares.use((req, res, next) => { void booksHttp(req, res, next, authenticate, {
          visual, profileDb: dbPath, usageControl: true, usageConfig: usageConfig(env), publicOrigin: env.TEACHER_PUBLIC_ORIGIN,
          developmentGeneration: localDevelopment,
          developmentProvider: localDevelopment ? visualPilotSettings({ ...env, AI_PROVIDER: "openai" }, true, false) : undefined,
          monthlyExamLiveGenerationEnabled: serverConfig.monthlyExamLiveGenerationEnabled,
        }); });
        server.middlewares.use((req, res, next) => {
          void groundingDev(req, res, next, env.GROUNDING_REQUIRE_HUMAN_REVIEW === "false" && env.ALLOW_AUTO_TEXTBOOK_GROUNDING === "true");
        });
        server.middlewares.use((req, res, next) =>
          curriculumDev(req, res, next, env.ALLOW_RECOVERED_CURRICULUM === "true"));
      },
    }],
    server: {
      proxy,
      fs: {
        // Keep source serving scoped to this app workspace. Private curriculum
        // sources and server data remain blocked by the deny rules below; books
        // are exposed through the authenticated /api/curriculum routes.
        allow: [resolve(process.cwd())],
        deny: [
          ".env",
          ".env.*",
          "*.{crt,pem}",
          "**/.git/**",
          "**/server/**",
          "**/.ai-cache/**",
          resolve(visualDbPath(dbPath)),
          resolve(visualDbPath(dbPath)) + "-*",
          "**/design-reference/**",
          "**/data/*.sqlite3*",
          "**/data/backups/**",
          "**/db/**",
          ...(dbPath ? [resolve(dbPath), resolve(dbPath) + "-*"] : []),
          "**/*.sqlite*",
          "**/curriculum-storage/**",
          "**/curriculum-data/**",
          "**/textbook-grounding/**",
          "**/curriculum-data-v2/**",
          "**/curriculum-ingestion/**",
          "**/official-recovery/**",
          "**/curriculum-certification/**",
          "**/curriculum-production/**",
          "**/curriculum-map/**",
          "**/curriculum-final/**",
          "**/expanded-recovery/**",
          "**/evidence-escalation/**",
          "**/content/**/private-sources.json",
          "**/content/**/sources/**",
          "**/content/**/manifest.json",
          "**/tests/**",
        ],
      },
    },
    preview: { host: "127.0.0.1", proxy },
  };
});
