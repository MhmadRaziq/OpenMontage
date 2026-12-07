import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { BUDGET_HEARTBEAT_INTERVAL_MS, BUDGET_LEASE_DURATION_MS,
  executeGuardedOpenAIRequest } from "../server/local/guarded-openai.ts";
import { openAIPilotStore } from "../server/local/openai-ledger.ts";

function fixture(t: TestContext) {
  t.mock.timers.enable({ apis: ["Date", "setInterval"], now: 100_000 });
  const dir = mkdtempSync(join(tmpdir(), "budget-heartbeat-"));
  const path = join(dir, "ledger.sqlite3");
  const store = openAIPilotStore(path), foreign = openAIPilotStore(path), db = new DatabaseSync(path);
  t.after(() => { db.close(); foreign.close(); store.close(); rmSync(dir, { recursive: true, force: true }); });
  const refresh = t.mock.method(store, "refreshReservationLease");
  const reconcile = t.mock.method(store, "reconcileOwnedBudget");
  const row = () => db.prepare("SELECT * FROM pilot_budget_reservations WHERE request_id='attempt'").get();
  return { store, foreign, refresh, reconcile, row,
    options: { store, generationRequestId: "attempt", model: "gpt-6.1-terra",
      estimatedMaxCostMicroUsd: 200, limitMicroUsd: 1_000_000 } };
}

for (const scenario of ["success", "failure", "underrun", "lost-success", "lost-failure"] as const) {
  test(`guarded provider heartbeat: ${scenario}`, async (t) => {
    const { store, options, foreign, refresh, reconcile, row } = fixture(t);
    let settle!: () => void;
    const pending = new Promise<void>((resolve) => { settle = resolve; });
    let calls = 0;
    const execution = executeGuardedOpenAIRequest({ ...options,
      estimatedMaxCostMicroUsd: scenario === "underrun" ? 10 : options.estimatedMaxCostMicroUsd,
      execute: async (usage) => {
        calls++;
        assert.equal(row()?.status, "RESERVED");
        assert.equal(refresh.mock.callCount(), 0);
        await pending;
        if (scenario.endsWith("failure")) throw Error("fake provider failure");
        usage({ inputTokens: 50, outputTokens: 10 });
        return "result";
      },
    });
    const initial = row()!;
    assert.ok(initial.owner_id && initial.lease_token);
    assert.equal(initial.lease_version, 0);
    assert.equal(initial.lease_expires_at, Date.now() + BUDGET_LEASE_DURATION_MS);
    for (let version = 1; version <= 2; version++) {
      t.mock.timers.tick(BUDGET_HEARTBEAT_INTERVAL_MS);
      assert.equal(row()?.lease_version, version);
      assert.equal(row()?.lease_expires_at, Number(initial.lease_expires_at) + version * BUDGET_HEARTBEAT_INTERVAL_MS);
      assert.equal(row()?.status, "RESERVED");
      assert.equal(row()?.owner_id, initial.owner_id);
      assert.equal(row()?.lease_token, initial.lease_token);
      assert.equal(foreign.recoverExpiredLeases(Date.now()), 0);
    }
    const lost = scenario.startsWith("lost");
    if (scenario === "success" || scenario === "underrun") {
      t.mock.timers.tick(Number(initial.lease_expires_at) - Date.now());
      assert.equal(Date.now(), initial.lease_expires_at);
      assert.equal(row()?.lease_version, 3);
      assert.ok(Number(row()?.lease_expires_at) > Date.now());
      assert.equal(foreign.recoverExpiredLeases(Date.now()), 0);
      assert.equal(row()?.status, "RESERVED");
      assert.equal(row()?.owner_id, initial.owner_id);
      assert.equal(reconcile.mock.callCount(), 0);
    }
    if (lost) {
      // Simulate a paused owner by moving wall time without running its interval.
      t.mock.timers.setTime(Number(row()?.lease_expires_at));
      assert.equal(foreign.recoverExpiredLeases(Date.now()), 1);
      t.mock.timers.tick(BUDGET_HEARTBEAT_INTERVAL_MS);
      assert.ok(refresh.mock.callCount() > 2);
    }
    const beforeSettlement = row();
    settle();
    if (lost) {
      await assert.rejects(execution, /BUDGET_RESERVATION_LEASE_LOST/);
      assert.equal(reconcile.mock.callCount(), 0);
      assert.deepEqual(row(), beforeSettlement);
    } else if (scenario === "failure") {
      await assert.rejects(execution, /fake provider failure/);
      assert.equal(row()?.status, "RELEASED");
    } else {
      if (scenario === "underrun") await assert.rejects(execution, /COST_ESTIMATE_UNDERRUN/);
      else assert.equal(await execution, "result");
      assert.equal(row()?.status, "COMPLETED");
      assert.equal(row()?.actual_microusd, 100);
      if (scenario === "underrun") assert.equal(store.reserveBudget("next", 1, 100), false);
    }
    assert.equal(calls, 1);
    const terminal = row(), count = refresh.mock.callCount();
    t.mock.timers.tick(BUDGET_LEASE_DURATION_MS * 2);
    assert.equal(refresh.mock.callCount(), count);
    assert.deepEqual(row(), terminal);
  });
}

test("budget rejection creates neither reservation nor heartbeat", async (t) => {
  const { options, row, refresh } = fixture(t);
  const execute = t.mock.fn(async () => "unexpected");
  await assert.rejects(executeGuardedOpenAIRequest({ ...options, limitMicroUsd: 1, execute }), /PILOT_BUDGET_EXCEEDED/);
  t.mock.timers.tick(BUDGET_LEASE_DURATION_MS * 2);
  assert.equal(row(), undefined);
  assert.equal(execute.mock.callCount(), 0);
  assert.equal(refresh.mock.callCount(), 0);
});
