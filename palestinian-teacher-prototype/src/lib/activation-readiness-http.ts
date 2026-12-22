/**
 * Phase F — Health/Readiness HTTP Endpoint
 *
 * Provides /api/health and /api/ready endpoints for production monitoring.
 * These can be mounted alongside the existing booksHttp handler.
 *
 * Zero provider calls — read-only inspection only.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { checkHealth, checkReadiness, type ProviderConfigState } from "./activation-readiness-health.ts";

export const healthCheckVersion = "health-check-v1" as const;

/**
 * Handle health/readiness requests.
 * Routes:
 *   GET /api/health    - Process alive check
 *   GET /api/ready     - Readiness check (DB, catalog, manifests, provider config)
 *
 * `provider` is the server-computed, secret-free provider presence state.
 */
export function handleHealthRequest(
  req: IncomingMessage,
  res: ServerResponse,
  provider?: ProviderConfigState
): boolean {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (req.method !== "GET") {
    return false; // Not handled
  }

  if (url.pathname === "/api/health") {
    const health = checkHealth();
    res.writeHead(health.status === "HEALTHY" ? 200 : 503, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(health));
    return true;
  }

  if (url.pathname === "/api/ready") {
    // Readiness check is async
    (async () => {
      try {
        const readiness = await checkReadiness(provider);
        res.writeHead(readiness.status === "READY" ? 200 : 503, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(readiness));
      } catch (error) {
        res.writeHead(503, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify({
          status: "NOT_READY",
          error: error instanceof Error ? error.message : String(error),
          checks: {},
          blockingReasons: [error instanceof Error ? error.message : String(error)],
        }));
      }
    })();
    return true;
  }

  return false; // Not a health route
}
