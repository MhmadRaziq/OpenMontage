import { GenerationError } from "../../src/lib/generation-contract.ts";
import type { LessonGroundingPack } from "./grounding-pack.ts";

/**
 * Lesson Plan material grounding.
 *
 * The `materials` section lists concrete classroom equipment and teaching
 * resources. Every specific scientific material must be traceable to the
 * reviewed GroundingPack and to the evidence the section cites. Only a small,
 * explicitly documented set of pedagogically neutral stationery is exempt:
 * boards, paper, pens, notebooks, books, erasers, generic tools.
 *
 * Matching is intentionally conservative and Arabic-aware: it folds the
 * definite article and common conjunction prefixes, light plural suffixes and
 * the common broken plurals that appear in this domain. It never *adds*
 * support — a material is accepted only when its vocabulary already exists in
 * the reviewed pack.
 */

const diacritics = /[\u064B-\u0652\u0670\u0640]/gu;
const leadingEnclitic = /^(?:وال|بال|كال|فال|لل|ال|و|ب|ك|ف|ل)/u;
const pluralSuffix = /(?:ات|ون|ين|ان)$/u;
const arabicWord = /[\u0620-\u064A\u066E-\u06D3]+/gu;
const includedTechnicalMaterials = /^بما\s+فيها\s+(\p{Script=Latin}+(?:\s+و?\p{Script=Latin}+)*)\.?$/u;
const technicalPhrases = /\p{Script=Latin}+(?:\s+\p{Script=Latin}+)*/gu;

/** Domain broken plurals that a suffix rule cannot recover. */
const brokenPlurals: Readonly<Record<string, string>> = {
  اغطيه: "غطاء", اغطية: "غطاء", ادوات: "اداه", عينات: "عينه", مجاهر: "مجهر",
  عدسات: "عدسه", شرائح: "شريحه", اوراق: "ورقه", اجزاء: "جزء", ديدان: "دوده",
  حشرات: "حشره", فواكه: "فاكهه", خضار: "خضروات", عبوات: "عبوه", انابيب: "انبوب",
};

/** Pedagogically neutral stationery explicitly allowed without pack support. */
export const genericClassroomMaterials: ReadonlySet<string> = new Set([
  "سبورة", "قلم", "أقلام", "ورق", "أوراق", "دفتر", "دفاتر", "كتاب", "كتب",
  "ممحاة", "لوح", "طبشور", "أداة", "أدوات", "بطاقة", "بطاقات", "حاسوب", "شاشة",
].map(materialKey));

const stopWords = new Set([
  "من", "في", "على", "مع", "أو", "ثم", "إلى", "عن", "هذا", "هذه", "التي", "الذي",
  "كل", "بعض", "أثناء", "داخل", "خارج", "عند", "بعد", "قبل", "خلال", "ضمن", "نحو",
  "حول", "بين", "حيث", "كما", "أيضا", "كذلك", "إلخ", "أخرى", "آخر", "متنوعة",
  "بسيطة", "صغيرة", "كبيرة", "عدد", "مجموعة", "أنواع", "مثل", "واحدة", "واحد",
]);

function normalize(word: string) {
  return word.normalize("NFC").replace(diacritics, "")
    .replace(/[أإآٱ]/gu, "ا").replace(/ى/gu, "ي").replace(/ة/gu, "ه").replace(/[ؤئ]/gu, "و");
}

/** Normalized lookup key: folds prefixes, light plural suffixes and known broken plurals. */
export function materialKey(word: string) {
  let value = normalize(word).replace(leadingEnclitic, "");
  value = brokenPlurals[value] ?? value;
  if (value.length > 4 && pluralSuffix.test(value)) value = value.slice(0, -2);
  else if (value.length > 3 && value.endsWith("ه")) value = value.slice(0, -1);
  return value;
}

const skeleton = (value: string) => value.replace(/[اويىه]/gu, "");

/** True when two normalized keys plausibly denote the same word. */
function related(left: string, right: string) {
  if (!left || !right) return false;
  if (left === right) return true;
  if (Math.min(left.length, right.length) >= 3 && (left.startsWith(right) || right.startsWith(left))) return true;
  const a = skeleton(left);
  const b = skeleton(right);
  return a.length >= 3 && a === b;
}

function words(text: string) {
  return (text.match(arabicWord) ?? []).map(normalize).filter(word => word.length >= 2 && !stopWords.has(word));
}

/** Split a materials list into individual items on list punctuation and standalone conjunctions. */
function materialItems(text: string) {
  return text.split(/[،,؛;\n\r]+|\s+و\s+|\s+أو\s+|\s+ثم\s+/u)
    .map(item => item.replace(/\((?:[^()]*)\)/gu, " ").trim())
    .filter(Boolean);
}

function corpusWords(packs: readonly LessonGroundingPack[]) {
  const texts = packs.flatMap(pack => [
    pack.lessonTitle,
    ...pack.concepts.flatMap(entry => [entry.label, entry.explanation]),
    ...pack.facts.map(entry => entry.statement),
    ...pack.definitions.flatMap(entry => [entry.term, entry.definition]),
    ...pack.relationships.map(entry => entry.description),
    ...pack.scientificNotation.flatMap(entry => [entry.value, entry.context]),
    ...pack.tables.flatMap(entry => [entry.title, entry.summary]),
    ...pack.figures.flatMap(entry => [entry.description, entry.educationalMeaning]),
    ...pack.learningObjectivesSuggested,
  ]);
  return new Set(texts.flatMap(words).map(materialKey));
}

function evidenceText(packs: readonly LessonGroundingPack[]) {
  const map = new Map<string, string[]>();
  for (const pack of packs) {
    for (const entry of pack.concepts) map.set(`${pack.lessonId}:concept:${entry.id}`, [entry.label, entry.explanation]);
    for (const entry of pack.facts) map.set(`${pack.lessonId}:fact:${entry.id}`, [entry.statement]);
  }
  return map;
}

/**
 * Build a validator for the Lesson Plan `materials` section.
 *
 * A listed item passes when either every word is generic stationery, or every
 * word is present in the reviewed pack AND at least one word also appears in
 * the text of the section's cited evidence. Anything else is rejected before
 * persistence with a precise diagnostic.
 */
export function lessonPlanMaterialGuard(packs: readonly LessonGroundingPack[]) {
  const corpus = corpusWords(packs);
  const cited = evidenceText(packs);
  const supported = (key: string) => genericClassroomMaterials.has(key) || [...corpus].some(entry => related(entry, key));

  return (text: string, path: string, evidenceIds: unknown) => {
    const ids = Array.isArray(evidenceIds) ? evidenceIds.filter((id): id is string => typeof id === "string") : [];
    const citations = ids.flatMap(id => cited.get(id) ?? []);
    const evidenceKeys = new Set(citations.flatMap(words).map(materialKey));
    for (const item of materialItems(text)) {
      const included = item.match(includedTechnicalMaterials)?.[1];
      if (included) {
        const evidenceTerms = new Set(citations.flatMap(value => (value.toLowerCase().match(technicalPhrases) ?? [])
          .map(phrase => phrase.replace(/\s+/gu, " "))));
        const requested = included.toLowerCase().split(/\s+و/u).map(phrase => phrase.replace(/\s+/gu, " "));
        const unsupported = requested.filter(phrase => !evidenceTerms.has(phrase));
        if (unsupported.length === 0) continue;
        throw new GenerationError("invalid_output", {
          path,
          validator: "lesson_plan_materials",
          expected: "Technical materials supported by the section's cited evidence",
          actual: `Unsupported technical materials: ${unsupported.join(", ").slice(0, 160)}`,
        });
      }
      const keys = words(item).map(materialKey);
      if (!keys.length) continue;
      // A generic head noun ("أدوات", "أقلام") marks neutral classroom equipment;
      // its modifiers describe the activity, not a specific scientific material.
      if (genericClassroomMaterials.has(keys[0])) continue;
      const unsupported = keys.filter(key => !supported(key));
      if (unsupported.length) {
        throw new GenerationError("invalid_output", {
          path,
          validator: "lesson_plan_materials",
          expected: "Specific lesson materials supported by the reviewed source evidence",
          actual: `Unsupported material "${item}" (${unsupported.join(", ")})`,
        });
      }
      if (!keys.some(key => evidenceKeys.has(key) || [...evidenceKeys].some(citedKey => related(citedKey, key)))) {
        throw new GenerationError("invalid_output", {
          path,
          validator: "lesson_plan_materials",
          expected: "Every specific material traceable to the section's cited evidence",
          actual: `Material "${item}" is not supported by the cited evidence`,
        });
      }
    }
  };
}
