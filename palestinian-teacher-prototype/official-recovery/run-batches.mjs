import { mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { groups } from "./reconcile.mjs";

const state = "curriculum-ingestion/.state";
mkdirSync(state, { recursive: true });
if (process.platform === "darwin") {
  const result = spawnSync("clang", ["-fobjc-arc", "-framework", "Foundation", "-framework", "PDFKit",
    "official-recovery/pdf-outline.m", "-o", state + "/pdf-outline"], { encoding: "utf8" });
  if (result.status !== 0) console.error("PDF outline helper unavailable. Using printed contents and page folios.");
}
const wanted = process.argv.slice(2);
for (const [first, last] of groups) {
  const range = first + "-" + last;
  if (wanted.length && !wanted.includes(range)) continue;
  for (const stage of ["download", "validate", "parse", "report"]) {
    const args = ["curriculum-ingestion/run.mjs", stage, "--grade-range", range];
    if (stage === "download") args.push("--retry");
    const result = spawnSync(process.execPath, args, { stdio: "inherit" });
    if (result.status !== 0) throw Error(stage + " failed for grades " + range);
  }
}
