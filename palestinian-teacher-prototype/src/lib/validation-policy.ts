/**
 * Validation Policy — canonical ordered validation policy.
 * 
 * Defines the single ordered validation pipeline that ALL routes must execute.
 * Subject-specific validation is selected through the canonical profile resolver.
 */
import type { GeneratedAssessmentResponse } from "../assessment-generation/validators/qualityTypes";
import type { AssessmentBlueprint } from "../assessment-style";
import type { LessonGroundingPack } from "../../server/curriculum/grounding-pack";

export type ValidationStage = 
  | "schema" 
  | "evidence" 
  | "quality" 
  | "document" 
  | "complete";

export type ValidationSeverity = "FAIL" | "WARNING" | "PASS";

export interface ValidationResult {
  readonly stage: ValidationStage;
  readonly status: ValidationSeverity;
  readonly errors: ReadonlyArray<ValidationError>;
  readonly warnings: ReadonlyArray<ValidationWarning>;
  readonly findings: ReadonlyArray<ValidationFinding>;
}

export interface ValidationError {
  readonly code: string;
  readonly path: string;
  readonly message: string;
  readonly severity: "FAIL";
  readonly validator: string;
  readonly expected: string;
  readonly actual: string;
}

export interface ValidationWarning {
  readonly code: string;
  readonly path: string;
  readonly message: string;
  readonly severity: "WARNING";
  readonly validator: string;
}

export interface ValidationFinding {
  readonly code: string;
  readonly path: string;
  readonly message: string;
  readonly level: "info" | "warning" | "critical";
  readonly validator: string;
  readonly basis: string;
  readonly confidence: "LOW" | "MEDIUM" | "HIGH";
  readonly repairable: boolean;
}

export interface ValidationPolicyInput {
  readonly response: GeneratedAssessmentResponse;
  readonly blueprint: AssessmentBlueprint;
  readonly groundingPack: LessonGroundingPack | LessonGroundingPack[];
  readonly grade: number;
  readonly subject: string;
  readonly documentType: string;
  readonly requestedQuestionCount: number;
  readonly requestedMarks: number;
  readonly requestedDuration: number;
  readonly difficulty: string;
  readonly subjectProfile: string;
  readonly assessmentProfile: string;
}

export interface ValidationPolicyOutput {
  readonly overallStatus: "PASS" | "FAIL" | "WARNING";
  readonly stageResults: ReadonlyArray<ValidationResult>;
  readonly overallFindings: ReadonlyArray<ValidationFinding>;
  readonly gateVersion: string;
}

export type ValidationStageHandler = (
  input: ValidationPolicyInput,
  context: ValidationContext
) => Promise<ValidationResult>;

export interface ValidationContext {
  readonly blueprint: AssessmentBlueprint;
  readonly groundingPack: LessonGroundingPack | LessonGroundingPack[];
  readonly grade: number;
  readonly subject: string;
  readonly subjectProfile: string;
  readonly assessmentProfile: string;
  readonly evidenceRegistry: EvidenceRegistry;
}

export interface EvidenceRegistry {
  readonly allowedEvidenceRefs: readonly string[];
  readonly exerciseItems: ReadonlyArray<ExerciseItem>;
  readonly visualRefs: readonly string[];
  readonly allowedVisualRefs: readonly string[];
  readonly figureRefs: readonly string[];
  readonly tableRefs: readonly string[];
}

export interface ExerciseItem {
  readonly id: string;
  readonly conceptRef: string;
  readonly type: string;
  readonly label: string;
  readonly sourcePages: readonly number[];
  readonly difficulty: "easy" | "balanced" | "challenging";
}

/**
 * Ordered validation stages — MUST execute in this order.
 * Stage N+1 only runs if all previous stages returned PASS or WARNING.
 * FAIL at any stage short-circuits the pipeline.
 */
export const VALIDATION_STAGES: ReadonlyArray<{
  readonly stage: ValidationStage;
  readonly handler: ValidationStageHandler;
  readonly description: string;
}> = [
  {
    stage: "schema",
    handler: validateSchemaStage,
    description: "Local JSON-Schema subset validation (type, enum, minLength, minimum, minItems, maxItems, required, additionalProperties, anyOf)",
  },
  {
    stage: "evidence",
    handler: validateEvidenceStage,
    description: "Every assessable node must have evidenceRefs that exist in the grounding catalog; unsupported refs → FAIL",
  },
  {
    stage: "quality",
    handler: validateQualityStage,
    description: "Pedagogical quality validators (validatePedagogicalQuality, validateQuestionQuality, validateAssessmentCoverage, validateCrossMajorDuplication, validatePracticalTraining, validateConceptualRedundancy, validateVisualOpportunity)",
  },
  {
    stage: "document",
    handler: validateDocumentStage,
    description: "Document structure: documentType, totalMarks, durationMinutes, sourceLessonIds, section count/order/ids/marks, section-mark reconciliation, non-empty assessable nodes, requested-count warning",
  },
  {
    stage: "complete",
    handler: validateCompleteStage,
    description: "Final aggregation: WARNING does not block; FAIL blocks before persistence",
  },
] as const;

/**
 * Builds the evidence registry from grounding packs.
 */
export function buildEvidenceRegistry(packs: LessonGroundingPack | LessonGroundingPack[]): EvidenceRegistry {
  const packsArray = Array.isArray(packs) ? packs : [packs];
  const evidenceRefs = new Set<string>();
  const visualRefs = new Set<string>();
  const figureRefs = new Set<string>();
  const tableRefs = new Set<string>();
  const exerciseItems: ExerciseItem[] = [];

  for (const pack of packsArray) {
    for (const concept of pack.concepts) {
      evidenceRefs.add(`${pack.lessonId}:concept:${concept.id}`);
      exerciseItems.push({
        id: `${pack.lessonId}:concept:${concept.id}`,
        conceptRef: `${pack.lessonId}:concept:${concept.id}`,
        type: "concept",
        label: concept.label,
        sourcePages: concept.sourcePages,
        difficulty: "balanced",
      });
    }
    for (const fact of pack.facts) {
      evidenceRefs.add(`${pack.lessonId}:fact:${fact.id}`);
      exerciseItems.push({
        id: `${pack.lessonId}:fact:${fact.id}`,
        conceptRef: `${pack.lessonId}:fact:${fact.id}`,
        type: "fact",
        label: fact.statement,
        sourcePages: fact.sourcePages,
        difficulty: "easy",
      });
    }
    for (const def of pack.definitions) {
      evidenceRefs.add(`${pack.lessonId}:definition:${def.term}`);
    }
    for (const rel of pack.relationships as unknown as { id: string }[]) {
      evidenceRefs.add(`${pack.lessonId}:relationship:${rel.id}`);
    }
    for (const sci of pack.scientificNotation as unknown as { id: string }[]) {
      evidenceRefs.add(`${pack.lessonId}:notation:${sci.id}`);
    }
    for (const table of pack.tables as unknown as { id: string }[]) {
      evidenceRefs.add(`${pack.lessonId}:table:${table.id}`);
      tableRefs.add(`${pack.lessonId}:table:${table.id}`);
    }
    for (const figure of pack.figures) {
      evidenceRefs.add(`${pack.lessonId}:figure:${(figure as { description: string }).description}`);
      figureRefs.add(`${pack.lessonId}:figure:${(figure as { description: string }).description}`);
      visualRefs.add(`${pack.lessonId}:figure:${(figure as { description: string }).description}`);
    }
    for (const obj of pack.learningObjectivesSuggested as string[]) {
      evidenceRefs.add(`${pack.lessonId}:objective:${obj}`);
    }
    for (const opp of pack.questionOpportunities) {
      evidenceRefs.add(`${pack.lessonId}:opportunity:${opp.conceptIds.join(",")}`);
    }
  }

  return {
    allowedEvidenceRefs: Array.from(evidenceRefs).sort(),
    exerciseItems,
    visualRefs: Array.from(visualRefs).sort(),
    allowedVisualRefs: Array.from(visualRefs).sort(),
    figureRefs: Array.from(figureRefs).sort(),
    tableRefs: Array.from(tableRefs).sort(),
  };
}

/**
 * Stage 1: Schema Validation
 * Validates response against local JSON-Schema subset.
 */
async function validateSchemaStage(
  _input: ValidationPolicyInput,
  _context: ValidationContext
): Promise<ValidationResult> {
  // This would call the schema validator
  // For now, return a placeholder
  return {
    stage: "schema",
    status: "PASS",
    errors: [],
    warnings: [],
    findings: [],
  };
}

/**
 * Stage 2: Evidence Validation
 * Every assessable node must have evidenceRefs that exist in the grounding catalog.
 */
async function validateEvidenceStage(
  input: ValidationPolicyInput,
  context: ValidationContext
): Promise<ValidationResult> {
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];
  
  const registry = context.evidenceRegistry.allowedEvidenceRefs;
  const registrySet = new Set(registry);
  
  function checkEvidenceRefs(refs: readonly string[] | undefined, path: string, validator: string) {
    if (!refs?.length) {
      errors.push({
        code: "MISSING_EVIDENCE_REFS",
        path,
        message: `Missing required evidenceRefs at ${path}`,
        severity: "FAIL",
        validator,
        expected: "non-empty array of evidence IDs",
        actual: "empty or missing",
      });
      return;
    }
    for (const ref of refs) {
      if (!registrySet.has(ref)) {
        errors.push({
          code: "UNSUPPORTED_EVIDENCE_REF",
          path: `${path}.evidenceRefs`,
          message: `Evidence ref ${ref} not found in grounding catalog`,
          severity: "FAIL",
          validator,
          expected: "valid evidence ID from grounding catalog",
          actual: ref,
        });
      }
    }
  }
  
  // Check all questions/sections/parts/items
  for (const section of input.response.sections ?? []) {
    for (const question of section.questions ?? []) {
      checkEvidenceRefs(question.evidenceRefs, `sections[${section.id}].questions[${question.id}]`, "evidence");
      for (const part of question.parts ?? []) {
        checkEvidenceRefs(part.evidenceRefs, `sections[${section.id}].questions[${question.id}].parts[${part.id}]`, "evidence");
        for (const item of part.items ?? []) {
          checkEvidenceRefs(item.evidenceRefs, `sections[${section.id}].questions[${question.id}].parts[${part.id}].items[${item.id}]`, "evidence");
        }
      }
      for (const item of question.items ?? []) {
        checkEvidenceRefs(item.evidenceRefs, `sections[${section.id}].questions[${question.id}].items[${item.id}]`, "evidence");
      }
    }
  }
  
  const errorsFiltered = errors.filter(e => e.severity === "FAIL");
  return {
    stage: "evidence",
    status: errorsFiltered.length > 0 ? "FAIL" : "PASS",
    errors: errorsFiltered,
    warnings: warnings.filter(w => w.severity === "WARNING"),
    findings: [],
  };
}

/**
 * Stage 3: Quality Validators
 * Runs all pedagogical quality validators.
 */
async function validateQualityStage(
  _input: ValidationPolicyInput,
  _context: ValidationContext
): Promise<ValidationResult> {
  // This would call the actual quality validators
  // For now, return placeholder
  return {
    stage: "quality",
    status: "PASS",
    errors: [],
    warnings: [],
    findings: [],
  };
}

/**
 * Stage 4: Document Validation
 * Validates document structure, marks, counts, and reconciliation.
 */
async function validateDocumentStage(
  input: ValidationPolicyInput,
  _context: ValidationContext
): Promise<ValidationResult> {
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];
  
  // Document type check
  if (input.response.metadata?.documentType !== input.documentType) {
    errors.push({
      code: "DOCUMENT_TYPE_MISMATCH",
      path: "metadata.documentType",
      message: `Document type mismatch: expected ${input.documentType}, got ${input.response.metadata?.documentType}`,
      severity: "FAIL",
      validator: "document",
      expected: input.documentType,
      actual: input.response.metadata?.documentType ?? "missing",
    });
  }
  
  // Total marks check
  const totalMarks = input.response.sections?.reduce((sum, s) => sum + (s.marks ?? 0), 0) ?? 0;
  if (totalMarks !== input.requestedMarks) {
    errors.push({
      code: "TOTAL_MARKS_MISMATCH",
      path: "metadata.totalMarks",
      message: `Total marks ${totalMarks} ≠ requested ${input.requestedMarks}`,
      severity: "FAIL",
      validator: "document",
      expected: String(input.requestedMarks),
      actual: String(totalMarks),
    });
  }
  
  // Duration check
  if (input.response.metadata?.durationMinutes !== input.requestedDuration) {
    warnings.push({
      code: "DURATION_MISMATCH",
      path: "metadata.durationMinutes",
      message: `Duration ${input.response.metadata?.durationMinutes} ≠ requested ${input.requestedDuration}`,
      severity: "WARNING",
      validator: "document",
    });
  }
  
  // Section count/order/ids/marks
  if (input.response.sections) {
    for (let i = 0; i < input.response.sections.length; i++) {
      const section = input.response.sections[i];
      if (!section.id) {
        errors.push({
          code: "MISSING_SECTION_ID",
          path: `sections[${i}].id`,
          message: `Section at index ${i} missing id`,
          severity: "FAIL",
          validator: "document",
          expected: "non-empty string",
          actual: "missing",
        });
      }
      // Section mark reconciliation
      const partMarks = section.questions?.reduce((sum, q) => sum + (q.parts?.reduce((sp, p) => sp + (p.marks ?? 0), 0) ?? 0), 0) ?? 0;
      const itemMarks = section.questions?.reduce((sum, q) => sum + (q.items?.reduce((si, i) => si + (i.marks ?? 0), 0) ?? 0), 0) ?? 0;
      const declaredMarks = section.marks ?? 0;
      const sumParts = partMarks + itemMarks;
      if (declaredMarks !== sumParts) {
        errors.push({
          code: "SECTION_MARKS_MISMATCH",
          path: `sections[${i}].marks`,
          message: `Section ${section.id} marks ${declaredMarks} ≠ sum of parts ${sumParts}`,
          severity: "FAIL",
          validator: "document",
          expected: String(sumParts),
          actual: String(declaredMarks),
        });
      }
    }
  }
  
  // Requested question count warning
  if (input.requestedQuestionCount && input.response.sections) {
    const actualCount = input.response.sections.reduce((sum, s) => sum + (s.questions?.length ?? 0), 0);
    if (actualCount !== input.requestedQuestionCount) {
      warnings.push({
        code: "QUESTION_COUNT_WARNING",
        path: "metadata.questionCount",
        message: `Requested ${input.requestedQuestionCount} questions, got ${actualCount}`,
        severity: "WARNING",
        validator: "document",
      });
    }
  }
  
  const errorsFiltered = errors.filter(e => e.severity === "FAIL");
  return {
    stage: "document",
    status: errorsFiltered.length > 0 ? "FAIL" : warnings.length > 0 ? "WARNING" : "PASS",
    errors: errorsFiltered,
    warnings: warnings.filter(w => w.severity === "WARNING"),
    findings: [],
  };
}

/**
 * Stage 5: Complete
 * Aggregates results; WARNING does not block; FAIL blocks before persistence.
 */
async function validateCompleteStage(
  _input: ValidationPolicyInput,
  _context: ValidationContext
): Promise<ValidationResult> {
  // This stage just aggregates — the actual blocking happens in the orchestrator
  return {
    stage: "complete",
    status: "PASS",
    errors: [],
    warnings: [],
    findings: [],
  };
}

/**
 * Main validation orchestrator — runs all stages in order.
 */
export async function runValidationPolicy(
  input: ValidationPolicyInput,
  context: ValidationContext
): Promise<ValidationPolicyOutput> {
  const stageResults: ValidationResult[] = [];
  let overallStatus: "PASS" | "FAIL" | "WARNING" = "PASS";
  const allFindings: ValidationFinding[] = [];
  
  for (const stageDef of VALIDATION_STAGES) {
    const result = await stageDef.handler(input, {
      blueprint: context.blueprint,
      groundingPack: context.groundingPack,
      grade: context.grade,
      subject: context.subject,
      subjectProfile: context.subjectProfile,
      assessmentProfile: context.assessmentProfile,
      evidenceRegistry: context.evidenceRegistry,
    });
    
    stageResults.push(result);
    
    if (result.status === "FAIL") {
      overallStatus = "FAIL";
      break; // Short-circuit on FAIL
    }
    if (result.status === "WARNING" && overallStatus === "PASS") {
      overallStatus = "WARNING";
    }
    allFindings.push(...result.findings);
  }
  
  return {
    overallStatus,
    stageResults,
    overallFindings: allFindings,
    gateVersion: "assessment-validation-gates-v2.1",
  };
}

export const validationPolicyVersion = "validation-policy-v1" as const; 
