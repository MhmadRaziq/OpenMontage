import { monthlyExamQualityValidatorVersion, qualityValidatorVersion } from "../compiler/promptVersions.ts";
import { resolveSubjectProfileId } from "../../assessment-style/index.ts";
import { validateAssessmentCoverage } from "./validateAssessmentCoverage.ts";
import { validateConceptualRedundancy, validateLowerOrderRecallConcentration } from "./validateConceptualRedundancy.ts";
import { validateCrossMajorDuplication } from "./validateCrossMajorDuplication.ts";
import { validateMarkDistribution } from "./validateMarkDistribution.ts";
import { validatePracticalTraining } from "./validatePracticalTraining.ts";
import { validateQuestionQuality } from "./validateQuestionQuality.ts";
import { validateVisualOpportunity } from "./validateVisualOpportunity.ts";
import { collectAssessableNodes, sortFindings } from "./normalize.ts";
import type {
  PedagogicalQualityOptions,
  PedagogicalQualityReport,
  QualityCategory,
  QualityFinding,
  QualityScore,
  QualitySeverity,
} from "./qualityTypes.ts";

const scoreCategories: QualityCategory[] = [
  "grounding", "coverage", "cognitiveBalance", "questionQuality",
  "diversity", "markingQuality", "subjectFit", "gradeFit",
];

function categoryScore(findings: QualityFinding[], category: QualityCategory): number {
  const relevant = findings.filter((entry) => entry.category === category);
  const penalty = relevant.reduce((sum, entry) => sum + (entry.severity === "FAIL" ? 35 : entry.severity === "WARNING" ? 10 : 0), 0);
  return Math.max(0, 100 - penalty);
}

function overallStatus(findings: QualityFinding[]): QualitySeverity {
  if (findings.some((entry) => entry.severity === "FAIL")) return "FAIL";
  if (findings.some((entry) => entry.severity === "WARNING")) return "WARNING";
  return "PASS";
}

function buildScore(findings: QualityFinding[]): QualityScore {
  const values = Object.fromEntries(scoreCategories.map((category) => [category, categoryScore(findings, category)])) as Omit<QualityScore, "total">;
  const total = Math.round(Object.values(values).reduce((sum, value) => sum + value, 0) / scoreCategories.length);
  return { total, ...values };
}

/**
 * Runs after the existing strict evidence validator. It never replaces or weakens
 * that validation: unsupported evidence remains a FAIL finding here as well.
 */
export function validatePedagogicalQuality(options: PedagogicalQualityOptions): PedagogicalQualityReport {
  const { response, blueprint, groundingPack, grade, subject, strictRubric = true, strictStructure = true, strictDistractors = true } = options;
  const subjectProfileId = resolveSubjectProfileId(subject) ?? subject;
  const findings: QualityFinding[] = [
    ...validateMarkDistribution(response, blueprint, strictRubric, strictStructure),
    ...validateQuestionQuality({ response, blueprint, groundingPack, subject: subjectProfileId, strictRubric, strictDistractors }),
    ...validatePracticalTraining({ response, blueprint, groundingPack }),
  ];
  const coverage = validateAssessmentCoverage({ response, blueprint, groundingPack });
  findings.push(...coverage.findings);
  findings.push(...validateConceptualRedundancy(response, groundingPack));
  findings.push(...validateLowerOrderRecallConcentration(response, grade, subject));
  if (blueprint.documentType === "monthly_exam") {
    findings.push(...validateCrossMajorDuplication(response, groundingPack));
  }
  findings.push(...validateVisualOpportunity(response, groundingPack, blueprint));
  const totalMarks = response.sections.reduce((sum, section) => sum + (section.marks ?? 0), 0);
  return {
    validatorVersion: blueprint.documentType === "monthly_exam" ? monthlyExamQualityValidatorVersion : qualityValidatorVersion,
    status: overallStatus(findings),
    findings: sortFindings(findings),
    pageCoverage: coverage.pageCoverage,
    qualityScore: buildScore(findings),
    counts: {
      sections: response.sections.length,
      assessableItems: collectAssessableNodes(response).length,
      totalMarks,
    },
  };
}
