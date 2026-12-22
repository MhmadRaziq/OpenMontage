import { closeSync, mkdirSync, openSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { nvidiaGenerationModel } from "../nvidia-model.ts";
import type { OpenAIUsage } from "../openai-responses.ts";
import { migrateProfileDb } from "./profile-db.ts";

type Price = { inputPerMillion: number; cachedInputPerMillion: number; outputPerMillion: number };
const pricing = JSON.parse(readFileSync(new URL("../../ai-generation/pricing/openai-pricing.json", import.meta.url), "utf8")) as {
  checkedAt: string; models: Record<string, Price>;
};
export function estimatedUsd(model: string, usage: OpenAIUsage): number | undefined {
  const price = Object.hasOwn(pricing.models, model) ? pricing.models[model] : undefined;
  const { inputTokens, outputTokens, cachedInputTokens = 0 } = usage;
  if (model === nvidiaGenerationModel && inputTokens !== undefined && outputTokens !== undefined) return 0;
  if (!price || inputTokens === undefined || outputTokens === undefined || cachedInputTokens > inputTokens) return;
  return ((inputTokens - cachedInputTokens) * price.inputPerMillion +
    cachedInputTokens * price.cachedInputPerMillion + outputTokens * price.outputPerMillion) / 1e6;
}
export type UsageEvent = OpenAIUsage & {
  requestId: string; teacherId?: string; operation: "ground" | "cache_hit" | "generate" | "repair" | "fallback" | "connectivity";
  model: string; responseModel?: string; edition?: string; task?: string; pages?: number[]; durationMs?: number;
  status: string; groundingCacheHit?: boolean; fallbackUsed?: boolean; resourceId?: string;
  avoidedInputTokens?: number; avoidedUsd?: number;
  validationDiagnostic?: import('../../src/lib/generation-contract.ts').GenerationErrorDiagnostic;
};
type CacheRow = { cache_key: string; status: "VALID" | "NEEDS_REVIEW" | "INVALID"; payload: string | null; lease: string | null };
export const PILOT_RESERVATION_TTL_SECONDS = 600;
export function openAIPilotStore(filename: string) {
  const path = resolve(filename);
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  closeSync(openSync(path, "a", 0o600));
  migrateProfileDb(path);
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS lesson_grounding_cache (
      cache_key TEXT PRIMARY KEY, status TEXT NOT NULL, payload TEXT, lease TEXT, lease_until INTEGER,
      created_at TEXT NOT NULL, last_used_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS ai_usage_events (
      id TEXT PRIMARY KEY, timestamp TEXT NOT NULL, request_id TEXT NOT NULL, teacher_id TEXT, operation TEXT NOT NULL,
      model TEXT NOT NULL, event TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS ai_usage_request ON ai_usage_events(request_id);`);
  db.exec(`CREATE TABLE IF NOT EXISTS provider_response_diagnostics (
 provider_attempt_id TEXT PRIMARY KEY,
 logical_request_id TEXT NOT NULL,
 model TEXT NOT NULL,
 provider_request_id TEXT,
 http_status INTEGER,
 structured_response TEXT NOT NULL,
 usage TEXT NOT NULL,
 received_at TEXT NOT NULL,
 validation_state TEXT NOT NULL,
 validation_diagnostic TEXT
);
`);
  return {
    close: () => db.close(),
    retainResponse(record: { attemptId: string; requestId: string; model: string; providerRequestId?: string; httpStatus?: number;
      response: unknown; usage: OpenAIUsage }) {
      db.prepare("INSERT INTO provider_response_diagnostics VALUES (?,?,?,?,?,?,?,?,?,NULL)").run(record.attemptId,
        record.requestId, record.model, record.providerRequestId ?? null, record.httpStatus ?? null,
        JSON.stringify(record.response), JSON.stringify(record.usage), new Date().toISOString(), "PROVIDER_RESPONSE_RECEIVED_UNVALIDATED");
    },
    responseValidation(attemptId: string, state: string, diagnostic?: unknown) {
      db.prepare("UPDATE provider_response_diagnostics SET validation_state=?,validation_diagnostic=? WHERE provider_attempt_id=?")
        .run(state, diagnostic ? JSON.stringify(diagnostic) : null, attemptId);
    },
    /**
     * Metadata-only record for provider results that never became a parseable
     * document (for example an incomplete response caused by the output cap).
     * No partial model text is retained.
     */
    retainProviderFailure(record: { attemptId: string; requestId: string; model: string; usage: OpenAIUsage;
      outputLimit: number; errorCode: string; providerRequestId?: string; httpStatus?: number;
      providerStatus?: string; incompleteReason?: string }) {
      const diagnostic = {
        errorCode: record.errorCode,
        providerStatus: record.providerStatus,
        incompleteReason: record.incompleteReason,
        configuredOutputLimit: record.outputLimit,
        inputTokens: record.usage.inputTokens,
        cachedInputTokens: record.usage.cachedInputTokens,
        outputTokens: record.usage.outputTokens,
        logicalRequestId: record.requestId,
        attemptId: record.attemptId,
      };
      db.prepare("INSERT OR IGNORE INTO provider_response_diagnostics VALUES (?,?,?,?,?,?,?,?,?,?)").run(
        record.attemptId, record.requestId, record.model, record.providerRequestId ?? null, record.httpStatus ?? null,
        "{}", JSON.stringify(record.usage), new Date().toISOString(), "PROVIDER_INCOMPLETE", JSON.stringify(diagnostic),
      );
    },
    claimLogical(teacher: string, id: string, fingerprint: string) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const existing = db.prepare("SELECT request_fingerprint,status,artifact_id FROM logical_generation_requests WHERE teacher_id=? AND generation_request_id=?").get(teacher, id);
        if (existing) { db.exec("COMMIT"); return existing.request_fingerprint !== fingerprint ? { status: "CONFLICT" } : existing; }
        const now = new Date().toISOString();
        db.prepare("INSERT INTO logical_generation_requests VALUES (?,?,?,'IN_PROGRESS',NULL,?,?,NULL)").run(teacher, id, fingerprint, now, now);
        db.exec("COMMIT"); return { status: "OWNED" };
      } catch (error) { if (db.isTransaction) db.exec("ROLLBACK"); throw error; }
    },
    finishLogical(teacher: string, id: string, artifactId?: string, priorStatus: "IN_PROGRESS" | "FAILED" = "IN_PROGRESS") {
      const now = new Date().toISOString();
      db.prepare("UPDATE logical_generation_requests SET status=?,artifact_id=?,updated_at=?,completed_at=? WHERE teacher_id=? AND generation_request_id=? AND status=?")
        .run(artifactId ? "COMPLETED" : "FAILED", artifactId ?? null, now, now, teacher, id, priorStatus);
    },
    abandonLogical(teacher: string, id: string) {
      db.prepare("DELETE FROM logical_generation_requests WHERE teacher_id=? AND generation_request_id=? AND status='IN_PROGRESS'").run(teacher, id);
    },
    reserveBudget(requestId: string, amount: number, limit = 1_000_000,
      ownership?: { ownerId: string; leaseToken: string; now: number; leaseDuration: number }) {
      if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(limit) || limit <= 0) throw Error("invalid_budget");
      if (ownership && (!ownership.ownerId || !ownership.leaseToken || !Number.isSafeInteger(ownership.now) || !Number.isSafeInteger(ownership.leaseDuration) || ownership.leaseDuration <= 0 || !Number.isSafeInteger(ownership.now + ownership.leaseDuration))) throw Error("invalid_lease");
      db.exec("BEGIN IMMEDIATE");
      try {
        const now = new Date();
        const expiresAt = new Date(now.getTime() + PILOT_RESERVATION_TTL_SECONDS * 1000).toISOString();
        db.prepare("UPDATE pilot_budget_reservations SET status='RELEASED',updated_at=?,completed_at=? WHERE status='RESERVED' AND ((owner_id IS NULL AND expires_at IS NOT NULL AND expires_at < ?) OR (owner_id IS NOT NULL AND lease_expires_at IS NOT NULL AND lease_expires_at <= ?))")
          .run(now.toISOString(), now.toISOString(), now.toISOString(), ownership?.now ?? now.getTime());
        const prior = db.prepare("SELECT status FROM pilot_budget_reservations WHERE request_id=?").get(requestId) as { status: string } | undefined;
        if (prior?.status === "RELEASED") {
          // A released reservation never consumed spend, while provider attempt
          // ids are deterministic. A client retry of the same logical request
          // therefore re-adopts the row instead of being blocked forever by an
          // earlier attempt that failed before the provider reported usage.
          const reused = db.prepare(`UPDATE pilot_budget_reservations
            SET status='RESERVED',reserved_microusd=?,actual_microusd=NULL,completed_at=NULL,updated_at=?,expires_at=?,
                owner_id=?,lease_token=?,lease_expires_at=?,lease_version=0
            WHERE request_id=? AND status='RELEASED'`)
            .run(amount, now.toISOString(), expiresAt, ownership?.ownerId ?? null, ownership?.leaseToken ?? null,
              ownership ? ownership.now + ownership.leaseDuration : null, requestId).changes;
          if (reused === 1) { db.exec("COMMIT"); return true; }
        }
        if (prior) { db.exec("COMMIT"); throw Error(prior.status === "RESERVED" ? "REQUEST_ALREADY_IN_PROGRESS" : prior.status === "COMPLETED" ? "REQUEST_ALREADY_COMPLETED" : "REQUEST_ID_REQUIRES_REPLACEMENT"); }
        const total = db.prepare("SELECT COALESCE(SUM(CASE WHEN status='RESERVED' THEN reserved_microusd WHEN status='COMPLETED' THEN actual_microusd ELSE 0 END),0) AS total FROM pilot_budget_reservations").get();
        if (Number(total?.total) + amount > limit) { db.exec("COMMIT"); return false; }
        db.prepare("INSERT INTO pilot_budget_reservations (request_id,id,generation_request_id,reserved_microusd,status,created_at,updated_at,expires_at,owner_id,lease_token,lease_expires_at) VALUES (?, ?, ?, ?, 'RESERVED', ?, ?, ?, ?, ?, ?)")
          .run(requestId, requestId, requestId, amount, now.toISOString(), now.toISOString(), expiresAt, ownership?.ownerId ?? null, ownership?.leaseToken ?? null, ownership ? ownership.now + ownership.leaseDuration : null);
        db.exec("COMMIT");
        return true;
      } catch (error) { if (db.isTransaction) db.exec("ROLLBACK"); throw error; }
    },
    refreshReservationLease(id: string, ownerId: string, token: string, version: number, now: number, duration: number) {
      if (!Number.isSafeInteger(now) || !Number.isSafeInteger(duration) || duration <= 0 || !Number.isSafeInteger(now + duration)) throw Error("invalid_lease");
      return db.prepare("UPDATE pilot_budget_reservations SET lease_expires_at=?, lease_version=lease_version+1 WHERE request_id=? AND status='RESERVED' AND owner_id=? AND lease_token=? AND lease_version=? AND lease_expires_at > ?")
        .run(now + duration, id, ownerId, token, version, now).changes === 1;
    },
    recoverExpiredLeases(now: number) {
      if (!Number.isSafeInteger(now)) throw Error("invalid_lease");
      const iso = new Date(now).toISOString();
      return Number(db.prepare("UPDATE pilot_budget_reservations SET status='RELEASED',updated_at=?,completed_at=? WHERE status='RESERVED' AND (lease_expires_at IS NULL OR lease_expires_at <= ?)").run(iso, iso, now).changes);
    },
    reconcileOwnedBudget(id: string, ownerId: string, token: string, actual: number | null, clock = Date.now) {
      if (actual !== null && (!Number.isSafeInteger(actual) || actual < 0)) throw Error("invalid_budget");
      db.exec("BEGIN IMMEDIATE");
      try {
        const nowMs = clock();
        const row = db.prepare("SELECT reserved_microusd FROM pilot_budget_reservations WHERE request_id=? AND owner_id=? AND lease_token=? AND status='RESERVED' AND lease_expires_at>?")
          .get(id, ownerId, token, nowMs);
        if (!row) { db.exec("ROLLBACK"); return false; }
        const now = new Date(nowMs).toISOString();
        db.prepare("UPDATE pilot_budget_reservations SET status=?,actual_microusd=?,updated_at=?,completed_at=? WHERE request_id=? AND owner_id=? AND lease_token=? AND status='RESERVED'")
          .run(actual === null ? "RELEASED" : "COMPLETED", actual, now, now, id, ownerId, token);
        db.exec("COMMIT");
        if (actual !== null && actual > Number(row.reserved_microusd)) throw Error("COST_ESTIMATE_UNDERRUN");
        return true;
      } catch (error) { if (db.isTransaction) db.exec("ROLLBACK"); throw error; }
    },
    reconcileBudget(requestId: string, actual: number | null) {
      if (actual !== null && (!Number.isSafeInteger(actual) || actual < 0)) throw Error("invalid_budget");
      const row = db.prepare("SELECT reserved_microusd FROM pilot_budget_reservations WHERE request_id=? AND status='RESERVED' AND owner_id IS NULL").get(requestId);
      if (!row) throw Error("budget_reconciliation_failed");
      const exceededReservation = actual !== null && actual > Number(row.reserved_microusd);
      db.prepare("UPDATE pilot_budget_reservations SET status=?, actual_microusd=?, completed_at=? WHERE request_id=? AND status='RESERVED'")
        .run(actual === null ? "RELEASED" : "COMPLETED", actual, new Date().toISOString(), requestId);
      if (exceededReservation) throw Error("COST_ESTIMATE_UNDERRUN");
    },
    read(key: string) {
      return db.prepare("SELECT cache_key,status,payload,lease FROM lesson_grounding_cache WHERE cache_key=?").get(key) as CacheRow | undefined;
    },
    claim(key: string, lease: string) {
      const now = Date.now();
      const iso = new Date(now).toISOString();
      return db.prepare(`INSERT INTO lesson_grounding_cache VALUES (?, 'INVALID', NULL, ?, ?, ?, ?)
        ON CONFLICT(cache_key) DO UPDATE SET lease=excluded.lease, lease_until=excluded.lease_until
        WHERE lesson_grounding_cache.status='INVALID' AND (lease IS NULL OR lease_until < ?)`)
        .run(key, lease, now + 420_000, iso, iso, now).changes === 1;
    },
    store(key: string, lease: string, payload: string) {
      const now = new Date().toISOString();
      return db.prepare(`UPDATE lesson_grounding_cache SET payload=?,status='VALID',lease=NULL,lease_until=NULL,
        created_at=?,last_used_at=? WHERE cache_key=? AND lease=?`).run(payload, now, now, key, lease).changes === 1;
    },
    release(key: string, lease: string) {
      db.prepare("UPDATE lesson_grounding_cache SET lease=NULL,lease_until=NULL WHERE cache_key=? AND lease=?").run(key, lease);
    },
    touch(key: string) {
      db.prepare("UPDATE lesson_grounding_cache SET last_used_at=? WHERE cache_key=?").run(new Date().toISOString(), key);
    },
    review(key: string) {
      db.prepare("UPDATE lesson_grounding_cache SET status='NEEDS_REVIEW' WHERE cache_key=? AND status='VALID'").run(key);
    },
    event(event: UsageEvent) {
      const timestamp = new Date().toISOString();
      const estimatedCostUsd = estimatedUsd(event.model, event);
      const logged = { ...event, provider: "openai", timestamp, estimatedCostUsd, pricingCheckedAt: pricing.checkedAt };
      db.prepare("INSERT INTO ai_usage_events VALUES (?, ?, ?, ?, ?, ?, ?)").run(crypto.randomUUID(), timestamp,
        event.requestId, event.teacherId ?? null, event.operation, event.model, JSON.stringify(logged));
      return estimatedCostUsd;
    },
    events(teacherId: string, requestId: string) {
      return db.prepare("SELECT event FROM ai_usage_events WHERE teacher_id=? AND request_id=? ORDER BY timestamp,rowid")
        .all(teacherId, requestId).map((row) => JSON.parse(String(row.event)) as UsageEvent & { estimatedCostUsd?: number });
    },
    link(teacherId: string, requestId: string, resourceId: string) {
      db.prepare("UPDATE ai_usage_events SET event=json_set(event, '$.resourceId', ?) WHERE teacher_id=? AND request_id=?")
        .run(resourceId, teacherId, requestId);
    },
  };
}
export type OpenAIPilotStore = ReturnType<typeof openAIPilotStore>;
