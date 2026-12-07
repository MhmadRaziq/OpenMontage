import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluateGroundingRetryEligibility as evaluate, type GroundingRetryState } from "../server/local/grounding-retry-eligibility.ts";
import { providerAttemptId } from "../server/curriculum/cached-openai.ts";

const valid = (): GroundingRetryState => ({ requestedAttempt: 2, cacheStatus: "INVALID",
  priorAttempt: { status: "NETWORK_ERROR", providerUsagePresent: false }, priorReservation: { status: "RELEASED" },
  activeReservationCount: 0, validGroundingPackExists: false, attemptAlreadyExists: false });
test("attempt 1 with INVALID cache is blocked", () => assert.equal(evaluate({ ...valid(), requestedAttempt: 1 }).eligible, false));
test("attempt 2 with released network failure and no usage is eligible", () => assert.equal(evaluate(valid()).eligible, true));
test("existing attempt 2 is blocked", () => assert.equal(evaluate({ ...valid(), attemptAlreadyExists: true }).eligible, false));
test("active reservation is blocked", () => assert.equal(evaluate({ ...valid(), activeReservationCount: 1 }).eligible, false));
test("valid GroundingPack is blocked", () => assert.equal(evaluate({ ...valid(), validGroundingPackExists: true, cacheStatus: "VALID" }).eligible, false));
test("non-network prior outcomes are blocked", () => {
  for (const status of ["completed", "invalid_grounding_pack", "PERMISSION_DENIED"])
    assert.equal(evaluate({ ...valid(), priorAttempt: { status, providerUsagePresent: false } }).eligible, false);
  assert.equal(evaluate({ ...valid(), priorAttempt: undefined }).eligible, false);
});
test("unreleased or missing reservation is blocked", () => {
  assert.equal(evaluate({ ...valid(), priorReservation: { status: "COMPLETED" } }).eligible, false);
  assert.equal(evaluate({ ...valid(), priorReservation: undefined }).eligible, false);
});
test("provider usage is blocked", () => assert.equal(evaluate({ ...valid(), priorAttempt: { status: "NETWORK_ERROR", providerUsagePresent: true } }).eligible, false));
test("attempt 3 is rejected", () => assert.deepEqual(evaluate({ ...valid(), requestedAttempt: 3 }), { eligible: false, reason: "INVALID_ATTEMPT_NUMBER" }));
test("evaluation preserves frozen attempt and failed cache history", () => {
  const input = valid(); Object.freeze(input.priorAttempt); Object.freeze(input.priorReservation); Object.freeze(input);
  const before = structuredClone(input); evaluate(input); assert.deepEqual(input, before);
});
test("provider ordinals preserve logical identity and original attempt ID", () => {
  const logical = "synthetic-logical-identity"; const pages = [8, 9, 10, 11, 12, 13, 14];
  const original = providerAttemptId(logical, "ground", pages, 1);
  evaluate(valid());
  assert.equal(original, logical + ":ground:8,9,10,11,12,13,14:1");
  assert.equal(providerAttemptId(logical, "ground", pages, 2), logical + ":ground:8,9,10,11,12,13,14:2");
  assert.equal(providerAttemptId(logical, "ground", pages, 1), original);
});
