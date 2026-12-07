import { buildEvidenceCatalog, evidenceKindOf, normalizeArabicText, type GroundingSet } from "../evidence-refs.ts";
import type { GeneratedAssessmentResponse, QualityFinding } from "./qualityTypes.ts";
import { collectAssessableNodes, finding, tokenSet } from "./normalize.ts";

const conceptualEvidenceKinds = new Set(["concept", "fact", "definition", "relationship"]);
const lowOrderLevels = new Set(["knowledge", "understanding"]);
const MAX_FINDINGS = 3;

function overlap(left: Set<string>, right: Set<string>): number {
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared += 1;
  return shared / Math.min(left.size, right.size);
}

/**
 * Warns when two low-order items reuse the same grounded idea without changing
 * the demand. It uses evidence metadata and cognitive level only; it never
 * names a lesson-specific topic or answer.
 */
export function validateConceptualRedundancy(
  response: GeneratedAssessmentResponse,
  pack: GroundingSet,
): QualityFinding[] {
  const catalog = buildEvidenceCatalog(pack);
  const nodes = collectAssessableNodes(response)
    .filter((node) => lowOrderLevels.has((node.cognitiveLevel ?? "").toLowerCase()))
    .map((node) => {
      const conceptTexts = node.evidenceRefs
        .filter((ref) => conceptualEvidenceKinds.has(evidenceKindOf(ref) ?? ""))
        .map((ref) => catalog.get(ref)?.text ?? "")
        .filter(Boolean)
        .map(normalizeArabicText);
      return {
        node,
        sharedRefs: node.evidenceRefs.filter((ref) => conceptualEvidenceKinds.has(evidenceKindOf(ref) ?? "")),
        conceptTokens: new Set(conceptTexts.flatMap((text) => [...tokenSet(text)])),
        promptTokens: tokenSet(node.prompt),
      };
    })
    .filter((entry) => entry.sharedRefs.length > 0 || entry.conceptTokens.size > 0);

  const findings: QualityFinding[] = [];
  for (let leftIndex = 0; leftIndex < nodes.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < nodes.length; rightIndex += 1) {
      const left = nodes[leftIndex]!;
      const right = nodes[rightIndex]!;
      // Knowledge and understanding are both low-order here; reusing one grounded
      // idea across them still deserves a warning unless the demand clearly changes.
      const sharedRef = left.sharedRefs.some((ref) => right.sharedRefs.includes(ref));
      const conceptOverlap = overlap(left.conceptTokens, right.conceptTokens);
      if (!sharedRef && conceptOverlap < 0.6) continue;
      const promptOverlap = overlap(left.promptTokens, right.promptTokens);
      if (promptOverlap > 0.85) continue; // Identical or near-identical prompts are already a hard failure.
      findings.push(finding(
        "WARNING",
        "questionQuality",
        "conceptual_redundancy",
        `البندان ${left.node.id} و${right.node.id} يعيدان الفكرة المصدرية نفسها بمستوى معرفي متقارب؛ اربط أحدهما بتطبيق أو تعليل بدلاً من تكرار التذكّر.`,
        right.node.path,
      ));
      if (findings.length >= MAX_FINDINGS) return findings;
    }
  }
  return findings;
}

/**
 * Grade 8-10 Science warning: do not let isolated recall of source facts or
 * concepts dominate the worksheet. This is advisory, subject- and grade-scoped,
 * and never removes a fact that the supplied evidence makes essential.
 */
export function validateLowerOrderRecallConcentration(
  response: GeneratedAssessmentResponse,
  grade: number,
  subject: string,
): QualityFinding[] {
  if (subject.trim().toLowerCase() !== "science" || grade < 8 || grade > 10) return [];
  const nodes = collectAssessableNodes(response);
  if (nodes.length === 0) return [];
  const recallNodes = nodes.filter((node) => {
    const level = (node.cognitiveLevel ?? "").toLowerCase();
    return (level === "knowledge" || level === "understanding")
      && node.evidenceRefs.some((ref) => conceptualEvidenceKinds.has(evidenceKindOf(ref) ?? ""));
  });
  if (recallNodes.length < 2 || recallNodes.length / nodes.length < 0.5) return [];
  return [finding(
    "WARNING",
    "gradeFit",
    "lower_order_recall_concentration",
    "في علوم الصفوف الثامن إلى العاشر، يعتمد نصف البنود أو أكثر على تذكّر أفكار أو حقائق مصدرية دون طلب تطبيق أو تعليل؛ اجعل جزءاً منها جسراً نحو مهمة عملية أو مقارنة مستندة إلى المصدر، مع الإبقاء على الحقائق التي يقتضيها الدليل.",
    recallNodes[0]!.path,
  )];
}
