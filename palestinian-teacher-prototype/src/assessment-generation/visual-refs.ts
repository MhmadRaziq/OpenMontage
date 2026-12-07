import { buildEvidenceCatalog, evidenceKindOf, packsOf, type EvidenceRecord, type GroundingSet } from "./evidence-refs.ts";
import type { GeneratedAssessmentResponse, GeneratedItem, GeneratedPart, GeneratedQuestion, GeneratedSection, QualityFinding } from "./validators/qualityTypes.ts";
import { finding } from "./validators/normalize.ts";

export const visualReferenceVersion = "grounded-visual-reference-v2.1" as const;

export type ResolvedVisualReference = {
  ref: string;
  kind: "figure" | "table";
  description: string;
  educationalMeaning: string;
  sourcePages: number[];
  captionAr: string;
};

const visualQuestionTypes = new Set([
  "diagram", "diagram_interpretation", "image", "figure", "visual",
  "labeling", "table", "representation", "observation",
]);

function isVisualQuestion(item: { questionType?: string; kind?: string; visualRef?: string | null }): boolean {
  const type = (item.questionType ?? item.kind ?? "").toLowerCase();
  return type === "diagram" || Boolean(item.visualRef) || visualQuestionTypes.has(type);
}

/** Resolves only exact figure/table evidence refs from the supplied grounding set. */
export function resolveVisualReference(ref: string | null | undefined, set: GroundingSet): ResolvedVisualReference | undefined {
  if (!ref || typeof ref !== "string") return undefined;
  if (/^https?:\/\//iu.test(ref) || ref.startsWith("//") || /\.(png|jpe?g|webp|gif|svg)(?:[?#]|$)/iu.test(ref)) return undefined;
  const catalog = buildEvidenceCatalog(set);
  const record: EvidenceRecord | undefined = catalog.get(ref);
  if (!record || (record.kind !== "figure" && record.kind !== "table")) return undefined;
  if (evidenceKindOf(ref) !== record.kind) return undefined;
  const pack = packsOf(set).find((entry) => ref.startsWith(`${entry.lessonId}:`));
  if (!pack) return undefined;
  if (record.kind === "figure") {
    const figure = pack.figures.find((_, index) => `${pack.lessonId}:figure:${index + 1}` === ref);
    if (!figure) return undefined;
    return {
      ref,
      kind: "figure",
      description: figure.description,
      educationalMeaning: figure.educationalMeaning,
      sourcePages: record.pages,
      captionAr: figure.educationalMeaning.trim(),
    };
  }
  const table = pack.tables.find((_, index) => `${pack.lessonId}:table:${index + 1}` === ref);
  if (!table) return undefined;
  return {
    ref,
    kind: "table",
    description: table.title,
    educationalMeaning: table.summary,
    sourcePages: record.pages,
    captionAr: table.summary.trim(),
  };
}

function itemsOf(question: GeneratedQuestion): GeneratedItem[] {
  return question.items ?? [];
}

function visitQuestion(
  question: GeneratedQuestion,
  set: GroundingSet,
  path: string,
  findings: QualityFinding[],
): void {
  const visual = isVisualQuestion(question);
  if (visual && question.questionType?.toLowerCase() === "diagram") {
    const resolved = resolveVisualReference(question.visualRef, set);
    if (!resolved) {
      findings.push(finding("FAIL", "grounding", "invalid_visual_ref",
        `diagram at ${path} needs a valid figure/table reference from the supplied GroundingPack.`, path));
    }
    if (!question.prompt?.trim()) {
      findings.push(finding("FAIL", "questionQuality", "diagram_prompt_required",
        `diagram at ${path} needs an explicit prompt.`, path));
    }
    if (!itemsOf(question).length) {
      findings.push(finding("FAIL", "questionQuality", "diagram_items_required",
        `diagram at ${path} needs at least one assessable item.`, path));
    }
  }
  if (question.visualRef && !resolveVisualReference(question.visualRef, set)) {
    findings.push(finding("FAIL", "grounding", "invalid_visual_ref",
      `${path}.visualRef is not an approved grounded figure or table reference.`, `${path}.visualRef`));
  }
  for (const [index, item] of itemsOf(question).entries()) {
    if (item.visualRef && !resolveVisualReference(item.visualRef, set)) {
      findings.push(finding("FAIL", "grounding", "invalid_visual_ref",
        `${path}.items[${index}].visualRef is not an approved grounded figure or table reference.`, `${path}.items[${index}].visualRef`));
    }
  }
  for (const [index, part] of (question.parts ?? []).entries()) {
    visitPart(part, set, `${path}.parts[${index}]`, findings);
  }
}

function visitPart(part: GeneratedPart, set: GroundingSet, path: string, findings: QualityFinding[]): void {
  if (part.questionType?.toLowerCase() === "diagram" && !resolveVisualReference((part as GeneratedPart & { visualRef?: string }).visualRef, set)) {
    findings.push(finding("FAIL", "grounding", "invalid_visual_ref",
      `${path} needs a valid grounded figure or table reference.`, `${path}.visualRef`));
  }
  for (const [index, item] of (part.items ?? []).entries()) {
    if (item.visualRef && !resolveVisualReference(item.visualRef, set)) {
      findings.push(finding("FAIL", "grounding", "invalid_visual_ref",
        `${path}.items[${index}].visualRef is not an approved grounded figure or table reference.`, `${path}.items[${index}].visualRef`));
    }
  }
}

function visitSection(section: GeneratedSection, set: GroundingSet, path: string, findings: QualityFinding[]): void {
  for (const [index, question] of (section.questions ?? []).entries()) {
    visitQuestion(question, set, `${path}.questions[${index}]`, findings);
  }
  for (const [index, child] of (section.sections ?? []).entries()) {
    visitSection(child, set, `${path}.sections[${index}]`, findings);
  }
}

/** Hard validation: arbitrary URLs and unsupported IDs can never enter a diagram item. */
export function validateVisualReferences(response: GeneratedAssessmentResponse, set: GroundingSet): QualityFinding[] {
  const findings: QualityFinding[] = [];
  for (const [index, section] of response.sections.entries()) {
    visitSection(section, set, `sections[${index}]`, findings);
  }
  for (const [index, question] of (response.questions ?? []).entries()) {
    visitQuestion(question, set, `questions[${index}]`, findings);
  }
  return findings;
}
