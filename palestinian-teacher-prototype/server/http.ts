import { localIdentity } from "./local/session.ts";
import { teacherPrincipal } from "./curriculum/teacher-access.ts";
import { booksHttp } from "./curriculum/books.ts";
import { loadServerConfig, type ServerConfig } from "./curriculum/server-config.ts";
import { createServer } from "node:http";
import { GenerationError } from "../src/lib/generation-contract.ts";
import type { ModelAdapter } from "./service.ts";
import { generate } from "./service.ts";
import { handleHealthRequest } from "../src/lib/activation-readiness-http.ts";
import { providerCredentialsPresence } from "./curriculum/provider-readiness.ts";
import type { VisualPilotSettings } from "./curriculum/visual-pilot.ts";

export function createGenerationServer(provider: ModelAdapter, serverConfig: ServerConfig = loadServerConfig(), visual?: VisualPilotSettings) {
  const local = localIdentity({ dbPath: process.env.LOCAL_TEACHER_DB });
  const authenticate = teacherPrincipal({ local });
  const providerConfig = providerCredentialsPresence();
  let active = false;
  return createServer(async (req, res) => {
    // Security headers for all responses
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

    // Health/readiness endpoints — always available, no auth required
    if (req.url?.startsWith("/api/health") || req.url?.startsWith("/api/ready")) {
      if (handleHealthRequest(req, res, providerConfig)) return;
      // Fall through if not a health route
    }
    if (req.url?.startsWith("/api/local/")) {
      await local.localHttp(req, res, () => { res.writeHead(404).end(); });
      return;
    }
    if (req.url?.startsWith("/api/curriculum/") || req.url?.startsWith("/api/grounding/")) {
      await booksHttp(req, res, () => { res.writeHead(404).end(); }, authenticate, {
        profileDb: process.env.LOCAL_TEACHER_DB, usageControl: true,
        monthlyExamLiveGenerationEnabled: serverConfig.monthlyExamLiveGenerationEnabled,
        visual,
      });
      return;
    }
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    const send = (status: number, value: unknown) => {
      res.writeHead(status);
      res.end(JSON.stringify(value));
    };
    if (req.url !== "/api/generate" || req.method !== "POST")
      return send(404, { error: "not_found" });
    if (process.env.NODE_ENV === "production" || process.env.VITE_AUTH_TEST_MODE !== "1") return send(403, { error: "use_account_document_creation" });
    if (req.headers["content-type"]?.split(";")[0] !== "application/json")
      return send(415, { error: "invalid_request" });
    if (active) return send(429, { error: "backend_busy" });
    active = true;
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += Buffer.byteLength(chunk);
        if (size > 25_000) {
          send(413, { error: "invalid_request" });
          return;
        }
        chunks.push(Buffer.from(chunk));
      }
      let input: unknown;
      try {
        input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        throw new GenerationError("invalid_request");
      }
      send(200, await generate(input, provider));
    } catch (err) {
      const code = err instanceof GenerationError ? err.code : "model_error";
      const status =
        (
          {
            invalid_request: 400,
            source_missing: 404,
            source_unreviewed: 422,
            ai_timeout: 504,
            provider_unconfigured: 503,
          } as Record<string, number>
        )[code] ?? 502;
      send(status, { error: code });
    } finally {
      active = false;
    }
  });
}
