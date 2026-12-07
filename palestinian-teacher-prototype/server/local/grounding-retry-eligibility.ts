export type GroundingRetryState = Readonly<{
  requestedAttempt: number;
  cacheStatus?: string;
  priorAttempt?: Readonly<{ status: string; providerUsagePresent: boolean }>;
  priorReservation?: Readonly<{ status: string }>;
  activeReservationCount: number;
  validGroundingPackExists: boolean;
  attemptAlreadyExists: boolean;
}>;

/** Pure decision only. The caller retains the same logical identity and all history. */
export function evaluateGroundingRetryEligibility(state: GroundingRetryState) {
  if (state.requestedAttempt !== 1 && state.requestedAttempt !== 2)
    return { eligible: false, reason: "INVALID_ATTEMPT_NUMBER" };
  if (state.requestedAttempt === 1)
    return { eligible: false, reason: "GROUNDING_IDEMPOTENCY_ALREADY_ATTEMPTED" };
  const eligible = state.cacheStatus === "INVALID" && state.priorAttempt?.status === "NETWORK_ERROR" &&
    state.priorAttempt.providerUsagePresent === false && state.priorReservation?.status === "RELEASED" &&
    state.activeReservationCount === 0 && state.validGroundingPackExists === false && state.attemptAlreadyExists === false;
  return { eligible, reason: eligible ? null : "GROUNDING_ATTEMPT_2_PRECONDITIONS_FAILED" };
}
