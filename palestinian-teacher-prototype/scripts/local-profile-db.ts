import { seedSmartphoneDemo } from "../server/local/seed-smartphone-demo.ts";
import { chmodSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { defaultProfileDb, migrateProfileDb, seedProfiles } from "../server/local/profile-db.ts";

const [, , command, flag] = process.argv;
const path = process.env.LOCAL_TEACHER_DB || defaultProfileDb;
function backup(database: string) {
  if (!existsSync(database)) throw Error("No local database to back up");
  const folder = join(dirname(database), "backups");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const target = join(folder, "teachers-" + new Date().toISOString().replace(/[:.]/g, "-") + ".sqlite3");
  const db = new DatabaseSync(database);
  try { db.prepare("VACUUM INTO ?").run(target); }
  finally { db.close(); }
  chmodSync(target, 0o600);
  console.log(target);
}

if (command === "migrate" || command === "seed") {
  migrateProfileDb(path);
  chmodSync(path, 0o600);
  if (command === "seed") { seedProfiles(path); console.log(seedSmartphoneDemo(path,{examples:false})); }
  console.log(path);
} else if (command === "backup") {
  backup(path);
} else if (command === "reset-dev" && flag === "--confirm" && path === defaultProfileDb && process.env.NODE_ENV !== "production") {
  if (existsSync(path)) {
    backup(path);
    const db = new DatabaseSync(path, { enableForeignKeyConstraints: true });
    try { db.exec("PRAGMA busy_timeout=3000; BEGIN IMMEDIATE; DELETE FROM teacher_profiles; COMMIT"); }
    finally { db.close(); }
  }
  migrateProfileDb(path);
  console.log("Development profiles and sessions cleared. Run db:seed-dev to restore the fixtures.");
} else {
  throw Error("Expected migrate, seed, backup, or reset-dev --confirm on the default development database.");
}
