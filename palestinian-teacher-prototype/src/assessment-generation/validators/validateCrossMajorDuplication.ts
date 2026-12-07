import { buildEvidenceCatalog, evidenceKindOf, normalizeArabicText, type GroundingSet } from "../evidence-refs.ts";
import type { GeneratedAssessmentResponse, QualityFinding } from "./qualityTypes.ts";
import { collectAssessableNodes, finding, tokenSet, type AssessableNode } from "./normalize.ts";

/**
 * Generic, content-agnostic duplication check for monthly exams. It compares
 * different major sections by the *learning target* (grounded concept identity,
 * evidence overlap, cognitive demand and question intent), never by literal
 * text equality alone and never by lesson-specific vocabulary.
 */

const conceptualEvidenceKinds = new Set(["concept", "fact", "definition", "relationship"]);
const cognitiveRanks: Record<string, number> = {
  knowledge: 0,
  understanding: 1,
  application: 2,
  analysis: 3,
  evaluation: 4,
  creation: 5,
};
const maxCognitiveDistance = 2;
const minimumMarksPerNode = 2;
const maxFindings = 3;

type QuestionIntent =
  | "comparison"
  | "calculation"
  | "error_analysis"
  | "procedure"
  | "inference"
  | "selection"
  | "explanation"
  | "definition"
  | "recognition"
  | "recall"
  | "other";

type ComparableNode = AssessableNode & {
  majorIndex: number;
  intent: QuestionIntent;
  evidenceKeys: Set<string>;
  conceptKeys: Set<string>;
  conceptTokens: Set<string>;
  cognitiveRank: number;
};

function majorIndexOf(path: string): number | undefined {
  const match = /^sections\[(\d+)\]/u.exec(path);
  return match ? Number(match[1]) : undefined;
}

function overlap(left: Set<string>, right: Set<string>): number {
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared += 1;
  return shared / Math.min(left.size, right.size);
}

function questionIntent(node: AssessableNode): QuestionIntent {
  const kind = (node.kind || "").trim().toLowerCase();
  const prompt = normalizeArabicText(node.prompt);
  if (kind === "comparison" || /قارن|مقارنه|الفرق بين/u.test(prompt)) return "comparison";
  if (/حلل اجابت|اجابت غير صحيح|الصحيح.*خطا|خطا.*الصحيح|صحح/u.test(prompt)) return "error_analysis";
  if (kind === "calculation" || /احسب|احسبوا|مقدار التكبير الكلي/u.test(prompt)) return "calculation";
  if (/استنتج|استدل|استنبط/u.test(prompt)) return "inference";
  if (kind === "procedure" || /خطوات|طريقه|كيفيه/u.test(prompt)) return "procedure";
  if (/حدد|اختر|الانسب/u.test(prompt)) return "selection";
  if (/علل|لماذا|سبب/u.test(prompt)) return "explanation";
  if (kind === "definition" || /عرف|ما المقصود/u.test(prompt)) return "definition";
  if (kind === "mcq" || kind === "true_false") return "recognition";
  if (/كم|في اي عام|اذكر ما/u.test(prompt)) return "recall";
  return "other";
}

function rankOf(level: string | undefined): number {
  return cognitiveRanks[(level ?? "").trim().toLowerCase()] ?? 1;
}

function comparableNodes(
  response: GeneratedAssessmentResponse,
  groundingPack: GroundingSet,
): ComparableNode[] {
  const catalog = buildEvidenceCatalog(groundingPack);
  const nodes: ComparableNode[] = [];
  for (const node of collectAssessableNodes(response)) {
    const majorIndex = majorIndexOf(node.path);
    if (majorIndex === undefined) continue;
    const evidenceKeys = new Set(node.evidenceRefs);
    const conceptKeys = new Set(node.evidenceRefs.filter((ref) => conceptualEvidenceKinds.has(evidenceKindOf(ref) ?? "")));
    const conceptTokens = new Set(
      [...conceptKeys].flatMap((ref) => [...tokenSet(catalog.get(ref)?.text ?? "")]),
    );
    nodes.push({
      ...node,
      majorIndex,
      intent: questionIntent(node),
      evidenceKeys,
      conceptKeys,
      conceptTokens,
      cognitiveRank: rankOf(node.cognitiveLevel),
    });
  }
  return nodes;
}

function isStrongDuplicate(left: ComparableNode, right: ComparableNode): boolean {
  if (left.majorIndex === right.majorIndex) return false;
  if (left.intent === "other" || left.intent !== right.intent) return false;
  if (left.marks < minimumMarksPerNode || right.marks < minimumMarksPerNode) return false;
  if (Math.abs(left.cognitiveRank - right.cognitiveRank) > maxCognitiveDistance) return false;

  const evidenceOverlap = overlap(left.evidenceKeys, right.evidenceKeys);
  const conceptOverlap = overlap(left.conceptKeys, right.conceptKeys);
  const conceptIdentity = overlap(left.conceptTokens, right.conceptTokens);
  return evidenceOverlap >= 0.6 && conceptOverlap >= 0.6 && conceptIdentity >= 0.5;
}

/**
 * Produces blocking findings when two different major sections spend meaningful
 * marks on substantially the same grounded learning target and demand.
 */
export function validateCrossMajorDuplication(
  response: GeneratedAssessmentResponse,
  groundingPack: GroundingSet,
): QualityFinding[] {
  const nodes = comparableNodes(response, groundingPack);
  const findings: QualityFinding[] = [];
  for (let leftIndex = 0; leftIndex < nodes.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < nodes.length; rightIndex += 1) {
      const left = nodes[leftIndex]!;
      const right = nodes[rightIndex]!;
      if (!isStrongDuplicate(left, right)) continue;
      findings.push(finding(
        "FAIL",
        "questionQuality",
        "duplicate_question",
        "البندان في سؤالين رئيسيين مختلفين يقيسان الهدف المصدرى نفسه بنيةٍ متقاربة وعلامات كافية؛ ادمج أحدهما أو غيّر مطلوبه المعرفي.",
        right.path,
      ));
      if (findings.length >= maxFindings) return findings;
    }
  }
  return findings;
}
