#!/usr/bin/env node
/**
 * Phase F — Database Backup Script
 *
 * Creates a consistent backup of the SQLite database and related files:
 *   - SQLite database (teacher-platform.sqlite3)
 *   - Activation manifests
 *   - Configuration files (.env.local)
 *
 * Backup is stored in data/backups/ with timestamped directory.
 *
 * Zero provider calls — read-only file operations.
 */
import { readFileSync, mkdirSync, writeFileSync, existsSync, readdirSync, copyFileSync, statSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const DB_PATH = process.env.LOCAL_TEACHER_DB || "data/teacher-platform.sqlite3";
const BACKUP_DIR = "data/backups";

function formatTimestamp(): string {
  const now = new Date();
  return now.toISOString().replace(/[:.]/g, "-").replace(/Z$/, "");
}

function computeFileHash(filePath: string): string {
  try {
    const content = readFileSync(filePath);
    return createHash("sha256").update(content).digest("hex");
  } catch {
    return "unknown";
  }
}

function backupDatabase(backupDir: string): void {
  const dbPath = resolve(DB_PATH);
  if (!existsSync(dbPath)) {
    console.log(`⚠️  Database not found: ${dbPath} — skipping database backup`);
    return;
  }

  const backupDbPath = join(backupDir, "teacher-platform.sqlite3");
  const db = new DatabaseSync(dbPath, { readonly: true });

  try {
    // Use SQLite VACUUM INTO for a consistent backup
    db.exec("PRAGMA busy_timeout=3000");
    db.exec(`VACUUM INTO '${backupDbPath}'`);
    console.log(`  ✓ Database backed up: ${backupDbPath}`);
  } finally {
    db.close();
  }
}

function backupFile(srcPath: string, backupDir: string, label: string): void {
  if (!existsSync(srcPath)) {
    console.log(`  ⚠️  File not found: ${srcPath} — skipping ${label}`);
    return;
  }

  const destPath = join(backupDir, srcPath);
  mkdirSync(dirname(destPath), { recursive: true });
  copyFileSync(srcPath, destPath);
  console.log(`  ✓ Backed up: ${srcPath}`);
}

function main(): void {
  const timestamp = formatTimestamp();
  const backupDir = join(BACKUP_DIR, `backup-${timestamp}`);

  console.log(`Phase D — Backup ${timestamp}`);
  console.log("========================================");

  mkdirSync(backupDir, { recursive: true });

  // Backup database
  console.log("Backing up database...");
  backupDatabase(backupDir);

  // Backup activation manifests
  console.log("Backing up activation manifests...");
  const manifestDir = "reference/production/curriculum-activation";
  if (existsSync(manifestDir)) {
    const activationBackupDir = join(backupDir, "curriculum-activation");
    mkdirSync(activationBackupDir, { recursive: true });
    const files = readdirSync(manifestDir);
    for (const file of files) {
      backupFile(join(manifestDir, file), activationBackupDir, file);
    }
  }

  // Backup structure manifests
  console.log("Backing up structure manifests...");
  const structureDir = "reference/production/curriculum-structure";
  if (existsSync(structureDir)) {
    const structureBackupDir = join(backupDir, "curriculum-structure");
    mkdirSync(structureBackupDir, { recursive: true });
    const files = readdirSync(structureDir);
    for (const file of files) {
      backupFile(join(structureDir, file), structureBackupDir, file);
    }
  }

  // Backup environment config (without secrets)
  const envPath = ".env.local";
  if (existsSync(envPath)) {
    const envContent = readFileSync(envPath, "utf-8");
    // Strip sensitive values
    const sanitized = envContent.replace(/(API_KEY|SECRET|KEY|TOKEN)=.+/g, "$1=***REDACTED***");
    writeFileSync(join(backupDir, ".env.local"), sanitized);
    console.log("  ✓ Backed up: .env.local (sanitized)");
  }

  // Create backup manifest
  const manifest = {
    generatedAt: new Date().toISOString(),
    backupDir,
    database: {
      path: DB_PATH,
      exists: existsSync(DB_PATH),
      size: existsSync(dbPath) ? statSync(dbPath).size : 0,
    },
    files: readdirSync(backupDir, { recursive: true }).map((f) => join(backupDir, f)),
  };

  writeFileSync(join(backupDir, "backup-manifest.json"), JSON.stringify(manifest, null, 2));

  console.log("");
  console.log(`✓ Backup complete: ${backupDir}`);
  console.log(`   Database: ${manifest.database.size} bytes`);
  console.log(`   Files: ${manifest.files.length}`);
}

main();
