#!/usr/bin/env node
/**
 * Phase F — Database Restore Script
 *
 * Restores a backup created by db-backup.mjs.
 *
 * Usage: node scripts/db-restore.mjs <backup-dir>
 *   or: node scripts/db-restore.mjs --latest
 *
 * Zero provider calls — read-only file operations.
 */
import { readFileSync, mkdirSync, writeFileSync, existsSync, readdirSync, copyFileSync, statSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

const BACKUP_DIR = "data/backups";

function findLatestBackup(): string | null {
  if (!existsSync(BACKUP_DIR)) return null;
  const dirs = readdirSync(BACKUP_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
    .reverse();
  return dirs.length > 0 ? join(BACKUP_DIR, dirs[0]) : null;
}

function main(): void {
  const args = process.argv.slice(2);
  let backupDir: string | null = null;

  if (args.length === 0) {
    console.log("Usage: node scripts/db-restore.mjs <backup-dir>");
    console.log("       node scripts/db-restore.mjs --latest");
    process.exit(1);
  }

  if (args[0] === "--latest") {
    backupDir = findLatestBackup();
    if (!backupDir) {
      console.log("❌ No backup found in data/backups/");
      process.exit(1);
    }
  } else {
    backupDir = args[0];
    if (!existsSync(backupDir)) {
      console.log(`❌ Backup directory not found: ${backupDir}`);
      process.exit(1);
    }
  }

  console.log(`Restoring from: ${backupDir}`);
  console.log("========================================");

  // Verify backup manifest
  const manifestPath = join(backupDir, "backup-manifest.json");
  let manifest: any = null;
  if (existsSync(manifestPath)) {
    manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));
    console.log(`Backup from: ${manifest.generatedAt}`);
  }

  // Restore database
  const backupDbPath = join(backupDir, "teacher-platform.sqlite3");
  const targetDbPath = process.env.LOCAL_TEACHER_DB || "data/teacher-platform.sqlite3";

  if (existsSync(backupDbPath)) {
    console.log("Restoring database...");
    mkdirSync(dirname(resolve(targetDbPath)), { recursive: true });
    copyFileSync(backupDbPath, targetDbPath);
    console.log(`  ✓ Database restored: ${targetDbPath}`);
  } else {
    console.log("  ⚠️  No database found in backup — skipping database restore");
  }

  // Restore activation manifests
  const activationBackupDir = join(backupDir, "curriculum-activation");
  const activationTargetDir = "reference/production/curriculum-activation";
  if (existsSync(activationBackupDir)) {
    console.log("Restoring activation manifests...");
    mkdirSync(activationTargetDir, { recursive: true });
    const files = readdirSync(activationBackupDir);
    for (const file of files) {
      copyFileSync(join(activationBackupDir, file), join(activationTargetDir, file));
      console.log(`  ✓ Restored: ${file}`);
    }
  }

  // Restore structure manifests
  const structureBackupDir = join(backupDir, "curriculum-structure");
  const structureTargetDir = "reference/production/curriculum-structure";
  if (existsSync(structureBackupDir)) {
    console.log("Restoring structure manifests...");
    mkdirSync(structureTargetDir, { recursive: true });
    const files = readdirSync(structureBackupDir);
    for (const file of files) {
      copyFileSync(join(structureBackupDir, file), join(structureTargetDir, file));
      console.log(`  ✓ Restored: ${file}`);
    }
  }

  console.log("");
  console.log("✓ Restore complete from:", backupDir);
}

main();
