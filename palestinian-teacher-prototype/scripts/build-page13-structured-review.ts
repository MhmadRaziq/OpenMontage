/**
 * Projects the saved Page 13 block/line experiment into the review-only
 * structured_v2 path. No text, mark ownership, or layout is reconstructed here.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { structuredCoverage, type StructuredPage } from "../server/curriculum/review-structured.ts";

type Line = { id: string; text: string; sourceIndices: (number | null)[]; bbox: number[] };
type Layout = { page: number; printedPage: number; sourcePdfHash: string; sourceHash: string;
  version: string; textHash: string; combiningMarks: number; productionIntegrated: boolean; lines: Line[] };
type Base = { pdfPage: number; version: string; baseHash: string; text: string; textHash: string;
  sourceIndices: (number | null)[]; detachedAfter: number; identityFailures: number; combiningAfter: number };

const root = "curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed";
const layout = JSON.parse(readFileSync(".ai-cache/block-layout/page13-block-layout.json", "utf8")) as Layout;
const base = JSON.parse(readFileSync(`${root}/page13-graphemes.json`, "utf8")) as Base;
if (layout.page !== 13 || layout.printedPage !== 9 || layout.version !== "general-block-layout-experiment-v1" ||
    layout.sourcePdfHash !== "4c343a5e21d34a558e94ca775904c9a49b309664f932042874492d13bc3ce567" ||
    layout.sourceHash !== base.textHash || layout.textHash !== "680b4692b7b7ce203480e03cdff2a5667bc5a64f743ca87a26232c229b5508df" ||
    layout.combiningMarks !== 46 || layout.productionIntegrated !== false || layout.lines.length !== 23 ||
    base.pdfPage !== 13 || base.version !== "page13-graphemes-v1" || base.baseHash !== "487f6e9e2d382fb2aa65840c7babd9efc7484aa522b0012ad1debe7e2ef10524" ||
    base.textHash !== layout.sourceHash || base.detachedAfter !== 0 || base.identityFailures !== 0 || base.combiningAfter !== 46)
  throw new Error("PAGE13_SOURCE_ARTIFACTS_DO_NOT_MATCH_VERIFIED_INPUTS");

const candidate: StructuredPage = {
  version: "structured_v2",
  physicalPage: 13,
  // Keep each existing visual line as its own ordered block. The source image
  // remains authoritative for the paragraph/image relationship and diacritics.
  blocks: layout.lines.map((line) => ({
    type: "prose",
    text: line.text,
    sourceIds: line.sourceIndices.filter((id): id is number => id !== null).map(String),
    bbox: line.bbox,
  })),
};
const coverage = structuredCoverage(candidate, base);
if (coverage.missing || coverage.duplicates || coverage.unexpected || coverage.sourceCount !== 996 ||
    candidate.blocks.flatMap((block) => Array.from(block.text)).filter((character) => /\p{M}/u.test(character)).length !== 46 ||
    candidate.blocks.some((block) => block.text.includes("\uFFFD")))
  throw new Error("PAGE13_STRUCTURED_PROJECTION_VALIDATION_FAILED");

writeFileSync(`${root}/page13-structured-review.json`, JSON.stringify(candidate, null, 2) + "\n");
console.log(JSON.stringify({ page: 13, blocks: candidate.blocks.length, coverage, combiningMarks: 46 }, null, 2));
