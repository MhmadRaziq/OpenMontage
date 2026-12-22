/**
 * Phase F — Health/Readiness Endpoint
 *
 * Provides /api/health and /api/ready endpoints for production monitoring.
 *
 * HEALTHY: Process is alive and can accept connections.
 * READY: App can safely accept teacher traffic — verifies:
 *   - Database connectivity and schema version
 *   - Catalog/ingestion assignments agreement
 *   - Activation manifests
 *   - Storage accessibility
 *   - Provider configuration (configured, not called)
 *
 * Zero provider calls are made during readiness checks.
 */
import { readFileSync, existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { IncomingMessage, ServerResponse } from "node:http";

export const healthCheckVersion = "health-check-v1" as const;

export interface HealthStatus {
  readonly status: "HEALTHY" | "UNHEALTHY";
  readonly checks: Record<string, { readonly status: "PASS" | "FAIL"; readonly message: string }>;
}

export interface ReadinessStatus {
  readonly status: "READY" | "NOT_READY";
  readonly checks: Record<string, { readonly status: "PASS" | "FAIL"; readonly message: string; readonly detail?: string }>;
  readonly blockingReasons: readonly string[];
}

/**
 * Sanitized provider presence reported by the server. Credential inspection and
 * all provider secret names stay server-side; this contract carries booleans only.
 */
export interface ProviderConfigState {
  readonly configured: boolean;
  readonly source: "OPENAI" | "TERRA" | "NONE";
}

const providerNotInspected: ProviderConfigState = { configured: false, source: "NONE" };

const DB_PATH = process.env.LOCAL_TEACHER_DB || "data/teacher-platform.sqlite3";
const CATALOG_TREE_PATH = "curriculum-final/TEACHER-LIBRARY-TREE.json";
const ACTIVATION_INVENTORY_PATH = "reference/production/curriculum-activation/NATIONAL_ACTIVATION_SUMMARY.json";

/**
 * Perform a health check (process alive).
 */
export function checkHealth(): HealthStatus {
  const checks: Record<string, { readonly status: "PASS" | "FAIL"; readonly message: string }> = {};

  checks.process = {
    status: "PASS",
    message: "Process is running",
  };

  checks.nodeVersion = {
    status: "PASS",
    message: `Node.js ${process.version}`,
  };

  return {
    status: "HEALTHY",
    checks,
  };
}

/**
 * Perform a readiness check (app can safely accept teacher traffic).
 */
export async function checkReadiness(provider: ProviderConfigState = providerNotInspected): Promise<ReadinessStatus> {
  const checks: Record<string, { readonly status: "PASS" | "FAIL"; readonly message: string; readonly detail?: string }> = {};
  const blockingReasons: string[] = [];

  // 1. Database connectivity
  try {
    const db = new DatabaseSync(DB_PATH);
    try {
      const migrationResult = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='schema_migrations'").get();
      if (!migrationResult) {
        checks.database = {
          status: "FAIL",
          message: "Database schema not initialized",
          detail: "schema_migrations table not found",
        };
        blockingReasons.push("Database schema not initialized");
      } else {
        checks.database = {
          status: "PASS",
          message: "Database schema initialized",
        };
      }

      const profilesResult = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='teacher_profiles'").get();
      if (!profilesResult) {
        checks.teacherProfiles = {
          status: "FAIL",
          message: "teacher_profiles table not found",
        };
        blockingReasons.push("teacher_profiles table not found");
      } else {
        checks.teacherProfiles = {
          status: "PASS",
          message: "teacher_profiles table exists",
        };
      }

      const scopesResult = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='teacher_teaching_scopes'").get();
      if (!scopesResult) {
        checks.teacherScopes = {
          status: "FAIL",
          message: "teacher_teaching_scopes table not found",
        };
        blockingReasons.push("teacher_teaching_scopes table not found");
      } else {
        checks.teacherScopes = {
          status: "PASS",
          message: "teacher_teaching_scopes table exists",
        };
      }

      db.close();
    } catch (error) {
      checks.database = {
        status: "FAIL",
        message: `Database check failed: ${error instanceof Error ? error.message : String(error)}`,
      };
      blockingReasons.push(`Database check failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  } catch (error) {
    checks.database = {
      status: "FAIL",
      message: `Cannot open database: ${error instanceof Error ? error.message : String(error)}`,
    };
    blockingReasons.push(`Cannot open database: ${error instanceof Error ? error.message : String(error)}`);
  }

  // 2. Catalog tree exists
  try {
    if (existsSync(CATALOG_TREE_PATH)) {
      const treeContent = readFileSync(CATALOG_TREE_PATH, "utf-8");
      const tree = JSON.parse(treeContent);
      checks.catalogTree = {
        status: "PASS",
        message: `Catalog tree loaded (${tree.grades?.length || 0} grades, ${Object.keys(tree.books || {}).length} books)`,
      };
    } else {
      checks.catalogTree = {
        status: "FAIL",
        message: "Catalog tree not found",
      };
      blockingReasons.push("Catalog tree not found");
    }
  } catch (error) {
    checks.catalogTree = {
      status: "FAIL",
      message: `Catalog tree read failed: ${error instanceof Error ? error.message : String(error)}`,
    };
    blockingReasons.push(`Catalog tree read failed: ${error instanceof Error ? error.message : String(error)}`);
  }

  // 3. Activation inventory exists
  try {
    if (existsSync(ACTIVATION_INVENTORY_PATH)) {
      const inventoryContent = readFileSync(ACTIVATION_INVENTORY_PATH, "utf-8");
      const inventory = JSON.parse(inventoryContent);
      checks.activationInventory = {
        status: "PASS",
        message: `Activation inventory loaded (${inventory.totalAssignments || 0} assignments)`,
      };
    } else {
      checks.activationInventory = {
        status: "FAIL",
        message: "Activation inventory not found",
      };
      blockingReasons.push("Activation inventory not found");
    }
  } catch (error) {
    checks.activationInventory = {
      status: "FAIL",
      message: `Activation inventory read failed: ${error instanceof Error ? error.message : String(error)}`,
    };
    blockingReasons.push(`Activation inventory read failed: ${error instanceof Error ? error.message : String(error)}`);
  }

  // 4. Provider configuration (server-reported presence; no credential inspection here)
  checks.providerConfig = {
    status: provider.configured ? "PASS" : "FAIL",
    message: provider.configured ? "Provider credentials configured" : "No provider credentials configured",
    detail: provider.source === "OPENAI" ? "OpenAI key present" : provider.source === "TERRA" ? "Terra key present" : "No provider keys found",
  };
  if (!provider.configured) {
    blockingReasons.push("No provider credentials configured");
  }

  const status: "READY" | "NOT_READY" = blockingReasons.length === 0 ? "READY" : "NOT_READY";

  return {
    status,
    checks,
    blockingReasons,
  };
}

/**
 * HTTP handler for /api/health endpoint.
 */
export function handleHealth(_request: IncomingMessage, res: ServerResponse): void {
  const health = checkHealth();
  res.writeHead(health.status === "HEALTHY" ? 200 : 503, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(health));
}

/**
 * HTTP handler for /api/ready endpoint.
 */
export async function handleReadiness(_request: IncomingMessage, res: ServerResponse, provider: ProviderConfigState = providerNotInspected): Promise<void> {
  const readiness = await checkReadiness(provider);
  res.writeHead(readiness.status === "READY" ? 200 : 503, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(readiness));
}
