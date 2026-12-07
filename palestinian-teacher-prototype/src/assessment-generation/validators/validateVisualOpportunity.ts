import type { AssessmentBlueprint } from "../../assessment-style/index.ts";
import { evidenceKindOf, type GroundingSet } from "../evidence-refs.ts";
import type { GeneratedAssessmentResponse, GeneratedPart, GeneratedQuestion, QualityFinding } from "./qualityTypes.ts";
import { collectAssessableNodes, finding } from "./normalize.ts";

const visualQuestionTypes = new Set([
  "image", "figure", "visual", "diagram", "diagram_interpretation", "labeling",
  "table", "representation", "experiment", "observation", "practical_scenario",
]);
const visualEvidenceKinds = new Set(["figure", "table"]);
const visualOpportunityPattern = /diagram|visual|table|experiment|image|label|figure|observation|رسم|صورة|جدول|تجربة/iu;

/** Returns true only when the supplied source material supports a grounded visual task. */
export function hasStrongVisualOpportunity(pack: GroundingSet, blueprint?: AssessmentBlueprint): boolean {
  const packs = Array.isArray(pack) ? pack : [pack];
  if (packs.some((entry) => entry.figures.length > 0 || entry.tables.length > 0)) return true;
  if (packs.some((entry) => entry.questionOpportunities.some((opportunity: { suggestedType: string }) => visualOpportunityPattern.test(opportunity.suggestedType)))) return true;
  return Boolean(blueprint?.visualOpportunityTargets.some((target) =>
    target.emphasis === "primary" && visualOpportunityPattern.test(target.opportunity)));
}

function isVisualActivity(questionType: string | undefined, evidenceRefs: string[]): boolean {
  if (questionType && visualQuestionTypes.has(questionType.toLowerCase())) return true;
  return evidenceRefs.some((ref) => visualEvidenceKinds.has(evidenceKindOf(ref) ?? ""));
}

function declaredVisualActivity(response: GeneratedAssessmentResponse): boolean {
  const visitItem = (item: { questionType?: string; evidenceRefs?: string[] }): boolean =>
    Boolean(item.questionType && isVisualActivity(item.questionType, item.evidenceRefs ?? []));
  const visitPart = (part: GeneratedPart): boolean =>
    visitItem(part) || (part.items ?? []).some(visitItem);
  const visitQuestion = (question: GeneratedQuestion): boolean =>
    visitItem(question) || (question.parts ?? []).some(visitPart) || (question.items ?? []).some(visitItem);
  const visitSection = (section: GeneratedAssessmentResponse["sections"][number]): boolean =>
    (section.questions ?? []).some(visitQuestion) || (section.sections ?? []).some(visitSection);
  return (response.questions ?? []).some(visitQuestion) || response.sections.some(visitSection);
}

/**
 * Warning-only check: a strong source-supported visual opportunity should not be
 * left unused. It never invents visual content or requires a visual when the
 * supplied GroundingPack has none.
 */
export function validateVisualOpportunity(
  response: GeneratedAssessmentResponse,
  pack: GroundingSet,
  blueprint?: AssessmentBlueprint,
): QualityFinding[] {
  if (!hasStrongVisualOpportunity(pack, blueprint)) return [];
  const nodes = collectAssessableNodes(response);
  if (declaredVisualActivity(response) || nodes.some((node) => isVisualActivity(node.kind, node.evidenceRefs))) return [];
  return [finding(
    "WARNING",
    "diversity",
    "grounded_visual_opportunity_missed",
    "المادة المصدرية تدعم نشاطاً بصرياً أو عملياً، لكن لا يوجد بند لقراءة رسم أو جدول أو تسمية؛ أضف نشاطاً واحداً بالاعتماد على المصدر فقط.",
  )];
}
