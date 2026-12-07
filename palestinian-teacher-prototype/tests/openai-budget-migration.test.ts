import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { migrateProfileDb } from "../server/local/profile-db.ts";
import { openAIPilotStore } from "../server/local/openai-ledger.ts";

for (const existing of [false, true]) test(`budget migration preserves ${existing ? "existing" : "fresh"} database and survives reopen`, (t) => {
  const folder = mkdtempSync(join(tmpdir(), "budget-migration-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const path = join(folder, "db.sqlite3");
  if (existing) {
    const db = new DatabaseSync(path);
    db.exec(readFileSync(new URL("../db/migrations/001_teacher_profiles.sql", import.meta.url), "utf8"));
    db.exec(`CREATE TABLE schema_migrations (name TEXT PRIMARY KEY NOT NULL);
      INSERT INTO schema_migrations VALUES ('001_teacher_profiles.sql');
      INSERT INTO teacher_profiles(id,user_id,display_name,created_at,updated_at) VALUES ('p','u','Teacher','now','now');
      INSERT INTO teacher_teaching_scopes(id,teacher_profile_id,grade_id,created_at,updated_at) VALUES ('s','p','grade-08','now','now');
      CREATE TABLE visual_artifacts (id TEXT PRIMARY KEY, owner TEXT, generated_at TEXT, original TEXT, draft TEXT);
      INSERT INTO visual_artifacts VALUES ('a','u','now','resource',NULL);
      CREATE TABLE pilot_budget_reservations (request_id TEXT PRIMARY KEY, reserved_microusd INTEGER NOT NULL,
        actual_microusd INTEGER, status TEXT NOT NULL, created_at TEXT NOT NULL, completed_at TEXT);
      INSERT INTO pilot_budget_reservations VALUES ('legacy',5,2,'COMPLETED','now','now');`);
    db.close();
  }
  migrateProfileDb(path);
  const store = openAIPilotStore(path);
  assert.equal(store.reserveBudget("request-1", 10), true);
  store.close();
  migrateProfileDb(path);
  const db = new DatabaseSync(path);
  const cols = db.prepare("PRAGMA table_info(pilot_budget_reservations)").all().map((row) => row.name);
  for (const name of ["id", "pilot_id", "generation_request_id", "provider", "model", "operation", "status", "reserved_microusd", "actual_microusd", "created_at", "updated_at", "completed_at", "expires_at"]) assert.ok(cols.includes(name));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM pilot_budget_reservations").get()?.n, existing ? 2 : 1);
  assert.throws(() => db.prepare("INSERT INTO pilot_budget_reservations(request_id,pilot_id,generation_request_id,reserved_microusd,status,created_at) VALUES ('other','openai-grade8-pilot-v1','request-1',1,'RESERVED','now')").run());
  if (existing) {
    assert.equal(db.prepare("SELECT generation_request_id FROM pilot_budget_reservations WHERE request_id='legacy'").get()?.generation_request_id, "legacy");
    assert.equal(db.prepare("SELECT display_name FROM teacher_profiles WHERE id='p'").get()?.display_name, "Teacher");
    assert.equal(db.prepare("SELECT grade_id FROM teacher_teaching_scopes WHERE id='s'").get()?.grade_id, "grade-08");
    assert.equal(db.prepare("SELECT original FROM visual_artifacts WHERE id='a'").get()?.original, "resource");
  }
  db.close();
});
