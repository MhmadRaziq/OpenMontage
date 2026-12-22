#!/usr/bin/env node
/**
 * Phase F — Database Integrity Check
 *
 * Runs on server startup to verify:
 *   - Schema version (schema_migrations table)
 *   - Required migrations applied
 *   - Catalog/ingestion assignments agreement
 *   - Activation manifests present
 *   - Storage paths accessible
 *   - Provider configuration present (not called)
 *
 * If critical state is missing, fails startup clearly.
 *
 * Zero provider calls — read-only inspection only.
 */
import { readFileSync, existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";

const DB_PATH = process.env.LOCAL_TEACHER_DB || "data/teacher-platform.sqlite3";
const CATALOG_TREE_PATH = "curriculum-final/TEACHER-LIBRARY-TREE.json";
const ACTIVATION_INVENTORY_PATH = "reference/production/curriculum-activation/NATIONAL_ACTIVATION_SUMMARY.json";
const MIGRATIONS_DIR = "db/migrations";

const errors: string[] = [];
const warnings: string[] = [];

/**
 * Check database schema and migrations.
 */
function checkDatabase(): void {
  if (!existsSync(DB_PATH)) {
    errors.push(`Database file not found: ${DB_PATH}`);
    return;
  }

  let db: DatabaseSync;
  try {
    db = new DatabaseSync(DB_PATH, { readonly: true });
  } catch (error) {
    errors.push(`Cannot open database: ${error instanceof Error ? error.message : String(error)}`);
    return;
  }

  try {
    // Check schema_migrations table
    const migrationTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='schema_migrations'").get();
    if (!migrationTable) {
      errors.push("schema_migrations table not found — database not initialized");
      db.close();
      return;
    }

    // Check required migrations are applied
    const migrations = [
      "001_teacher_profiles",
      "002_openai_pilot_budget",
      "003_generation_requests",
      "004_budget_reservation_lease",
      "005_document_history",
      "006_teacher_preferences",
      "007_document_teacher_reviews",
      "008_review_calibration_evidence",
      "009_calibration_exclusions",
      "010_teacher_accounts_usage",
      "011_subscription_lifecycle",
      "012_subscription_quota_cycle",
      "013_teacher_generation_diagnostics",
      "014_provider_attempt_diagnostics",
      "015_grounding_attempt_diagnostics",
    ];

    for (const migration of migrations) {
      const applied = db.prepare("SELECT name FROM schema_migrations WHERE name = ?").get(migration);
      if (!applied) {
        errors.push(`Migration not applied: ${migration}`);
      }
    }

    // Check teacher_profiles table
    const profilesTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='teacher_profiles'").get();
    if (!profilesTable) {
      errors.push("teacher_profiles table not found");
    }

    // Check teacher_teaching_scopes table
    const scopesTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='teacher_teaching_scopes'").get();
    if (!scopesTable) {
      errors.push("teacher_teaching_scopes table not found");
    }

    // Check teacher_credentials table
    const credentialsTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='teacher_credentials'").get();
    if (!credentialsTable) {
      errors.push("teacher_credentials table not found");
    }

    db.close();
  } catch (error) {
    errors.push(`Database check failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Check catalog tree exists and is valid.
 */
function checkCatalogTree(): void {
  if (!existsSync(CATALOG_TREE_PATH)) {
    errors.push("Catalog tree not found: curriculum-final/TEACHER-LIBRARY-TREE.json");
    return;
  }

  try {
    const treeContent = readFileSync(CATALOG_TREE_PATH, "utf-8");
    const tree = JSON.parse(treeContent);

    if (!tree.grades || tree.grades.length === 0) {
      errors.push("Catalog tree has no grades");
    }
    if (!tree.subjects || tree.subjects.length === 0) {
      errors.push("Catalog tree has no subjects");
    }
    if (!tree.books || Object.keys(tree.books).length === 0) {
      errors.push("Catalog tree has no books");
    }
    if (!tree.assignments || Object.keys(tree.assignments).length === 0) {
      errors.push("Catalog tree has no assignments");
    }
  } catch (error) {
    errors.push(`Catalog tree parse failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Check activation inventory exists.
 */
function checkActivationInventory(): void {
  if (!existsSync(ACTIVATION_INVENTORY_PATH)) {
    errors.push("Activation inventory not found: reference/production/curriculum-activation/NATIONAL_ACTIVATION_SUMMARY.json");
    return;
  }

  try {
    const inventoryContent = readFileSync(ACTIVATION_INVENTORY_PATH, "utf-8");
    const inventory = JSON.parse(inventoryContent);
    if (!inventory.totalAssignments || inventory.totalAssignments === 0) {
      warnings.push("Activation inventory has no assignments");
    }
  } catch (error) {
    errors.push(`Activation inventory parse failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Check storage paths are accessible.
 */
function checkStorage(): void {
  const paths = [
    "data",
    "data/backups",
    "data/teacher-platform.sqlite3",
  ];

  for (const path of paths) {
    if (!existsSync(path)) {
      // Not all paths need to exist yet — some are created on first run
      // Just warn
      warnings.push(`Storage path not yet created: ${path}`);
    }
  }
}

/**
 * Check provider configuration.
 */
function checkProviderConfig(): void {
  const hasOpenAIKey = Boolean(process.env.OPENAI_API_KEY);
  const hasTerraKey = Boolean(process.env.TERRA_API_KEY || process.env.FAL_KEY);

  if (!hasOpenAIKey && !hasTerraKey) {
    warnings.push("No provider credentials configured (OPENAI_API_KEY or TERRA_API_KEY/FAL_KEY)");
  }
}

/**
 * Run all checks and report.
 */
function runChecks(): void {
  checkDatabase();
  checkCatalogTree();
  checkActivationInventory();
  checkStorage();
  checkProviderConfig();

  console.log("=== Phase F Startup Integrity Check ===");
  console.log("");

  if (errors.length === 0 && warnings.length === 0) {
    console.log("✓ All checks passed. System is ready for production-beta traffic.");
    process.exit(0);
  }

  if (errors.length > 0) {
    console.log("❌ CRITICAL ERRORS (must be fixed before starting):");
    for (const error of errors) {
      console.log(`   - ${error}`);
    }
    console.log("");
  }

  if (warnings.length > 0) {
    console.log("⚠️  WARNINGS:");
    for (const warning of warnings) {
      console.log(`   - ${warning}`);
    }
    console.log("");
  }

  if (errors.length > 0) {
    process.exit(1);
  } else {
    console.log("✓ All critical checks passed. Warnings noted above.");
    process.exit(0);
  }
}

runChecks();
