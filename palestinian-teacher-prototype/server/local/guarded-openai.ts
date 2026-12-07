import { randomUUID } from "node:crypto";
import { GenerationError } from "../../src/lib/generation-contract.ts";
import { estimatedUsd, type OpenAIPilotStore } from "./openai-ledger.ts";
import type { OpenAIUsage } from "../openai-responses.ts";

const processOwnerId = randomUUID();
export const BUDGET_LEASE_DURATION_MS = 45_000;
export const BUDGET_HEARTBEAT_INTERVAL_MS = 15_000;

export async function executeGuardedOpenAIRequest<T>(options: {
  store: OpenAIPilotStore; generationRequestId: string; model: string;
  estimatedMaxCostMicroUsd?: number; limitMicroUsd: number;
  execute: (recordUsage: (usage: OpenAIUsage) => void) => Promise<T>;
}): Promise<T> {
  const { store, generationRequestId, model, estimatedMaxCostMicroUsd, limitMicroUsd } = options;
  if (!generationRequestId || !Number.isSafeInteger(estimatedMaxCostMicroUsd) || !estimatedMaxCostMicroUsd || estimatedMaxCostMicroUsd < 1)
    throw new GenerationError("PILOT_COST_ESTIMATE_UNAVAILABLE");
  const leaseToken = randomUUID();
  const now = Date.now();
  try {
    if (!store.reserveBudget(generationRequestId, estimatedMaxCostMicroUsd, limitMicroUsd,
      { ownerId: processOwnerId, leaseToken, now, leaseDuration: BUDGET_LEASE_DURATION_MS }))
      throw new GenerationError("PILOT_BUDGET_EXCEEDED");
  } catch (error) {
    if (error instanceof Error && /^REQUEST_(ALREADY_IN_PROGRESS|ALREADY_COMPLETED|ID_REQUIRES_REPLACEMENT)$/.test(error.message))
      throw new GenerationError(error.message);
    throw error;
  }
  let version = 0;
  let expiresAt = now + BUDGET_LEASE_DURATION_MS;
  let leaseLost = false;
  const heartbeat = setInterval(() => {
    const refreshedAt = Date.now();
    try {
      // SQLite refresh is synchronous, so ticks cannot overlap on this connection.
      if (store.refreshReservationLease(generationRequestId, processOwnerId, leaseToken, version,
        refreshedAt, BUDGET_LEASE_DURATION_MS)) {
        version++;
        expiresAt = refreshedAt + BUDGET_LEASE_DURATION_MS;
        return;
      }
    } catch {
      // A failed write leaves ownership uncertain. Fail closed on settlement.
    }
    leaseLost = true;
    clearInterval(heartbeat);
  }, BUDGET_HEARTBEAT_INTERVAL_MS);
  heartbeat.unref();
  function reconcile(actual: number | null) {
    if (leaseLost || Date.now() >= expiresAt ||
      !store.reconcileOwnedBudget(generationRequestId, processOwnerId, leaseToken, actual))
      throw new GenerationError("BUDGET_RESERVATION_LEASE_LOST");
  }
  let usage: OpenAIUsage | undefined;
  try {
    let result: T;
    try {
      result = await options.execute((value) => { usage = value; });
    } catch (error) {
      const cost = usage && estimatedUsd(model, usage);
      reconcile(cost === undefined ? null : Math.ceil(cost * 1_000_000));
      throw error;
    }
    const cost = usage && estimatedUsd(model, usage);
    reconcile(cost === undefined ? null : Math.ceil(cost * 1_000_000));
    if (cost === undefined) throw new GenerationError("PILOT_ACTUAL_COST_UNAVAILABLE");
    return result;
  } finally {
    clearInterval(heartbeat);
  }
}
