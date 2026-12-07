import { promisify } from "node:util";
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { encodeTeachingPath, makeCurriculumRepository, type TeacherTree } from "../../src/data/teacher-curriculum.ts";
import { emptySetup, firstResourcePaths, roleLabels, type TeacherAccount, type TeacherSetup } from "../../src/features/auth/model.ts";

export const defaultProfileDb = "data/teacher-platform.sqlite3";
export const localUsers = {
  "local-teacher-1": "معلم 1",
  "local-teacher-2": "معلم 2",
  "local-teacher-3": "معلم 3",
  "local-teacher-empty": "معلم جديد",
} as const;
export type LocalUserId = keyof typeof localUsers;
export type AuthenticatedUser = { id: string };
type Scope = { id: string; grade_id: string; branch_id: string; specialization_id: string };
type Profile = {
  id: string; user_id: string; display_name: string; role: TeacherSetup["role"]; school: string;
  onboarding_step: number; onboarding_completed: number; first_resource: TeacherSetup["resource"]; last_active_scope_id: string | null;
};
const sha = (value: string) => createHash("sha256").update(value).digest("hex");
export const scopeKey = (grade?: string, branch?: string, specialization?: string) =>
  JSON.stringify([grade || null, branch || null, specialization || null]);
const age = 30 * 24 * 60 * 60;
export const duration = age;
const migrationsDir = new URL("../../db/migrations/", import.meta.url);
const migrations = readdirSync(migrationsDir).filter((name) => /^\d+_.+\.sql$/.test(name)).sort();
export class InvalidProfile extends Error {}

export function readTeacherCatalog(): TeacherTree {
  return JSON.parse(readFileSync("curriculum-final/TEACHER-LIBRARY-TREE.json", "utf8")) as TeacherTree;
}

export function migrateProfileDb(path: string) {
  mkdirSync(dirname(resolve(path)), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: true });
  try {
    db.exec("PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL; BEGIN IMMEDIATE");
    db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY NOT NULL)");
    for (const name of migrations) {
      if (db.prepare("SELECT name FROM schema_migrations WHERE name = ?").get(name)) continue;
      db.exec(readFileSync(new URL(name, migrationsDir), "utf8"));
      db.prepare("INSERT INTO schema_migrations (name) VALUES (?)").run(name);
    }
    db.exec("COMMIT");
  } finally {
    db.close();
  }
}

export function openProfileDb(path: string) {
  if (!existsSync(path)) throw Error("Local profile database unavailable");
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: true });
  try {
    db.exec("PRAGMA busy_timeout=3000");
    const installed = db.prepare("SELECT name FROM schema_migrations").all();
    if (migrations.some((name) => !installed.some((row) => row.name === name))) throw Error("Local profile database needs migration");
  } catch (error) {
    db.close();
    throw error;
  }
  const profile = (userId: string) => db.prepare("SELECT * FROM teacher_profiles WHERE user_id = ?").get(userId) as Profile | undefined;
  const scopes = (profileId: string) => db.prepare(`SELECT id, grade_id, branch_id, specialization_id
    FROM teacher_teaching_scopes WHERE teacher_profile_id = ? ORDER BY grade_id, branch_id, specialization_id`).all(profileId) as Scope[];
  function transaction<T>(run: () => T) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = run();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  function ensureUser(userId: LocalUserId) {
    const now = new Date().toISOString();
    return db.prepare(`INSERT INTO teacher_profiles (id, user_id, display_name, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id) DO NOTHING`).run("teacher-" + sha(userId).slice(0, 24), userId, localUsers[userId], now, now).changes > 0;
  }

  function getCurrentUser(token?: string): AuthenticatedUser | undefined {
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
    const row = db.prepare(`SELECT p.user_id AS id FROM local_sessions s JOIN teacher_profiles p
      ON p.id = s.teacher_profile_id WHERE s.token_hash = ? AND s.expires_at > ?`).get(sha(token), Date.now());
    return typeof row?.id === "string" ? { id: row.id } : undefined;
  }

  function getCurrentTeacherProfile(user: AuthenticatedUser) {
    // A consistent snapshot avoids mixing the previous profile and updated scopes.
    const rows = db.prepare(`SELECT p.*, t.id AS scope_id, t.grade_id, t.branch_id, t.specialization_id, s.subject_id
      FROM teacher_profiles p LEFT JOIN teacher_teaching_scopes t ON t.teacher_profile_id=p.id
      LEFT JOIN teacher_scope_subjects s ON s.teaching_scope_id=t.id WHERE p.user_id=?
      ORDER BY t.grade_id, t.branch_id, t.specialization_id, s.subject_id`).all(user.id) as (Profile & {
        scope_id: string | null; grade_id: string; branch_id: string; specialization_id: string; subject_id: string | null;
      })[];
    const row = rows[0];
    if (!row) return;
    const selected = rows.find((entry) => entry.last_active_scope_id === entry.scope_id && entry.scope_id && entry.subject_id);
    const credential = db.prepare("SELECT email FROM teacher_credentials WHERE teacher_id=?").get(user.id);
    const account: TeacherAccount = { id: user.id, email: String(credential?.email??""), name: row.display_name, avatar: "", provider: credential ? "email" : "local",
      setup: { role: row.role, school: row.school, step: row.onboarding_step, completed: row.onboarding_completed === 1,
        resource: row.first_resource, teachingPairs: rows.flatMap((item) => item.subject_id ? [encodeTeachingPath({
          gradeId: item.grade_id, branchId: item.branch_id, specializationId: item.specialization_id, subjectId: item.subject_id,
        })] : []) } };
    return { account, activeScope: selected ? scopeKey(selected.grade_id, selected.branch_id, selected.specialization_id) : null };
  }

  function replaceProfile(user: AuthenticatedUser, input: unknown, catalog: TeacherTree) {
    if (!input || typeof input !== "object") throw new InvalidProfile();
    const next = input as TeacherSetup;
    if (!(next.role === null || (typeof next.role === "string" && Object.hasOwn(roleLabels, next.role))) ||
        typeof next.school !== "string" || next.school.length > 160 || !Number.isInteger(next.step) || next.step < 1 || next.step > 4 ||
        typeof next.completed !== "boolean" || !(next.resource === null || (typeof next.resource === "string" && Object.hasOwn(firstResourcePaths, next.resource))) ||
        !Array.isArray(next.teachingPairs) || next.teachingPairs.length > 100) throw new InvalidProfile();
    const repository = makeCurriculumRepository(catalog);
    const requested = new Map<string, { grade: string; branch: string; specialization: string; subjects: Set<string> }>();
    for (const pair of next.teachingPairs) {
      if (typeof pair !== "string" || pair.length > 300 || pair.split("/").length > 4) throw new InvalidProfile();
      const match = repository.teachingPath(pair)?.coordinates;
      if (!match?.gradeId || !match.subjectId) throw new InvalidProfile();
      const { gradeId: grade, branchId: branch = "", specializationId: specialization = "" } = match;
      const key = scopeKey(grade, branch, specialization);
      const existing = requested.get(key) ?? { grade, branch, specialization, subjects: new Set() };
      existing.subjects.add(match.subjectId);
      requested.set(key, existing);
    }
    return transaction(() => {
      const row = profile(user.id);
      if (!row) throw new InvalidProfile();
      const now = new Date().toISOString();
      const keep = new Set<string>();
      for (const [key, scope] of requested) {
        const id = "scope-" + sha(row.id + key).slice(0, 32);
        keep.add(id);
        db.prepare(`INSERT INTO teacher_teaching_scopes VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at`).run(id, row.id, scope.grade, scope.branch, scope.specialization, now, now);
        for (const subject of scope.subjects) db.prepare(`INSERT INTO teacher_scope_subjects VALUES (?, ?, ?)
          ON CONFLICT(teaching_scope_id,subject_id) DO NOTHING`).run(id, subject, now);
        for (const entry of db.prepare("SELECT subject_id FROM teacher_scope_subjects WHERE teaching_scope_id=?").all(id)) {
          if (!scope.subjects.has(String(entry.subject_id)))
            db.prepare("DELETE FROM teacher_scope_subjects WHERE teaching_scope_id=? AND subject_id=?").run(id, entry.subject_id);
        }
      }
      for (const existing of scopes(row.id)) if (!keep.has(existing.id))
        db.prepare("DELETE FROM teacher_teaching_scopes WHERE id=? AND teacher_profile_id=?").run(existing.id, row.id);
      db.prepare(`UPDATE teacher_profiles SET role=?, school=?, onboarding_step=?, onboarding_completed=?, first_resource=?, updated_at=?
        WHERE id=?`).run(next.role, next.school.trim(), next.step, Number(next.completed), next.resource, now, row.id);
      return getCurrentTeacherProfile(user)!;
    });
  }

  function selectScope(user: AuthenticatedUser, key: unknown) {
    return transaction(() => {
      const row = profile(user.id);
      if (!row || typeof key !== "string" || key.length > 400) throw new InvalidProfile();
      const selection = scopes(row.id).find((entry) => scopeKey(entry.grade_id, entry.branch_id, entry.specialization_id) === key);
      if (!selection) throw new InvalidProfile();
      db.prepare("UPDATE teacher_profiles SET last_active_scope_id=?, updated_at=? WHERE id=?")
        .run(selection.id, new Date().toISOString(), row.id);
      return key;
    });
  }

  function signOut(token?: string) {
    if (token && /^[a-f0-9]{64}$/.test(token)) db.prepare("DELETE FROM local_sessions WHERE token_hash=?").run(sha(token));
  }
  function issueSession(userId:string,previous?:string) {
    signOut(previous);
    const token=randomBytes(32).toString("hex");
    db.prepare("DELETE FROM local_sessions WHERE expires_at <= ?").run(Date.now());
    db.prepare("INSERT INTO local_sessions VALUES (?, ?, ?)").run(sha(token),profile(userId)!.id,Date.now()+age*1000);
    return token;
  }
  function signIn(userId:LocalUserId,previous?:string) {
    return transaction(()=>{ensureUser(userId);return issueSession(userId,previous);});
  }
  async function credentials(input:unknown,register:boolean,previous?:string) {
    if(!input||typeof input!=="object")throw new InvalidProfile();
    const {email,password,name}=input as {email?:unknown;password?:unknown;name?:unknown};
    if(typeof email!=="string"||email.length>254||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=="string"||password.length<12||password.length>256||
      (register&&(typeof name!=="string"||!name.trim()||name.length>120)))throw new InvalidProfile();
    const address=email.trim().toLowerCase();
    const key=sha(address),now=Date.now();
    const attempts=db.prepare('SELECT * FROM teacher_login_attempts WHERE key=?').get(key);
    if(attempts&&Number(attempts.window_start)>now-15*60_000&&Number(attempts.attempts)>=10)throw new InvalidProfile();
    db.prepare(`INSERT INTO teacher_login_attempts VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN window_start>? THEN attempts+1 ELSE 1 END,window_start=CASE WHEN window_start>? THEN window_start ELSE excluded.window_start END`).run(key,now,now-15*60_000,now-15*60_000);
    const row=db.prepare('SELECT * FROM teacher_credentials WHERE email=?').get(address);
    const salt=register?randomBytes(32).toString('hex'):String(row?.salt??'0'.repeat(64));
    const hash=await promisify(scrypt)(password,salt,64) as Buffer;
    if(register){
      if(row)throw new InvalidProfile();
      return transaction(()=>{
        const id='teacher-'+randomUUID(),stamp=new Date().toISOString();
        db.prepare('INSERT INTO teacher_profiles (id,user_id,display_name,created_at,updated_at) VALUES (?,?,?,?,?)').run(id,id,(name as string).trim(),stamp,stamp);
        db.prepare('INSERT INTO teacher_credentials VALUES (?,?,?,?)').run(id,address,salt,hash.toString('hex'));
        db.prepare('DELETE FROM teacher_login_attempts WHERE key=?').run(key);
        return issueSession(id,previous);
      });
    }
    if(!row||!timingSafeEqual(Buffer.from(String(row.password_hash),'hex'),hash))throw new InvalidProfile();
    return transaction(()=>{db.prepare('DELETE FROM teacher_login_attempts WHERE key=?').run(key);return issueSession(String(row.teacher_id),previous);});
  }

  return { close: () => db.close(), ensureUser, getCurrentUser, getCurrentTeacherProfile, replaceProfile, selectScope, signOut, signIn, credentials };
}

export function vocationalFixture(catalog: TeacherTree): { tree: TeacherTree; pair: string } {
  const grade = catalog.grades.find((row) => row.grade === 11)!;
  const industrial = grade.branches.find((branch) => branch.key === "industrial")!;
  const term = industrial.semesters[0];
  const subject = term.subjects.find((item) => catalog.subjects.some((label) => label.id === item.id && label.label === "الرسم الصناعي"))!;
  if (!subject) throw Error("Missing representative industrial subject");
  const specializationId = "fixture-mobile-applications";
  const testBranch = { ...industrial, semesters: [], specializations: [{
    id: specializationId, labelAr: "تطبيقات الهواتف الذكية (اختبار)", semesters: [{ ...term, subjects: [subject] }],
  }] };
  return { tree: { ...catalog, grades: catalog.grades.map((row) => row.id === grade.id
    ? { ...row, branches: row.branches.map((branch) => branch.id === industrial.id ? testBranch : branch) } : row) },
  pair: encodeTeachingPath({ gradeId: grade.id, branchId: industrial.id, specializationId, subjectId: subject.id }) };
}

export function seedProfiles(path: string, catalog = readTeacherCatalog()) {
  const db = openProfileDb(path);
  try {
    const vocational = vocationalFixture(catalog);
    const fixtures = [
      ["local-teacher-1", "grade-08/science", catalog],
      ["local-teacher-2", "grade-07/science", catalog],
      ["local-teacher-3", vocational.pair, vocational.tree],
      ["local-teacher-empty", "", catalog],
    ] as const;
    for (const [id, pair, tree] of fixtures) {
      if (db.ensureUser(id) && pair) db.replaceProfile({ id }, { ...emptySetup, step: 4, completed: true, teachingPairs: [pair] }, tree);
    }
  } finally {
    db.close();
  }
}
