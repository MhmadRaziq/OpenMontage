#!/usr/bin/env node
/**
 * Fix ACT-13 and ACT-14 status fields to match their distinguished statuses.
 */
import { readFileSync, writeFileSync } from "node:fs";

const PATH = "reference/production/PRODUCTION_MATRIX.json";
const raw = readFileSync(PATH, "utf-8");
const matrix = JSON.parse(raw);

for (const entry of matrix.matrix) {
  if (entry.id === "ACT-13") {
    entry.status = "GROUNDING_PROVEN";
  }
  if (entry.id === "ACT-14") {
    entry.status = "FINAL_ARTIFACT_PROVEN";
  }
}

writeFileSync(PATH, JSON.stringify(matrix, null, 2));
console.log("Fixed ACT-13 and ACT-14 status fields.");
console.log("ACT-13 status:", matrix.matrix.find(e => e.id === "ACT-13").status);
console.log("ACT-14 status:", matrix.matrix.find(e => e.id === "ACT-14").status);
