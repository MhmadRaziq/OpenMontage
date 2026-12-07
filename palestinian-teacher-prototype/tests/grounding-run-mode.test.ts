import assert from "node:assert/strict";
import { test } from "node:test";
import { parseGroundingRunMode as parse, dispatchGroundingExecution as dispatch } from "../server/local/grounding-run-mode.ts";
import { evaluateGroundingRetryEligibility as eligibility } from "../server/local/grounding-retry-eligibility.ts";

test("attempt-2 execute CLI parses independently of preflight", () => {
  assert.deepEqual(parse(["--attempt", "2", "--execute"]), { attempt: 2, execute: true, preflight: false });
  assert.throws(() => parse(["--attempt", "3"]), /INVALID_ATTEMPT_NUMBER/);
});
for (const [name, args, eligible, expected] of [
  ["preflight never dispatches", ["--attempt", "2", "--preflight"], true, 0],
  ["eligible execution dispatches once", ["--attempt", "2", "--execute"], true, 1],
  ["blocked execution never dispatches", ["--attempt", "2", "--execute"], false, 0],
  ["missing execute never dispatches", ["--attempt", "2"], true, 0],
  ["preflight overrides execute", ["--attempt", "2", "--preflight", "--execute"], true, 0],
] as const) test(name, async () => {
  let calls = 0;
  const mode = parse([...args]);
  const decision = eligibility({ requestedAttempt: mode.attempt, cacheStatus: "INVALID",
    priorAttempt: { status: eligible ? "NETWORK_ERROR" : "invalid_grounding_pack", providerUsagePresent: false },
    priorReservation: { status: "RELEASED" }, activeReservationCount: 0, validGroundingPackExists: false,
    attemptAlreadyExists: false });
  await dispatch(mode, decision.eligible, async () => { calls++; return "fake-completed"; });
  assert.equal(calls, expected);
});
