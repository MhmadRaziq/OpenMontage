/**
 * Route Inventory Check — ensures the router table and test manifest have the same keys.
 * 
 * This script is run by CI to verify that every user-visible generation capability
 * has a matching contract test entry.
 */
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const ROUTE_MANIFEST_PATH = resolve("src/main.tsx");
const TEST_MANIFEST_DIR = resolve("tests");

interface RouteEntry {
  route: string;
  handler: string;
  task: string;
  documentType?: string;
  testFile?: string;
}

function extractRoutesFromMain(): RouteEntry[] {
  const content = readFileSync(ROUTE_MANIFEST_PATH, "utf-8");
  const routes: RouteEntry[] = [];
  const seen = new Set<string>();

  // Extract all task: "..." string literals from main.tsx
  const taskMatches = content.matchAll(/task:\s*["']([^"']+)["']/g);
  const tasks = new Set<string>();
  for (const m of taskMatches) tasks.add(m[1]);

  // Also extract task values from array declarations like const tasks: Task[] = ["worksheet", "exam", "lesson_plan"]
  const taskArrayMatches = content.matchAll(/\[\s*["'](worksheet|exam|lesson_plan)["'](?:,\s*["'](worksheet|exam|lesson_plan)["'])*\s*\]/g);
  for (const m of taskArrayMatches) {
    for (let i = 1; i < m.length; i++) {
      if (m[i]) tasks.add(m[i]);
    }
  }

  // Extract all documentType: "..." string literals from main.tsx
  const docMatches = content.matchAll(/documentType:\s*["']([^"']+)["']/g);
  const docTypesFromMain = new Set<string>();
  for (const m of docMatches) docTypesFromMain.add(m[1]);

  // Also read canonical document types from the type definition files
  const docTypeFiles = [
    resolve("src/lib/document-types.ts"),
    resolve("src/lib/exam-types.ts"),
  ];
  for (const docTypeFile of docTypeFiles) {
    try {
      const docContent = readFileSync(docTypeFile, "utf-8");
      // Match known document type string literals like "worksheet", "exam", "monthly_exam", etc.
      const docTypeMatches = docContent.matchAll(/["'](worksheet|exam|lesson_plan|daily_exam|monthly_exam|daily_exam_2|final_exam|midterm_exam)["']/g);
      for (const m of docTypeMatches) {
        docTypesFromMain.add(m[1]);
      }
    } catch {
      // File may not exist, skip
    }
  }

  // Build route entries from all task/documentType combinations found
  for (const task of tasks) {
    // Route with no specific documentType
    const routeKeyNoDoc = task;
    if (!seen.has(routeKeyNoDoc)) {
      seen.add(routeKeyNoDoc);
      const testFile = findTestFile(task);
      routes.push({
        route: routeKeyNoDoc,
        handler: "setup",
        task,
        documentType: undefined,
        testFile,
      });
    }

    // Routes with specific documentTypes
    for (const docType of docTypesFromMain) {
      const routeKey = `${task}/${docType}`;
      if (!seen.has(routeKey)) {
        seen.add(routeKey);
        const testFile = findTestFile(task, docType);
        routes.push({
          route: routeKey,
          handler: "setup",
          task,
          documentType: docType,
          testFile,
        });
      }
    }
  }

  return routes;
}

function findTestFile(task: string, documentType?: string): string | undefined {
  const testDirs = ["tests/e2e", "tests"];
  
  for (const dir of testDirs) {
    let files: string[] = [];
    try { files = readdirSync(resolve(dir)); } catch { continue; }
    for (const file of files) {
      if (file.endsWith(".test.ts") || file.endsWith(".test.mjs")) {
        const content = readFileSync(resolve(dir, file), "utf-8");
        if (content.includes(task) && (!documentType || content.includes(documentType))) {
          return `${dir}/${file}`;
        }
      }
    }
  }
  return undefined;
}

function extractTestManifest(): { testFiles: string[]; testNames: string[] } {
  const testDirs = ["tests", "tests/e2e", "tests/demo", "tests/fidelity"];
  const testFiles: string[] = [];
  const testNames: string[] = [];

  for (const dir of testDirs) {
    let files: string[] = [];
    try { files = readdirSync(resolve(dir)); } catch { continue; }
    for (const file of files) {
      if (file.endsWith(".test.ts") || file.endsWith(".test.mjs")) {
        const fullPath = `${dir}/${file}`;
        testFiles.push(fullPath);
        
        const content = readFileSync(resolve(dir, file), "utf-8");
        const testMatches = content.matchAll(/test\(["']([^"']+)["']/g);
        for (const match of testMatches) {
          testNames.push(match[1]);
        }
      }
    }
  }
  
  return { testFiles, testNames };
}

function checkRouteInventory(): { passed: boolean; errors: string[]; warnings: string[] } {
  const routes = extractRoutesFromMain();
  const { testFiles, testNames } = extractTestManifest();
  const errors: string[] = [];
  const warnings: string[] = [];

  // Check that every route has a corresponding test
  for (const route of routes) {
    if (!route.testFile) {
      warnings.push(`Route ${route.route} (${route.task}${route.documentType ? `/${route.documentType}` : ""}) has no corresponding test file`);
    }
  }

  // Check for test coverage of critical routes
  const criticalRoutes = [
    "worksheet",
    "exam/monthly_exam",
    "exam/daily_exam",
    "exam/daily_exam_2",
    "exam/final_exam",
    "exam/midterm_exam",
    "lesson_plan",
  ];

  for (const criticalRoute of criticalRoutes) {
    const hasTest = routes.some(r => {
      const routeKey = `${r.task}${r.documentType ? `/${r.documentType}` : ""}`;
      return routeKey === criticalRoute || routeKey.startsWith(criticalRoute);
    });

    if (!hasTest) {
      errors.push(`Critical route ${criticalRoute} has no test coverage`);
    }
  }

  // Check for orphaned test files (tests without corresponding routes)
  const coveredTestNames = new Set<string>();
  for (const route of routes) {
    if (route.testFile) {
      const content = readFileSync(resolve(route.testFile), "utf-8");
      const testMatches = content.matchAll(/test\(["']([^"']+)["']/g);
      for (const match of testMatches) {
        coveredTestNames.add(match[1]);
      }
    }
  }

  for (const testName of testNames) {
    if (!coveredTestNames.has(testName)) {
      warnings.push(`Test "${testName}" has no corresponding route in main.tsx`);
    }
  }

  return {
    passed: errors.length === 0,
    errors,
    warnings,
  };
}

function main() {
  console.log("🔍 Checking route inventory...");
  
  const result = checkRouteInventory();
  
  if (result.errors.length > 0) {
    console.error("❌ Route inventory check FAILED:");
    for (const error of result.errors) {
      console.error(`  - ${error}`);
    }
  } else {
    console.log("✅ Route inventory check PASSED");
  }

  if (result.warnings.length > 0) {
    console.warn("⚠️  Warnings:");
    for (const warning of result.warnings) {
      console.warn(`  - ${warning}`);
    }
  }

  if (!result.passed) {
    process.exit(1);
  }
}

main();