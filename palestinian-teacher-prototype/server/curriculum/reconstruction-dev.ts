import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { GenerationError } from "../../src/lib/generation-contract.ts";
import { structuredCoverage, structuredFingerprint, structuredPlainText, type StructuredPage } from "./review-structured.ts";
import { atomicReviewWrite, sourceHash, type AuditedPage, type RepairProposal, type ReviewedTable } from "./text-review.ts";

export type Reconstruction = {
  pdfPage: number; normalizedTextHash: string; reconstructedText: string; reconstructedTextHash: string;
  reconstructionVersion: string; fontMapVersion: string; removedCodePointOffsets: number[];
  replacementsAfter: number; fontRepairsApplied: number; status: string; issues: string[];
  structuredCandidate?: StructuredPage & { fingerprint: string; plainText: string };
};

export function validateReconstruction(page: AuditedPage, recovered: Reconstruction) {
  if (recovered.pdfPage !== page.pdfPage || recovered.normalizedTextHash !== page.normalizedTextHash ||
      recovered.reconstructionVersion !== "pdf-font-reconstruction-v1") return false;
  const offsets = new Set(recovered.removedCodePointOffsets);
  const points = Array.from(page.normalizedText);
  return offsets.size === recovered.fontRepairsApplied &&
    [...offsets].every((index) => Number.isInteger(index) && points[index] === "\uFFFD") &&
    sourceHash(recovered.reconstructedText) === recovered.reconstructedTextHash &&
    points.filter((_, index) => !offsets.has(index)).join("") === recovered.reconstructedText;
}

export function projectProposals(page: AuditedPage, recovered: Reconstruction, proposals: readonly RepairProposal[]) {
  if (recovered.pdfPage === 14 && !proposals.some((p) => p.pdfPage === 14)) return recovered.reconstructedText;
  const points = Array.from(page.normalizedText);
  const removed = new Set(recovered.removedCodePointOffsets);
  const compiled: string[] = [];
  let cursor = 0;
  for (const edit of proposals.filter((item) => item.pdfPage === page.pdfPage).sort((a, b) => a.start - b.start)) {
    const end = edit.start + Array.from(edit.original).length;
    if (edit.normalizedTextHash !== page.normalizedTextHash || edit.start < cursor ||
      points.slice(edit.start, end).join("") !== edit.original) throw new GenerationError("invalid_request");
    for (let i = cursor; i < edit.start; i++) if (!removed.has(i)) compiled.push(points[i]);
    compiled.push(edit.replacement);
    cursor = end;
  }
  for (let i = cursor; i < points.length; i++) if (!removed.has(i)) compiled.push(points[i]);
  return compiled.join("");
}

type Rejection = { hash: string; reviewer: string; note: string; rejectedAt: string };
const folder = (edition: string) => join("curriculum-data/catalog/lesson-spans", edition, "reconstructed");

export function readReconstruction(edition: string, page: AuditedPage) {
  const file = join(folder(edition), "pages.jsonl");
  if (!existsSync(file)) return null;
  const row = readFileSync(file, "utf8").trimEnd().split("\n")[page.pdfPage - 1];
  if (!row) return null;
  const recovered = JSON.parse(row) as Reconstruction;
  if (!validateReconstruction(page, recovered)) return null;
  const layoutFile = join(folder(edition), [8, 9, 10, 11, 12, 13].includes(page.pdfPage) ? `page${page.pdfPage}-graphemes.json` : "page14-layout.json");
  if ([8, 9, 10, 11, 12, 13, 14].includes(page.pdfPage) && existsSync(layoutFile)) {
    const layout = JSON.parse(readFileSync(layoutFile, "utf8")) as {
      pdfPage: number; version: string; baseHash: string; text: string; textHash: string; sourceIndices: (number | null)[];
    };
    const before = Array.from(recovered.reconstructedText), after = Array.from(layout.text);
    const indices = layout.sourceIndices.filter((i): i is number => i !== null);
    const expectedVersion = [8, 9, 10, 11, 12, 13].includes(page.pdfPage) ? `page${page.pdfPage}-graphemes-v1` : "page14-geometry-v1";
    if (layout.pdfPage !== page.pdfPage || layout.version !== expectedVersion || layout.baseHash !== recovered.reconstructedTextHash ||
        sourceHash(layout.text) !== layout.textHash || after.length !== layout.sourceIndices.length ||
        new Set(indices).size !== indices.length || indices.length !== before.filter((c) => !/\s/u.test(c)).length ||
        after.some((c, i) => layout.sourceIndices[i] === null ? !/\s/u.test(c) :
          !Number.isInteger(layout.sourceIndices[i]) || /\s/u.test(c) || before[layout.sourceIndices[i]!] !== c))
      throw new GenerationError("source_missing");
    recovered.reconstructedText = layout.text;
    recovered.reconstructedTextHash = layout.textHash;
  }
  for (const block of ["intro", "quotation", "question1", "question2", "activity", "number"]) {
    const scopedFile = join(folder(edition), `page8-${block}-layout.json`);
    if (page.pdfPage === 8 && existsSync(scopedFile)) {
      const layout = JSON.parse(readFileSync(scopedFile, "utf8")) as {
        pdfPage: number; version: string; baseHash: string; text: string; textHash: string;
        sourceIndices: (number | null)[]; scope: [number, number];
      };
      const original = Array.from((JSON.parse(row) as Reconstruction).reconstructedText);
      const points = Array.from(layout.text), indices = layout.sourceIndices.filter((i): i is number => i !== null);
      const [start, end] = layout.scope;
      const prior = Array.from(recovered.reconstructedText);
      const suffix = prior.slice(end).join("");
      if (layout.pdfPage !== 8 || layout.version !== `page8-${block}-layout-v1` || layout.baseHash !== recovered.reconstructedTextHash ||
          sourceHash(layout.text) !== layout.textHash || points.length !== layout.sourceIndices.length ||
          !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > prior.length ||
          !layout.text.startsWith(prior.slice(0, start).join("")) || !layout.text.endsWith(suffix) ||
          new Set(indices).size !== indices.length || indices.length !== original.filter(c => !/\s/u.test(c)).length ||
          points.some((c, i) => layout.sourceIndices[i] === null ? !/\s/u.test(c) :
            !Number.isInteger(layout.sourceIndices[i]) || /\s/u.test(c) || original[layout.sourceIndices[i]!] !== c))
        throw new GenerationError("source_missing");
      recovered.reconstructedText = layout.text;
      recovered.reconstructedTextHash = layout.textHash;
    }
  }
  const rejection = readRejections(edition)[String(page.pdfPage)];
  return { ...recovered, rejection: rejection?.hash === recovered.reconstructedTextHash ? rejection : null };
}

/** Page 9's previously generated general-layout candidate is review-only. */
export function readReviewReconstruction(edition: string, page: AuditedPage) {
  const recovered = readReconstruction(edition, page);
  if (!recovered || edition !== "ps-edition-af90ad4f440bab1d9789") return recovered;
  if ([10, 11, 12, 13, 14].includes(page.pdfPage)) {
    const expected = page.pdfPage === 10 ? { labels: 5, marks: 86 } : page.pdfPage === 11 ? { labels: 3, marks: 46 } :
      page.pdfPage === 12 ? { labels: 0, marks: 37 } : page.pdfPage === 13 ? { labels: 0, marks: 46 } : { labels: 0, marks: 31 };
    const file = join(folder(edition), `page${page.pdfPage}-structured-review.json`);
    if (!existsSync(file)) return recovered;
    const candidate = JSON.parse(readFileSync(file, "utf8")) as StructuredPage;
    const base = page.pdfPage === 14 ? (() => {
      const fontRow = JSON.parse(readFileSync(join(folder(edition), "pages.jsonl"), "utf8").trimEnd().split("\n")[13]) as {
        reconstructedText: string; reconstructedTextHash: string;
      };
      const text = fontRow.reconstructedText;
      return { text, textHash: sourceHash(text), sourceIndices: Array.from(text, (character, index) => /\s/u.test(character) ? null : index),
        detachedAfter: 0, identityFailures: 0, combiningAfter: Array.from(text).filter((character) => /\p{M}/u.test(character)).length };
    })() : JSON.parse(readFileSync(join(folder(edition), `page${page.pdfPage}-graphemes.json`), "utf8")) as {
      text: string; textHash: string; sourceIndices: (number | null)[]; detachedAfter: number; identityFailures: number; combiningAfter: number;
    };
    const coverage = structuredCoverage(candidate, base);
    let physicalMarkMapValid = true;
    if (page.pdfPage === 14) {
      const mapFile = join(folder(edition), "page14-physical-mark-source-map.json");
      if (!existsSync(mapFile)) physicalMarkMapValid = false;
      else {
        const mapText = readFileSync(mapFile, "utf8");
        const markMap = JSON.parse(mapText) as { version: string; physicalPage: number; sourceTextHash: string; records: Array<{
          physicalGlyphId: number; ownerBaseGlyphId: number; ownerBaseUnicode: string; markUnicode: string;
          sourceIndices: number[]; emissionCount: number; provenance: string;
        }> };
        const owners = JSON.parse(readFileSync(join(folder(edition), "page14-layout.json"), "utf8")) as {
          markAttachments: Array<{ mark: { id: number; text: string }; baseId: number; baseUnicode: string }>;
        };
        const sourceChars = new Map<number, string>();
        for (const [index, sourceId] of base.sourceIndices.entries()) if (sourceId !== null) sourceChars.set(sourceId, Array.from(base.text)[index]);
        const physicalIds = markMap.records.map((record) => record.physicalGlyphId);
        const markSourceIds = markMap.records.flatMap((record) => record.sourceIndices);
        const expectedMarkIds = owners.markAttachments.map((record) => record.mark.id);
        const expectedMarkSourceIds = [...sourceChars.entries()].filter(([, character]) => /\p{M}/u.test(character)).map(([id]) => id);
        physicalMarkMapValid = markMap.version === "physical-mark-source-map-v1" && markMap.physicalPage === 14 &&
          markMap.sourceTextHash === base.textHash && candidate.sourceTextHash === base.textHash &&
          candidate.sourceIdentityHash === createHash("sha256").update(mapText).digest("hex") &&
          new Set(physicalIds).size === physicalIds.length && new Set(markSourceIds).size === markSourceIds.length &&
          physicalIds.length === expectedMarkIds.length && expectedMarkIds.every((id) => physicalIds.includes(id)) &&
          markSourceIds.length === expectedMarkSourceIds.length && expectedMarkSourceIds.every((id) => markSourceIds.includes(id)) &&
          markMap.records.every((record) => {
            const owner = owners.markAttachments.find((item) => item.mark.id === record.physicalGlyphId);
            const chars = Array.from(record.markUnicode);
            return record.provenance === "DIRECT_SOURCE" && record.emissionCount === 1 && owner !== undefined &&
              owner.baseId === record.ownerBaseGlyphId && owner.baseUnicode === record.ownerBaseUnicode && owner.mark.text === record.markUnicode &&
              record.sourceIndices.length === chars.length && record.sourceIndices.every((id, index) => sourceChars.get(id) === chars[index] && /\p{M}/u.test(chars[index]));
          });
      }
    }
    if (candidate.version !== "structured_v2" || candidate.physicalPage !== page.pdfPage ||
        (page.pdfPage === 14 ? !physicalMarkMapValid || candidate.sourceTextHash !== base.textHash : base.textHash !== recovered.reconstructedTextHash) ||
        base.detachedAfter !== 0 || base.identityFailures !== 0 || base.combiningAfter !== expected.marks || coverage.missing || coverage.duplicates || coverage.unexpected ||
        candidate.blocks.filter((block) => block.type === "figure_label").length !== expected.labels ||
        candidate.blocks.some((block) => block.type === "ambiguous_figure_text")) throw new GenerationError("source_missing");
    const plainText = structuredPlainText(candidate), fingerprint = structuredFingerprint(candidate);
    const rejection = readRejections(edition)[String(page.pdfPage)];
    return { ...recovered, reconstructedText: plainText, reconstructedTextHash: sourceHash(plainText),
      structuredCandidate: { ...candidate, plainText, fingerprint },
      rejection: rejection?.hash === sourceHash(plainText) ? rejection : null };
  }
  if (page.pdfPage !== 9) return recovered;
  const file = join(folder(edition), "page9-general-review.json");
  if (!existsSync(file)) return recovered;
  const candidate = JSON.parse(readFileSync(file, "utf8")) as {
    page: number; sourcePdfHash: string; sourceHash: string; version: string; textHash: string;
    text: string; sourceIndices: (number | null)[]; combiningMarks: number; visualLineCount: number; blockCount: number;
  };
  const base = JSON.parse(readFileSync(join(folder(edition), "page9-graphemes.json"), "utf8")) as {
    text: string; textHash: string; sourceIndices: (number | null)[]; ambiguous: number; unresolved: number;
  };
  const before = Array.from(base.text), after = Array.from(candidate.text);
  const source = new Map<number, string>();
  for (const [i, id] of base.sourceIndices.entries()) if (id !== null) source.set(id, before[i]);
  const ids = candidate.sourceIndices.filter((id): id is number => id !== null);
  const positions = new Map(ids.map((id) => [id, candidate.sourceIndices.indexOf(id)]));
  let previousBase: number | null = null;
  for (const [i, id] of base.sourceIndices.entries()) {
    if (id === null) continue;
    if (/\p{M}/u.test(before[i])) {
      if (previousBase === null || positions.get(id) !== (positions.get(previousBase) ?? -2) + 1) throw new GenerationError("source_missing");
      previousBase = id;
    } else previousBase = id;
  }
  if (candidate.page !== 9 || candidate.sourcePdfHash !== "4c343a5e21d34a558e94ca775904c9a49b309664f932042874492d13bc3ce567" ||
      candidate.version !== "general-block-layout-experiment-v1" || candidate.sourceHash !== recovered.reconstructedTextHash ||
      base.textHash !== recovered.reconstructedTextHash || candidate.textHash !== "90245f339334fbfaca613a9c15ce3856aa2eab92f98eb08908e9ddd532ff8793" ||
      sourceHash(candidate.text) !== candidate.textHash ||
      candidate.blockCount !== 7 || candidate.visualLineCount !== 19 || candidate.combiningMarks !== 75 ||
      Array.from(candidate.text).filter((c) => /\p{M}/u.test(c)).length !== 75 || /(?:^|\s)\p{M}/u.test(candidate.text) ||
      base.ambiguous !== 0 || base.unresolved !== 0 || after.length !== candidate.sourceIndices.length ||
      ids.length !== source.size || new Set(ids).size !== ids.length ||
      after.some((c, i) => candidate.sourceIndices[i] === null ? !/\s/u.test(c) : source.get(candidate.sourceIndices[i]!) !== c))
    throw new GenerationError("source_missing");
  const rejection = readRejections(edition)["9"];
  return { ...recovered, reconstructedText: candidate.text, reconstructedTextHash: candidate.textHash,
    rejection: rejection?.hash === candidate.textHash ? rejection : null };
}

function readRejections(edition: string): Record<string, Rejection> {
  const file = join(folder(edition), "rejections.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
}

export function rejectReconstruction(edition: string, page: AuditedPage, input: unknown) {
  const current = readReviewReconstruction(edition, page);
  if (!current || !input || typeof input !== "object") throw new GenerationError("invalid_request");
  const { reviewer, note } = input as { reviewer?: string; note?: string };
  if (typeof reviewer !== "string" || !reviewer.trim() || reviewer.length > 120 ||
      typeof note !== "string" || !note.trim() || note.length > 1500) throw new GenerationError("invalid_request");
  const values = { ...readRejections(edition), [page.pdfPage]: {
    hash: current.reconstructedTextHash, reviewer: reviewer.trim(), note: note.trim(), rejectedAt: new Date().toISOString(),
  } };
  atomicReviewWrite(join(folder(edition), "rejections.json"), JSON.stringify(values, null, 2) + "\n");
}

export function readPage73Candidate(edition: string, reconstruction: Reconstruction) {
  const file = join(folder(edition), "page73-candidate.json");
  if (reconstruction.pdfPage !== 73 || !existsSync(file)) return null;
  const draft = JSON.parse(readFileSync(file, "utf8")) as {
    pdfPage: number; reconstructionHash: string; text: string; decision: string; structuredTables: ReviewedTable[];
  };
  return draft.pdfPage === 73 && draft.reconstructionHash === reconstruction.reconstructedTextHash ? draft : null;
}
