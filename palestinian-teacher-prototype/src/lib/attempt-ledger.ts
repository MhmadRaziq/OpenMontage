/**
 * Attempt Ledger — canonical contract for provider/grounding attempt diagnostics.
 * 
 * Every generation request writes to this ledger on EVERY route (dev, mock, normal).
 * All records share the canonical logical request ID for reconciliation.
 */
import type { OpenAIUsage } from "../../server/openai-responses";

export const attemptLedgerVersion = "attempt-ledger-v1" as const;

export interface AttemptLedgerEntry {
  readonly version: typeof attemptLedgerVersion;
  /** Canonical logical request ID — same across all retries and related operations. */
  readonly requestId: string;
  /** Teacher/account initiating the request. */
  readonly teacherId: string;
  /** Operation type. */
  readonly operation: "ground" | "generate" | "repair" | "fallback" | "cache_hit";
  /** Model used for this attempt. */
  readonly model: string;
  /** Provider name. */
  readonly provider: "openai" | "ollama" | "mock";
  /** Request task type. */
  readonly task: "worksheet" | "exam" | "lesson_plan";
  /** Document type (for exams). */
  readonly documentType?: string;
  /** Assessment subtype (for exams). */
  readonly assessmentType?: string;
  /** Grounding mode. */
  readonly groundingMode: "REVIEWED_TEXT_PLUS_VISUAL" | "RECONSTRUCTED_TEXT_PLUS_VISUAL" | "VISUAL_ONLY";
  /** Whether this was a dev override. */
  readonly devOverride: boolean;
  /** Logical generation request ID for idempotency. */
  readonly logicalRequestId: string;
  /** Attempt ID (unique per provider call). */
  readonly attemptId: string;
  /** Provider-assigned request ID. */
  readonly providerRequestId?: string;
  /** HTTP status from provider. */
  readonly httpStatus?: number;
  /** Provider status code. */
  readonly providerStatus?: string;
  /** Provider-reported incomplete reason (e.g., max_output_tokens). */
  readonly incompleteReason?: string;
  /** Token usage. */
  readonly usage: OpenAIUsage;
  /** Estimated cost in USD. */
  readonly estimatedCostUsd?: number;
  /** Timestamp. */
  readonly timestamp: string;
  /** Outcome status. */
  readonly status: "completed" | "failed" | "incomplete" | "cached";
  /** Error code if failed. */
  readonly errorCode?: string;
  /** Error message if failed. */
  readonly errorMessage?: string;
  /** Validation diagnostic if validation failed. */
  readonly validationDiagnostic?: {
    readonly path: string;
    readonly validator: string;
    readonly expected: string;
    readonly actual: string;
  };
  /** Grounding cache hit. */
  readonly groundingCacheHit: boolean;
  /** Fallback used. */
  readonly fallbackUsed: boolean;
  /** Resource ID (artifact ID when persisted). */
  readonly resourceId?: string;
  /** Avoided input tokens (cache hit). */
  readonly avoidedInputTokens?: number;
  /** Avoided cost in USD (cache hit). */
  readonly avoidedUsd?: number;
}

export interface AttemptLedgerEntryV2 extends AttemptLedgerEntry {
  readonly version: "attempt-ledger-v1";
}

/**
 * Creates a new attempt ledger entry with all required fields.
 */
export function createAttemptLedgerEntry(params: {
  requestId: string;
  teacherId: string;
  operation: "ground" | "generate" | "repair" | "fallback" | "cache_hit";
  model: string;
  provider: "openai" | "ollama" | "mock";
  task: "worksheet" | "exam" | "lesson_plan";
  documentType?: string;
  assessmentType?: string;
  groundingMode: "REVIEWED_TEXT_PLUS_VISUAL" | "RECONSTRUCTED_TEXT_PLUS_VISUAL" | "VISUAL_ONLY";
  devOverride: boolean;
  logicalRequestId: string;
  attemptId: string;
  providerRequestId?: string;
  httpStatus?: number;
  providerStatus?: string;
  incompleteReason?: string;
  usage: { inputTokens: number; cachedInputTokens: number; outputTokens: number };
  estimatedCostUsd?: number;
  status: "completed" | "failed" | "incomplete" | "cached";
  errorCode?: string;
  errorMessage?: string;
  validationDiagnostic?: {
    path: string;
    validator: string;
    expected: string;
    actual: string;
  };
  groundingCacheHit: boolean;
  fallbackUsed: boolean;
  resourceId?: string;
  avoidedInputTokens?: number;
  avoidedUsd?: number;
}): {
  version: "attempt-ledger-v1";
  requestId: string;
  teacherId: string;
  operation: "ground" | "generate" | "repair" | "fallback" | "cache_hit";
  model: string;
  provider: "openai" | "ollama" | "mock";
  task: "worksheet" | "exam" | "lesson_plan";
  documentType?: string;
  assessmentType?: string;
  groundingMode: "REVIEWED_TEXT_PLUS_VISUAL" | "RECONSTRUCTED_TEXT_PLUS_VISUAL" | "VISUAL_ONLY";
  devOverride: boolean;
  logicalRequestId: string;
  attemptId: string;
  providerRequestId?: string;
  httpStatus?: number;
  providerStatus?: string;
  incompleteReason?: string;
  usage: { inputTokens: number; cachedInputTokens: number; outputTokens: number };
  estimatedCostUsd?: number;
  timestamp: string;
  status: "completed" | "failed" | "incomplete" | "cached";
  errorCode?: string;
  errorMessage?: string;
  validationDiagnostic?: {
    path: string;
    validator: string;
    expected: string;
    actual: string;
  };
  groundingCacheHit: boolean;
  fallbackUsed: boolean;
  resourceId?: string;
  avoidedInputTokens?: number;
  avoidedUsd?: number;
} {
  return {
    version: "attempt-ledger-v1",
    requestId: params.requestId,
    teacherId: params.teacherId,
    operation: params.operation,
    model: params.model,
    provider: params.provider,
    task: params.task,
    documentType: params.documentType,
    assessmentType: params.assessmentType,
    groundingMode: params.groundingMode,
    devOverride: params.devOverride,
    logicalRequestId: params.logicalRequestId,
    attemptId: params.attemptId,
    providerRequestId: params.providerRequestId,
    httpStatus: params.httpStatus,
    providerStatus: params.providerStatus,
    incompleteReason: params.incompleteReason,
    usage: params.usage,
    estimatedCostUsd: params.estimatedCostUsd,
    timestamp: new Date().toISOString(),
    status: params.status,
    errorCode: params.errorCode,
    errorMessage: params.errorMessage,
    validationDiagnostic: params.validationDiagnostic,
    groundingCacheHit: params.groundingCacheHit,
    fallbackUsed: params.fallbackUsed,
    resourceId: params.resourceId,
    avoidedInputTokens: params.avoidedInputTokens,
    avoidedUsd: params.avoidedUsd,
  };
}

/**
 * Reconciles attempt ledger entries for a given logical request.
 * Returns reconciliation result with any discrepancies.
 */
export interface LedgerReconciliation {
  readonly requestId: string;
  readonly totalEntries: number;
  readonly terraCalls: number;
  readonly lunaCalls: number;
  readonly terraCostUsd: number;
  readonly lunaCostUsd: number;
  readonly totalCostUsd: number;
  readonly usageRows: number;
  readonly diagnosticRows: number;
  readonly groundingAttempts: number;
  readonly discrepancies: ReconciliationDiscrepancy[];
  readonly reconciled: boolean;
}

export interface ReconciliationDiscrepancy {
  readonly type: "MISSING_USAGE_ROW" | "MISSING_DIAGNOSTIC_ROW" | "COST_MISMATCH" | "MISSING_ATTEMPT_ROW" | "DUPLICATE_ENTRIES";
  readonly severity: "HIGH" | "MEDIUM" | "LOW";
  readonly description: string;
  readonly affectedEntries: string[];
}

/**
 * Reconciles all attempt ledger entries for a logical request.
 * Ensures 1 usage row = 1 diagnostic row = N attempt rows for success/failure.
 */
export function reconcileAttemptLedger(
  requestId: string,
  teacherId: string,
  store: any // OpenAIPilotStore
): LedgerReconciliation {
  const events = store.events(teacherId, requestId);
  
  const calls = events.filter((e: { operation: string }) => e.operation !== "cache_hit");
  
  let terraCalls = 0, lunaCalls = 0;
  let terraCostUsd = 0, lunaCostUsd = 0, totalCostUsd = 0;
  
  for (const e of calls) {
    const cost = (e as { estimatedCostUsd?: number; operation: string }).estimatedCostUsd ?? 0;
    totalCostUsd += cost;
    if ((e as { operation: string }).operation === "ground") {
      terraCalls++;
      terraCostUsd += cost;
    } else {
      lunaCalls++;
      lunaCostUsd += cost;
    }
  }
  
  const discrepancies: ReconciliationDiscrepancy[] = [];
  
  // Check 1: usage rows vs diagnostic rows
  const usageRows = calls.filter((e: { operation: string }) => e.operation === "generate" || e.operation === "ground").length;
  const diagnosticRows = calls.filter((e: { validationDiagnostic?: unknown }) => e.validationDiagnostic !== undefined).length;
  if (usageRows !== diagnosticRows) {
    discrepancies.push({
      type: "MISSING_DIAGNOSTIC_ROW",
      severity: "HIGH",
      description: `${usageRows} usage rows but ${diagnosticRows} diagnostic rows`,
      affectedEntries: calls.filter((e: { validationDiagnostic?: unknown }) => !e.validationDiagnostic).map((e: { attemptId?: string }) => e.attemptId ?? ""),
    });
  }
  
  // Check 2: cost reconciliation
  // const reservedTerra = 0; // Would need to query reservations
  // const reservedLuna = 0;
  // ... cost reconciliation logic
  
  const groundingAttempts = calls.filter((e: { operation: string }) => e.operation === "ground").length;
  
  return {
    requestId,
    totalEntries: events.length,
    terraCalls,
    lunaCalls,
    terraCostUsd,
    lunaCostUsd,
    totalCostUsd,
    usageRows,
    diagnosticRows,
    groundingAttempts,
    discrepancies,
    reconciled: discrepancies.length === 0,
  };
}

/**
 * Creates a recoverable idempotency error when the artifact is missing.
 */
export function createReplacementIdRequiredError(requestId: string, logicalRequestId: string): Error & { code: string; replacementRequired: true } {
  const error = new Error("Prior artifact missing; client must supply a replacement idempotency key") as Error & { code: string; replacementRequired: true };
  error.code = "REPLACEMENT_ID_REQUIRED";
  (error as any).replacementRequired = true;
  (error as any).logicalRequestId = logicalRequestId;
  (error as any).originalRequestId = requestId;
  return error;
}

/**
 * Creates a 409 conflict error for already-completed requests with existing artifact.
 */
export function createRequestAlreadyCompletedError(artifactId: string, logicalRequestId: string): Error & { code: string; artifactId: string } {
  const error = new Error("Generation request already completed") as Error & { code: string; artifactId: string };
  error.code = "REQUEST_ALREADY_COMPLETED";
  (error as any).artifactId = artifactId;
  (error as any).logicalRequestId = logicalRequestId;
  return error;
}