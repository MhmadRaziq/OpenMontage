import type { GroundingPack } from "./compiler/compilerTypes.ts";

/**
 * A grounding set is either one lesson pack or the ordered set of packs for a
 * multi-lesson scope (e.g. a monthly exam spanning several lessons). Evidence
 * refs stay namespaced per lesson (`<lessonId>:<kind>:<id>`), so every helper
 * here accepts either shape and validates against the union of the packs.
 */
export type GroundingSet = GroundingPack | readonly GroundingPack[];

export function packsOf(set: GroundingSet): GroundingPack[] {
  const packs = Array.isArray(set) ? [...set] : [set];
  if (!packs.length) throw new Error("Grounding set must contain at least one pack.");
  const lessonIds = packs.map((pack) => pack.lessonId);
  if (new Set(lessonIds).size !== lessonIds.length) {
    throw new Error("Grounding set contains duplicate lesson packs.");
  }
  return packs;
}

export function lessonIdsOf(set: GroundingSet): string[] {
  return packsOf(set).map((pack) => pack.lessonId);
}

/** Union of the physical source pages across the whole grounding set. */
export function physicalPagesOf(set: GroundingSet): number[] {
  return [...new Set(packsOf(set).flatMap((pack) => pack.physicalPages))].sort((left, right) => left - right);
}

export type EvidenceKind =
  | "lesson"
  | "page"
  | "concept"
  | "fact"
  | "definition"
  | "relationship"
  | "notation"
  | "table"
  | "figure"
  | "objective";

export type EvidenceRecord = {
  ref: string;
  kind: EvidenceKind;
  text: string;
  pages: number[];
};

const arabicDigitMap: Record<string, string> = {
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
};

export function normalizeArabicText(value: string): string {
  return value
    .replace(/[\u064B-\u065F\u0670]/gu, "")
    .replace(/\u0640/gu, "")
    .replace(/[أإآ]/gu, "ا")
    .replace(/ؤ/gu, "و")
    .replace(/ئ/gu, "ي")
    .replace(/ة/gu, "ه")
    .replace(/ى/gu, "ي")
    .replace(/[٠-٩]/gu, (digit) => arabicDigitMap[digit] ?? digit)
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .toLowerCase();
}

export function textTokens(value: string): string[] {
  return normalizeArabicText(value).split(" ").filter((token) => token.length > 1);
}

export function buildEvidenceCatalog(set: GroundingSet): Map<string, EvidenceRecord> {
  const catalog = new Map<string, EvidenceRecord>();
  const add = (ref: string, kind: EvidenceKind, text: string, pages: number[]) => {
    catalog.set(ref, { ref, kind, text, pages });
  };
  for (const pack of packsOf(set)) {
    const lesson = pack.lessonId;
    add(`${lesson}:lesson`, "lesson", pack.lessonTitle, pack.physicalPages);
    for (const page of pack.physicalPages) add(`${lesson}:page:${page}`, "page", `صفحة ${page}`, [page]);
    for (const entry of pack.concepts) {
      add(`${lesson}:concept:${entry.id}`, "concept", `${entry.label}. ${entry.explanation}`, entry.sourcePages);
    }
    for (const entry of pack.facts) {
      add(`${lesson}:fact:${entry.id}`, "fact", entry.statement, entry.sourcePages);
    }
    for (const [index, entry] of pack.definitions.entries()) {
      add(`${lesson}:definition:${index + 1}`, "definition", `${entry.term}: ${entry.definition}`, entry.sourcePages);
    }
    for (const [index, entry] of pack.relationships.entries()) {
      add(`${lesson}:relationship:${index + 1}`, "relationship", entry.description, entry.sourcePages);
    }
    for (const [index, entry] of pack.scientificNotation.entries()) {
      add(`${lesson}:notation:${index + 1}`, "notation", `${entry.value} — ${entry.context}`, entry.sourcePages);
    }
    for (const [index, entry] of pack.tables.entries()) {
      add(`${lesson}:table:${index + 1}`, "table", `${entry.title}: ${entry.summary}`, entry.sourcePages);
    }
    for (const [index, entry] of pack.figures.entries()) {
      add(`${lesson}:figure:${index + 1}`, "figure", `${entry.description}. ${entry.educationalMeaning}`, entry.sourcePages);
    }
    for (const [index, entry] of pack.learningObjectivesSuggested.entries()) {
      add(`${lesson}:objective:${index + 1}`, "objective", entry, []);
    }
  }
  return catalog;
}

export function buildAllowedEvidenceRefs(set: GroundingSet): string[] {
  return [...buildEvidenceCatalog(set).keys()];
}

export function evidenceKindOf(ref: string): EvidenceKind | undefined {
  if (/^[^:]+:lesson$/u.test(ref)) return "lesson";
  const match = /^[^:]+:([^:]+):.+$/u.exec(ref);
  return match?.[1] as EvidenceKind | undefined;
}

export function evidencePages(ref: string, catalog: Map<string, EvidenceRecord>): number[] {
  return catalog.get(ref)?.pages ?? [];
}
