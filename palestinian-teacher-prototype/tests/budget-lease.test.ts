import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { openAIPilotStore } from "../server/local/openai-ledger.ts";
import { migrateProfileDb } from "../server/local/profile-db.ts";

test("refresh and recovery honor both SQLite commit orders without resurrecting a reservation", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "budget-lease-ordering-"));
  const path = join(folder, "db.sqlite3");
  const a = openAIPilotStore(path), b = openAIPilotStore(path);
  const observer = new DatabaseSync(path);
  t.after(() => {
    observer.close(); b.close(); a.close();
    rmSync(folder, { recursive: true, force: true });
  });
  const row = (id: string) => observer.prepare("SELECT * FROM pilot_budget_reservations WHERE request_id=?").get(id)!;
  const reserve = (id: string) => a.reserveBudget(id, 100, 1000,
    { ownerId: "owner-A", leaseToken: "token-A-" + id, now: 1000, leaseDuration: 1000 });

  assert.equal(reserve("refresh-first"), true);
  const original = row("refresh-first");
  const cleanupAt = Number(original.lease_expires_at);
  assert.equal(a.refreshReservationLease("refresh-first", "owner-A", "token-A-refresh-first", 0, cleanupAt - 1, 1000), true);
  const refreshed = row("refresh-first");
  assert.equal(refreshed.owner_id, "owner-A");
  assert.equal(refreshed.status, "RESERVED");
  assert.equal(refreshed.lease_version, 1);
  assert.ok(Number(refreshed.lease_expires_at) > cleanupAt);
  assert.equal(a.refreshReservationLease("refresh-first", "owner-A", "token-A-refresh-first", 0, cleanupAt, 1000), false);
  assert.equal(b.recoverExpiredLeases(cleanupAt), 0);
  assert.deepEqual(row("refresh-first"), refreshed);
  assert.equal(a.reconcileOwnedBudget("refresh-first", "owner-A", "token-A-refresh-first", 80, () => cleanupAt), true);
  assert.equal(b.recoverExpiredLeases(3000), 0);
  assert.equal(row("refresh-first").status, "COMPLETED");
  assert.equal(row("refresh-first").actual_microusd, 80);

  assert.equal(reserve("cleanup-first"), true);
  assert.equal(b.recoverExpiredLeases(cleanupAt), 1);
  const recovered = row("cleanup-first");
  assert.equal(recovered.status, "RELEASED");
  assert.equal(recovered.actual_microusd, null);
  // Even a stale timestamp from before expiry cannot revive a terminal row.
  assert.equal(a.refreshReservationLease("cleanup-first", "owner-A", "token-A-cleanup-first", 0, cleanupAt - 1, 1000), false);
  assert.equal(a.reconcileOwnedBudget("cleanup-first", "owner-A", "token-A-cleanup-first", 80, () => cleanupAt - 1), false);
  assert.equal(a.reconcileOwnedBudget("cleanup-first", "owner-A", "token-A-cleanup-first", null, () => cleanupAt - 1), false);
  assert.equal(b.recoverExpiredLeases(cleanupAt), 0);
  assert.deepEqual(row("cleanup-first"), recovered);
});

test("independent connections enforce lease ownership and recover only expired leases", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "budget-lease-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const path = join(folder, "db.sqlite3");
  migrateProfileDb(path);
  const a = openAIPilotStore(path), b = openAIPilotStore(path);
  assert.equal(a.reserveBudget("lease", 100, 1000, { ownerId: "A", leaseToken: "token-A", now: 1000, leaseDuration: 1000 }), true);
  assert.equal(b.recoverExpiredLeases(1500), 0);
  assert.equal(b.refreshReservationLease("lease", "B", "token-A", 0, 1500, 1000), false);
  assert.equal(b.refreshReservationLease("lease", "A", "wrong", 0, 1500, 1000), false);
  assert.equal(a.refreshReservationLease("lease", "A", "token-A", 0, 1500, 1000), true);
  assert.equal(a.refreshReservationLease("lease", "A", "token-A", 0, 1600, 1000), false);
  assert.equal(b.recoverExpiredLeases(2000), 0);
  assert.equal(b.reconcileOwnedBudget("lease", "B", "token-A", 20), false);
  assert.equal(b.reconcileOwnedBudget("lease", "B", "token-A", null), false);
  assert.equal(b.recoverExpiredLeases(2500), 1);
  assert.equal(a.refreshReservationLease("lease", "A", "token-A", 1, 2501, 1000), false);
  assert.equal(a.reconcileOwnedBudget("lease", "A", "token-A", 20), false);
  assert.equal(a.reconcileOwnedBudget("lease", "A", "token-A", null), false);
  a.close(); b.close(); migrateProfileDb(path);
  const db = new DatabaseSync(path);
  const row = db.prepare("SELECT status,owner_id,lease_version FROM pilot_budget_reservations WHERE request_id='lease'").get();
  assert.equal(row?.status, "RELEASED"); assert.equal(row?.owner_id, "A"); assert.equal(row?.lease_version, 1);
  assert.ok(db.prepare("SELECT name FROM schema_migrations WHERE name='004_budget_reservation_lease.sql'").get());
  db.close();
});

test("migration 004 upgrades existing migration 003 data and legacy unowned reservations", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "lease-upgrade-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const path = join(folder, "db.sqlite3"), db = new DatabaseSync(path);
  db.exec("CREATE TABLE schema_migrations(name TEXT PRIMARY KEY NOT NULL)");
  for (const name of ["001_teacher_profiles.sql", "002_openai_pilot_budget.sql", "003_generation_requests.sql"]) {
    db.exec(readFileSync(new URL("../db/migrations/" + name, import.meta.url), "utf8"));
    db.prepare("INSERT INTO schema_migrations VALUES (?)").run(name);
  }
  db.exec("INSERT INTO teacher_profiles(id,user_id,display_name,created_at,updated_at) VALUES ('p','u','Teacher','now','now'); INSERT INTO pilot_budget_reservations(request_id,reserved_microusd,status,created_at) VALUES ('legacy',10,'RESERVED','now')");
  db.close(); migrateProfileDb(path); migrateProfileDb(path);
  const store = openAIPilotStore(path);
  assert.equal(store.recoverExpiredLeases(1000), 1);
  store.close();
  const reopened = new DatabaseSync(path);
  assert.equal(reopened.prepare("SELECT display_name FROM teacher_profiles WHERE id='p'").get()?.display_name, "Teacher");
  assert.equal(reopened.prepare("SELECT status FROM pilot_budget_reservations WHERE request_id='legacy'").get()?.status, "RELEASED");
  reopened.close();
});
