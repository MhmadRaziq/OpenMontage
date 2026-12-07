import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { emptySetup } from "../src/features/auth/model.ts";
import { migrateProfileDb, openProfileDb, readTeacherCatalog, scopeKey, seedProfiles, vocationalFixture } from "../server/local/profile-db.ts";
import { localIdentity } from "../server/local/session.ts";
import { canTeacherAccessAssignment, getBooksForTeacher, teacherPrincipal } from "../server/curriculum/teacher-access.ts";

const setup = { ...emptySetup, step: 4, completed: true };
const a = { id: "local-teacher-1" } as const;
const b = { id: "local-teacher-2" } as const;
const c = { id: "local-teacher-3" } as const;
const pilot = "official-375efc827963afb6f9";
const tree = readTeacherCatalog();

function tempDb(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "local-teacher-profiles-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, "profiles.sqlite3");
}

test("profiles, scope subjects, active scope and sessions survive closing and reopening SQLite", (t) => {
  const path = tempDb(t);
  migrateProfileDb(path);
  migrateProfileDb(path);
  seedProfiles(path, tree);
  const first = openProfileDb(path);
  assert.equal(first.getCurrentTeacherProfile({ id: "local-teacher-empty" })?.account.setup.completed, false);
  const token = first.signIn(a.id);
  first.replaceProfile(a, { ...setup, school: " مدرسة التجربة ", teachingPairs: [
    "g8/science", "grade-08/science", "grade-08/technology", "grade-07/science",
  ] }, tree);
  first.selectScope(a, scopeKey("grade-08"));
  assert.throws(() => first.selectScope(b, scopeKey("grade-08")));
  first.close();
  seedProfiles(path, tree);
  const reopened = openProfileDb(path);
  try {
    assert.deepEqual(reopened.getCurrentUser(token), a);
    const profile = reopened.getCurrentTeacherProfile(a)!;
    assert.equal(profile.activeScope, scopeKey("grade-08"));
    assert.equal(profile.account.setup.school, "مدرسة التجربة");
    assert.deepEqual(profile.account.setup.teachingPairs, ["grade-07/science", "grade-08/science", "grade-08/technology"]);
    assert.deepEqual(reopened.getCurrentTeacherProfile(b)?.account.setup.teachingPairs, ["grade-07/science"]);
    const sql = new DatabaseSync(path);
    try {
      assert.equal(sql.prepare("SELECT count(*) AS count FROM teacher_scope_subjects s JOIN teacher_teaching_scopes t ON t.id=s.teaching_scope_id JOIN teacher_profiles p ON p.id=t.teacher_profile_id WHERE p.user_id=?").get(a.id)?.count, 3);
    } finally { sql.close(); }
    reopened.replaceProfile(a, { ...setup, teachingPairs: ["grade-07/science"] }, tree);
    assert.equal(reopened.getCurrentTeacherProfile(a)?.activeScope, null);
    const next = reopened.signIn(b.id, token);
    assert.equal(reopened.getCurrentUser(token), undefined);
    assert.deepEqual(reopened.getCurrentUser(next), b);
    reopened.signOut(next);
    assert.equal(reopened.getCurrentUser(next), undefined);
  } finally { reopened.close(); }
});

test("invalid grade, branch, specialization and subject leave previous profile and active scope intact", (t) => {
  const path = tempDb(t);
  migrateProfileDb(path);
  seedProfiles(path, tree);
  const db = openProfileDb(path);
  try {
    db.selectScope(a, scopeKey("grade-08"));
    for (const pair of ["grade-13/science", "grade-08/science/industrial", "grade-08/alien-subject",
      "grade-11/science/industrial/fixture-mobile-applications", "grade-08/science//bogus", "grade-08/science///extra"]) {
      assert.throws(() => db.replaceProfile(a, { ...setup, teachingPairs: ["g7/science", pair] }, tree));
    }
    assert.deepEqual(db.getCurrentTeacherProfile(a)?.account.setup.teachingPairs, ["grade-08/science"]);
    assert.equal(db.getCurrentTeacherProfile(a)?.activeScope, scopeKey("grade-08"));
    const special = vocationalFixture(tree);
    const saved = db.getCurrentTeacherProfile(c)!.account.setup.teachingPairs;
    assert.deepEqual(saved, [special.pair]);
    assert.deepEqual(getBooksForTeacher(tree, saved).tree.assignments, {});
    assert.equal(Object.keys(getBooksForTeacher(special.tree, saved).tree.assignments).length, 1);
  } finally { db.close(); }
});

test("server identity uses stored scopes, rejects forged and stale identities, and fails closed when SQLite is missing or corrupt", async (t) => {
  const path = tempDb(t);
  const request = (token: string, context?: string) => ({
    headers: { host: "127.0.0.1:5193", cookie: "teacher_local_session=" + token,
      "x-teacher-context": context, "x-local-teacher-fixture": encodeURIComponent(JSON.stringify({ id: a.id, teachingPairs: ["grade-08/science"] })) },
    socket: { remoteAddress: "127.0.0.1" },
  });
  const local = localIdentity({ dbPath: path });
  const authenticate = teacherPrincipal({ local });
  await assert.rejects(authenticate(request("b".repeat(64))));
  migrateProfileDb(path);
  seedProfiles(path, tree);
  const db = openProfileDb(path);
  const token = db.signIn(b.id);
  db.close();
  const principal = await authenticate(request(token));
  assert.equal(principal?.id, b.id);
  assert.deepEqual(principal?.teachingPairs, ["grade-07/science"]);
  assert.equal(canTeacherAccessAssignment(getBooksForTeacher(tree, principal!.teachingPairs).tree, pilot), false);
  assert.equal(await authenticate(request(token, a.id)), null);
  assert.equal(await authenticate(request("a".repeat(64))), null);
  writeFileSync(path, "not a database");
  await assert.rejects(authenticate(request(token)));
});
