import { GenerationError } from "../../src/lib/generation-contract.ts";
import type { LessonGroundingPack } from "./grounding-pack.ts";

const letters = /\p{L}[\p{L}\p{M}]*/gu;
const arabicWord = /^\p{Script=Arabic}[\p{Script=Arabic}\p{M}]*$/u;
const latinWord = /^\p{Script=Latin}[\p{Script=Latin}\p{M}]*$/u;
// Evidence registry identifiers may use the full lesson prefix or a bare namespace.
// They belong in sourceEvidence only and must never appear in teacher-facing prose.
const evidenceIdentifier = /\blesson-[a-z0-9-]+:(?:concept|fact):[a-z0-9_-]+|\b(?:concept|fact):[a-z0-9_-]+/i;

function latinTechnicalTerm(word: string) {
  // Arabic attaches the conjunction و directly to the following term.
  const term = word.startsWith("و") ? word.slice(1) : word;
  return latinWord.test(term) ? term.toLowerCase() : undefined;
}

/** Reject evidence identifiers inside teacher-facing prose without touching sourceEvidence arrays. */
export function lessonPlanProseGuard() {
  return (value: string, path: string) => {
    if (evidenceIdentifier.test(value))
      throw new GenerationError("invalid_output", {
        path,
        validator: "lesson_plan_evidence_in_prose",
        expected: "Arabic teacher-facing prose with no evidence identifiers",
        actual: "Evidence identifier found inside teacher-facing prose",
      });
  };
}

export function lessonPlanLanguageGuard(packs: readonly LessonGroundingPack[]) {
  const sourceTerms = packs.flatMap(pack => [
    pack.lessonTitle,
    ...pack.concepts.flatMap(concept => [concept.label, concept.explanation]),
    ...pack.facts.map(fact => fact.statement),
    ...pack.scientificNotation.map(notation => notation.value),
  ]);
  const allowed = new Set<string>();
  for (const text of sourceTerms) {
    for (const word of text.match(letters) ?? []) {
      const term = latinTechnicalTerm(word);
      if (term) allowed.add(term);
    }
  }

  return (value: string, path: string) => {
    for (const word of value.match(letters) ?? []) {
      if (arabicWord.test(word)) continue;
      const term = latinTechnicalTerm(word);
      if (term && allowed.has(term)) continue;
      throw new GenerationError("invalid_output", {
        path,
        validator: "lesson_plan_language",
        expected: "Arabic prose with only source-supported Latin terminology",
        actual: `Unexpected foreign-language or mixed-script token ${JSON.stringify(word.slice(0, 80))}`,
      });
    }
  };
}
