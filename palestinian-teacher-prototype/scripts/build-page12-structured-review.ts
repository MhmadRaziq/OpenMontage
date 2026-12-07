/**
 * Projects the already-reviewed Page 12 block/line experiment into the
 * review-only structured_v2 format. It does not reconstruct or edit text.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { structuredCoverage, type ReviewBlockType, type StructuredPage } from "../server/curriculum/review-structured.ts";

type LayoutLine = { id: string; text: string; sourceIndices: (number | null)[]; bbox: number[] };
type Layout = {
  page: number; printedPage: number; sourcePdfHash: string; sourceHash: string; version: string;
  textHash: string; combiningMarks: number; productionIntegrated: boolean; lines: LayoutLine[];
};
type Base = { pdfPage: number; version: string; baseHash: string; text: string; textHash: string;
  sourceIndices: (number | null)[]; detachedAfter: number; identityFailures: number; combiningAfter: number };

const root = "curriculum-data/catalog/lesson-spans/ps-edition-af90ad4f440bab1d9789/reconstructed";
const layout = JSON.parse(readFileSync(".ai-cache/block-layout/page12-block-layout.json", "utf8")) as Layout;
const base = JSON.parse(readFileSync(`${root}/page12-graphemes.json`, "utf8")) as Base;
if (layout.page !== 12 || layout.printedPage !== 8 || layout.version !== "general-block-layout-experiment-v1" ||
    layout.sourcePdfHash !== "4c343a5e21d34a558e94ca775904c9a49b309664f932042874492d13bc3ce567" ||
    layout.sourceHash !== base.textHash || layout.textHash !== "1005dd62222abb1cf3aadbf84a9d60d62839b64a08b342c44d497cb15742ce28" ||
    layout.combiningMarks !== 37 || layout.productionIntegrated !== false || layout.lines.length !== 21 ||
    base.pdfPage !== 12 || base.version !== "page12-graphemes-v1" || base.baseHash !== "be8dfd35db3f5a7ef908955d88ff8c4e277e1acd02217df50282709bf72e0de9" ||
    base.textHash !== layout.sourceHash ||
    base.detachedAfter !== 0 || base.identityFailures !== 0 || base.combiningAfter !== 37)
  throw new Error("PAGE12_SOURCE_ARTIFACTS_DO_NOT_MATCH_VERIFIED_INPUTS");

const roles: Record<string, ReviewBlockType> = {
  "line-9": "activity_heading",
  "line-10": "materials_heading",
  "line-11": "materials",
  "line-12": "materials",
  "line-13": "work_steps_heading",
  ...Object.fromEntries(Array.from({ length: 8 }, (_, index) => [`line-${index + 14}`, "work_step" as const])),
};
const candidate: StructuredPage = {
  version: "structured_v2",
  physicalPage: 12,
  blocks: layout.lines.map((line) => ({
    type: roles[line.id] ?? "prose",
    text: line.text,
    sourceIds: line.sourceIndices.filter((id): id is number => id !== null).map(String),
    bbox: line.bbox,
  })),
};
const coverage = structuredCoverage(candidate, base);
if (coverage.missing || coverage.duplicates || coverage.unexpected || coverage.sourceCount !== 818 ||
    candidate.blocks.flatMap((block) => Array.from(block.text)).filter((character) => /\p{M}/u.test(character)).length !== 37 ||
    candidate.blocks.some((block) => block.text.includes("\uFFFD")))
  throw new Error("PAGE12_STRUCTURED_PROJECTION_VALIDATION_FAILED");

writeFileSync(`${root}/page12-structured-review.json`, JSON.stringify(candidate, null, 2) + "\n");
console.log(JSON.stringify({ page: 12, blocks: candidate.blocks.length, coverage, combiningMarks: 37 }, null, 2));
