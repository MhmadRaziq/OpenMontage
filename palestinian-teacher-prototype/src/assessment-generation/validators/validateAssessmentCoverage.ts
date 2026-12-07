import type { AssessmentBlueprint, CognitiveLevel } from "../../assessment-style/index.ts";
import { buildEvidenceCatalog, evidenceKindOf, physicalPagesOf, type GroundingSet } from "../evidence-refs.ts";
import type { GeneratedAssessmentResponse, PageCoverageDiagnostic, QualityFinding } from "./qualityTypes.ts";
import { collectAssessableNodes, finding } from "./normalize.ts";

const cognitiveLevels: CognitiveLevel[] = ["knowledge", "understanding", "application", "analysis"];

export function validateAssessmentCoverage(options: {
  response: GeneratedAssessmentResponse;
  blueprint: AssessmentBlueprint;
  groundingPack: GroundingSet;
}): { findings: QualityFinding[]; pageCoverage: PageCoverageDiagnostic } {
  const { response, blueprint, groundingPack } = options;
  const findings: QualityFinding[] = [];
  const nodes = collectAssessableNodes(response);
  const catalog = buildEvidenceCatalog(groundingPack);
  const conceptRefs = new Set<string>();
  const objectiveRefs = new Set<string>();
  const evidenceRefs = new Set<string>();
  const representedPages = new Set<number>();
  const conceptUse = new Map<string, number>();
  const actualMarks: Record<CognitiveLevel, number> = { knowledge: 0, understanding: 0, application: 0, analysis: 0 };
  let markedNodeTotal = 0;

  for (const node of nodes) {
    const nodeConcepts = new Set<string>();
    for (const ref of node.evidenceRefs) {
      evidenceRefs.add(ref);
      const kind = evidenceKindOf(ref);
      if (kind === "concept") {
        conceptRefs.add(ref);
        nodeConcepts.add(ref);
      }
      if (kind === "objective") objectiveRefs.add(ref);
      if (kind === "page") representedPages.add(Number(ref.split(":").at(-1)));
      for (const page of catalog.get(ref)?.pages ?? []) representedPages.add(page);
    }
    for (const ref of nodeConcepts) conceptUse.set(ref, (conceptUse.get(ref) ?? 0) + 1);
    if (node.cognitiveLevel && cognitiveLevels.includes(node.cognitiveLevel as CognitiveLevel)) {
      actualMarks[node.cognitiveLevel as CognitiveLevel] += node.marks;
      markedNodeTotal += node.marks;
    }
  }

  for (const target of blueprint.coverageTargets) {
    if (target.kind === "concept" && conceptRefs.size < target.minimumDistinct) {
      findings.push(finding("FAIL", "coverage", "concept_coverage_low", `Only ${conceptRefs.size} distinct concepts are evidenced; target is ${target.minimumDistinct}.`));
    }
    if (target.kind === "learning_objective" && objectiveRefs.size < target.minimumDistinct) {
      findings.push(finding("WARNING", "coverage", "objective_coverage_low", `Only ${objectiveRefs.size} learning objectives are evidenced; target is ${target.minimumDistinct}.`));
    }
    if (target.kind === "evidence_item" && evidenceRefs.size < target.minimumDistinct) {
      findings.push(finding("WARNING", "coverage", "evidence_diversity_low", `Only ${evidenceRefs.size} distinct evidence references are used; target is ${target.minimumDistinct}.`));
    }
    if (target.kind === "cognitive_level" && blueprint.subjectProfile !== "practical_training") {
      const represented = cognitiveLevels.filter((level) => actualMarks[level] > 0).length;
      if (represented < target.minimumDistinct) {
        findings.push(finding("FAIL", "coverage", "cognitive_coverage_low", `Only ${represented} cognitive levels are represented; target is ${target.minimumDistinct}.`));
      }
    }
  }

  const maxConceptUse = Math.max(0, ...conceptUse.values());
  if (nodes.length && maxConceptUse / nodes.length > 0.7) {
    const conceptTarget = blueprint.coverageTargets.find((target) => target.kind === "concept")?.minimumDistinct ?? 3;
    findings.push(finding(
      conceptRefs.size < conceptTarget ? "FAIL" : "WARNING",
      "coverage",
      "concept_overconcentration",
      `One concept is used in ${Math.round((maxConceptUse / nodes.length) * 100)}% of assessable items.`,
    ));
  }

  // Practical Training is assessed by its stage-based mark split (analysis /
  // algorithm / flowchart), not by the general knowledge→analysis cognitive
  // balance, which is inherently application/analysis heavy for this subject.
  if (blueprint.subjectProfile !== "practical_training") {
    for (const target of blueprint.cognitiveTargets.filter((entry) => entry.marks > 0)) {
      const actualShare = markedNodeTotal ? actualMarks[target.level] / markedNodeTotal : 0;
      const delta = Math.abs(actualShare - target.share);
      if (actualShare === 0) {
        findings.push(finding(
          blueprint.documentType === "worksheet" ? "WARNING" : "FAIL",
          "cognitiveBalance",
          "cognitive_level_missing",
          `Cognitive level ${target.level} has a ${Math.round(target.share * 100)}% target but no marks.`,
        ));
      } else if (delta > 0.2) {
        findings.push(finding("FAIL", "cognitiveBalance", "cognitive_imbalance", `${target.level} is ${Math.round(actualShare * 100)}% versus a ${Math.round(target.share * 100)}% target.`));
      } else if (delta > 0.08) {
        findings.push(finding("WARNING", "cognitiveBalance", "cognitive_drift", `${target.level} is ${Math.round(actualShare * 100)}% versus a ${Math.round(target.share * 100)}% target.`));
      }
    }
  }

  const sourcePages = physicalPagesOf(groundingPack);
  const missingPages = sourcePages.filter((page) => !representedPages.has(page));
  const represented = sourcePages.filter((page) => representedPages.has(page));
  const pageCoverage: PageCoverageDiagnostic = {
    representedPages: represented,
    missingPages,
    pageCoverageRatio: sourcePages.length ? represented.length / sourcePages.length : 1,
  };
  findings.push(finding(
    missingPages.length ? "WARNING" : "PASS",
    "coverage",
    "page_coverage_diagnostic",
    missingPages.length
      ? `Page coverage is ${Math.round(pageCoverage.pageCoverageRatio * 100)}% (${missingPages.length} page(s) not represented). Diagnostic only; evidence validity remains strict.`
      : "All physical pages are represented. Page coverage remains diagnostic only.",
  ));
  return { findings, pageCoverage };
}
