import assert from "node:assert/strict";
import test from "node:test";
import { evaluateLunaRetryEligibility as evaluate, parseLunaRunMode, dispatchLunaExecution, lunaLogicalRequestId } from "../server/local/luna-run-mode.ts";
import { providerAttemptId } from "../server/curriculum/cached-openai.ts";
const good = Object.freeze({ attempt: 2, priorStatus: "NETWORK_ERROR", priorReservation: "RELEASED", providerUsagePresent: false, activeReservations: 0, validWorksheetExists: false, packValid: true, attemptAlreadyExists: false });
for (const [name, patch, expected] of [
  ["attempt 1 failed history", { attempt: 1 }, false],
  ["eligible retry", {}, true],
  ["attempt exists", { attemptAlreadyExists: true }, false],
  ["active reservation", { activeReservations: 1 }, false],
  ["valid worksheet", { validWorksheetExists: true }, false],
  ["other prior status", { priorStatus: "invalid_output" }, false],
  ["reservation not released", { priorReservation: "RESERVED" }, false],
  ["usage present", { providerUsagePresent: true }, false],
  ["invalid pack", { packValid: false }, false],
] as const) test(String(name), () => { assert.equal(evaluate({ ...good, ...patch }).eligible, expected); });
test("attempt 4 rejected", () => assert.throws(() => parseLunaRunMode(["--attempt", "4", "--execute"]), /INVALID_ATTEMPT_NUMBER/));
test("same logical identity and immutable history", () => {
  const before = JSON.stringify(good);
  evaluate(good);
  assert.equal(JSON.stringify(good), before);
  assert.equal(providerAttemptId(lunaLogicalRequestId, "generate", [8,9,10,11,12,13,14], 2), lunaLogicalRequestId + ":generate:8,9,10,11,12,13,14:2");
});
for (const [name, flag, eligible, expected] of [
  ["preflight", "--preflight", true, 0], ["execute", "--execute", true, 1], ["blocked execute", "--execute", false, 0],
] as const) test(String(name), async () => {
  let calls = 0;
  await dispatchLunaExecution(parseLunaRunMode(["--attempt", "2", flag]), eligible, async () => { calls++; });
  assert.equal(calls, expected);
});

test("attempt 3 requires preserved provider-success validation-failure history", () => {
  const state = { ...good, attempt: 3, secondStatus: "unsupported_evidence", secondReservation: "COMPLETED", secondUsagePresent: true };
  assert.equal(parseLunaRunMode(["--attempt", "3", "--preflight"]).attempt, 3);
  assert.equal(evaluate(state).eligible, true);
  for (const patch of [{secondStatus:"NETWORK_ERROR"}, {secondReservation:"RELEASED"}, {secondUsagePresent:false}, {attemptAlreadyExists:true}, {priorStatus:undefined}])
    assert.equal(evaluate({...state, ...patch}).eligible, false);
});
