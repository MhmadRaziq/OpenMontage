import type { AssessmentBlueprint } from "../../assessment-style/index.ts";
import type { GeneratedAssessmentResponse, GeneratedSection, QualityFinding } from "./qualityTypes.ts";
import { collectAssessableNodes, finding, normalizeRubric } from "./normalize.ts";

function childMarks(section: GeneratedSection): number {
  const questionTotal = (section.questions ?? []).reduce((sum, question) => sum + (Number(question.marks) || 0), 0);
  const nestedTotal = (section.sections ?? []).reduce((sum, child) => sum + childMarks(child), 0);
  return questionTotal + nestedTotal;
}

function branchTotals(branch: GeneratedSection, path: string, findings: QualityFinding[]): number {
  for (const [index, question] of (branch.questions ?? []).entries()) {
    const questionPath = `${path}.questions[${index}]`;
    const children: { marks: number }[] = [];
    if (question.items?.length) {
      children.push(...question.items);
    } else if (question.parts?.length) {
      for (const part of question.parts) {
        if (part.items?.length) children.push(...part.items);
        else children.push(part);
      }
    }
    if (children.length) {
      const total = children.reduce((sum, child) => sum + (Number(child.marks) || 0), 0);
      if (total !== question.marks) {
        findings.push(finding("FAIL", "markingQuality", "question_mark_mismatch", `Question declares ${question.marks} marks but children total ${total}.`, questionPath));
      }
      for (const [partIndex, part] of (question.parts ?? []).entries()) {
        if (!part.items?.length) continue;
        const partTotal = part.items.reduce((sum, item) => sum + item.marks, 0);
        if (partTotal !== part.marks) {
          findings.push(finding("FAIL", "markingQuality", "part_mark_mismatch", `Part declares ${part.marks} marks but items total ${partTotal}.`, `${questionPath}.parts[${partIndex}]`));
        }
      }
    }
  }
  for (const [index, child] of (branch.sections ?? []).entries()) branchTotals(child, `${path}.sections[${index}]`, findings);
  const actual = childMarks(branch);
  if (typeof branch.marks === "number" && branch.marks !== actual) {
    findings.push(finding("FAIL", "markingQuality", "section_mark_mismatch", `Section declares ${branch.marks} marks but questions total ${actual}.`, path));
  }
  return actual;
}

export function validateMarkDistribution(
  response: GeneratedAssessmentResponse,
  blueprint: AssessmentBlueprint,
  strictRubric = true,
  strictStructure = true,
): QualityFinding[] {
  const findings: QualityFinding[] = [];
  const declaredTotal = response.metadata?.totalMarks;
  if (declaredTotal !== undefined && declaredTotal !== blueprint.totalMarks) {
    findings.push(finding(strictStructure ? "FAIL" : "WARNING", "markingQuality", "metadata_mark_mismatch", `Metadata totalMarks is ${declaredTotal}; blueprint requires ${blueprint.totalMarks}.`, "metadata.totalMarks"));
  }
  if (response.sections.length !== blueprint.sections.length) {
    findings.push(finding(
      strictStructure ? "FAIL" : "WARNING",
      "markingQuality",
      "section_count_mismatch",
      `Blueprint requires ${blueprint.sections.length} sections; response has ${response.sections.length}.`,
      "sections",
    ));
  }
  for (const [index, section] of response.sections.entries()) {
    const expected = blueprint.sections[index];
    if (expected && section.id !== expected.id) {
      findings.push(finding("WARNING", "markingQuality", "section_id_differs", `Section ${index + 1} uses id "${section.id}" instead of blueprint id "${expected.id}".`, `sections[${index}].id`));
    }
  }
  let actualTotal = 0;
  for (const [index, section] of response.sections.entries()) actualTotal += branchTotals(section, `sections[${index}]`, findings);
  if (actualTotal !== blueprint.totalMarks) {
    findings.push(finding("FAIL", "markingQuality", "total_mark_mismatch", `Question marks total ${actualTotal}; blueprint requires ${blueprint.totalMarks}.`, "sections"));
  }
  for (const node of collectAssessableNodes(response)) {
    if (!Number.isInteger(node.marks) || node.marks < 1) {
      findings.push(finding("FAIL", "markingQuality", "invalid_item_marks", `Assessable item has invalid marks: ${String(node.marks)}.`, node.path));
    }
    if (!node.rubric) continue;
    const rubric = normalizeRubric(node.rubric);
    if (rubric.isLegacyText && strictRubric) {
      findings.push(finding("FAIL", "markingQuality", "rubric_not_structured", "Rubric must be an array of marking points with marks.", node.path));
    } else if (rubric.total !== null && rubric.total !== node.marks) {
      findings.push(finding(
        rubric.isLegacyText && !strictRubric ? "WARNING" : "FAIL",
        "markingQuality",
        "rubric_mark_mismatch",
        `Rubric points total ${rubric.total}; item marks are ${node.marks}.`,
        node.path,
      ));
    }
  }
  return findings;
}
