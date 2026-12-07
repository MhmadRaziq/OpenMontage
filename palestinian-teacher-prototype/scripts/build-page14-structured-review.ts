/** Projects the direct physical-mark/layout candidate into the review-only structured path. */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { structuredCoverage, type StructuredPage } from "../server/curriculum/review-structured.ts";

const edition = "ps-edition-af90ad4f440bab1d9789";
const folder = `curriculum-data/catalog/lesson-spans/${edition}/reconstructed`;
const layout = JSON.parse(readFileSync(".ai-cache/block-layout/page14-block-layout.json", "utf8")) as {
  page: number; version: string; sourceHash: string; textHash: string; text: string;
  sourceIndices: (number | null)[]; lines: Array<{ text: string; sourceIndices: (number | null)[]; bbox: number[] }>;
  visualLineCount: number; combiningMarks: number; productionIntegrated: boolean;
};
const geometry = JSON.parse(readFileSync(".ai-cache/block-layout/page14-source-geometry.json", "utf8")) as {
  sourceHash: string; sourceText: string; sourceIndices: (number | null)[];
  units: Array<{ glyphIds: number[] }>; physicalMarkSources: Array<{
    physicalGlyphId: number; ownerBaseGlyphId: number; ownerBaseUnicode: string; markUnicode: string;
    sourceIndices: number[]; emissionCount: number; provenance: string;
  }>;
};
const sourceRows = readFileSync(`${folder}/pages.jsonl`, "utf8").trimEnd().split("\n");
const source = JSON.parse(sourceRows[13]) as { reconstructedText: string; reconstructedTextHash: string };
const ownerLayout = JSON.parse(readFileSync(`${folder}/page14-layout.json`, "utf8")) as {
  markAttachments: Array<{ mark: { id: number; text: string }; baseId: number; baseUnicode: string }>;
};
const points = Array.from(source.reconstructedText);
const sourceIndices = points.map((character, index) => /\s/u.test(character) ? null : index);
const sourceHash = createHash("sha256").update(source.reconstructedText).digest("hex");
const base = { text: source.reconstructedText, sourceIndices };
const allMarkIds = new Set<number>();
const allMarkSources = new Set<number>();
const markSourceByGlyph = new Map(geometry.physicalMarkSources.map((record) => [record.physicalGlyphId, record]));
if (layout.page !== 14 || layout.version !== "general-block-layout-experiment-v1" ||
    layout.sourceHash !== sourceHash || geometry.sourceHash !== sourceHash ||
    source.reconstructedTextHash !== sourceHash || layout.textHash !== "bf1d8bc0fafc3fcd49efa7394585666c52bda6fb0c5de20cb9b2102083524485" ||
    layout.visualLineCount !== 11 || layout.lines.length !== 11 || layout.combiningMarks !== 31 ||
    layout.productionIntegrated !== false || layout.text.length !== layout.sourceIndices.length ||
    geometry.sourceText !== source.reconstructedText || geometry.sourceIndices.length !== sourceIndices.length)
  throw new Error("PAGE14_STRUCTURED_INPUTS_DO_NOT_MATCH_VERIFIED_SOURCE");

for (const record of geometry.physicalMarkSources) {
  if (record.provenance !== "DIRECT_SOURCE" || record.emissionCount !== 1 || allMarkIds.has(record.physicalGlyphId) ||
      !record.sourceIndices.length || record.sourceIndices.length !== Array.from(record.markUnicode).length)
    throw new Error(`PAGE14_PHYSICAL_MARK_EMISSION_INVALID:${record.physicalGlyphId}`);
  allMarkIds.add(record.physicalGlyphId);
  const markCharacters = Array.from(record.markUnicode);
  for (const [index, sourceId] of record.sourceIndices.entries()) {
    if (allMarkSources.has(sourceId) || points[sourceId] === undefined || points[sourceId] !== markCharacters[index] ||
        !/\p{M}/u.test(points[sourceId])) throw new Error(`PAGE14_PHYSICAL_MARK_SOURCE_INVALID:${record.physicalGlyphId}:${sourceId}`);
    allMarkSources.add(sourceId);
  }
}
const expectedMarkIds = new Set(ownerLayout.markAttachments.map((record) => record.mark.id));
const expectedMarkSources = new Set(points.flatMap((character, index) => /\p{M}/u.test(character) ? [index] : []));
if (allMarkIds.size !== expectedMarkIds.size || [...expectedMarkIds].some((id) => !allMarkIds.has(id)) ||
    allMarkSources.size !== expectedMarkSources.size || [...expectedMarkSources].some((id) => !allMarkSources.has(id)) ||
    geometry.physicalMarkSources.some((record) => {
      const owner = ownerLayout.markAttachments.find((item) => item.mark.id === record.physicalGlyphId);
      return !owner || owner.baseId !== record.ownerBaseGlyphId || owner.baseUnicode !== record.ownerBaseUnicode || owner.mark.text !== record.markUnicode;
    })) throw new Error("PAGE14_PHYSICAL_MARK_COVERAGE_FAILED");

const mapArtifact = {
  version: "physical-mark-source-map-v1",
  physicalPage: 14,
  sourceTextHash: sourceHash,
  records: geometry.physicalMarkSources,
};
const mapText = JSON.stringify(mapArtifact, null, 2) + "\n";
const mapHash = createHash("sha256").update(mapText).digest("hex");
const candidate: StructuredPage = {
  version: "structured_v2",
  physicalPage: 14,
  sourceTextHash: sourceHash,
  sourceIdentityHash: mapHash,
  blocks: layout.lines.map((line) => ({
    type: "prose",
    text: line.text,
    sourceIds: line.sourceIndices.filter((id): id is number => id !== null).map(String),
    bbox: line.bbox,
  })),
};
const coverage = structuredCoverage(candidate, base);
const textMarks = Array.from(candidate.blocks, (block) => Array.from(block.text)).flat().filter((char) => /\p{M}/u.test(char)).length;
if (coverage.missing || coverage.duplicates || coverage.unexpected || coverage.sourceCount !== 529 ||
    textMarks !== 31 || candidate.blocks.length !== 11 || candidate.blocks.some((block) => block.text.includes("\uFFFD")) ||
    geometry.units.some((unit) => unit.glyphIds.filter((id) => allMarkIds.has(id)).length > 1) ||
    geometry.units.flatMap((unit) => unit.glyphIds).filter((id) => allMarkIds.has(id)).length !== allMarkIds.size)
  throw new Error("PAGE14_STRUCTURED_COVERAGE_FAILED");

writeFileSync(`${folder}/page14-physical-mark-source-map.json`, mapText);
writeFileSync(`${folder}/page14-structured-review.json`, JSON.stringify(candidate, null, 2) + "\n");
console.log(JSON.stringify({ page: 14, lines: candidate.blocks.length, marks: textMarks, coverage, sourceIdentityHash: mapHash }, null, 2));
