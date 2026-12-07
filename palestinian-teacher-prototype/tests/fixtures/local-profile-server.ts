import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrateProfileDb, seedProfiles } from "../../server/local/profile-db.ts";

const parent = mkdtempSync(join(tmpdir(), "teacher-profile-browser-"));
const path = join(parent, "profiles.sqlite3");
migrateProfileDb(path);
seedProfiles(path);
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "5243", "--strictPort"], {
  stdio: "inherit", env: { ...process.env, LOCAL_TEACHER_DB: path, VITE_LOCAL_ACCOUNT_SWITCHER: "1",
    VITE_AUTH_TEST_MODE: "0", VITE_CURRICULUM_FIXTURE_MODE: "0", VITE_GENERATION_MODE: "mock" },
});
for (const signal of ["SIGTERM", "SIGINT"] as const) process.once(signal, () => server.kill(signal));
server.once("exit", (code) => {
  rmSync(parent, { recursive: true, force: true });
  process.exitCode = code ?? 0;
});
