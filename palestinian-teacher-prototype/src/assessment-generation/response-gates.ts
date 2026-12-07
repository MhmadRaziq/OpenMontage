import type { AssessmentBlueprint } from "../assessment-style/index.ts";
import { buildEvidenceCatalog, lessonIdsOf, type GroundingSet } from "./evidence-refs.ts";
import type { CompiledAssessmentPrompt } from "./compiler/compilerTypes.ts";
import { collectAssessableNodes } from "./validators/normalize.ts";
import type { GeneratedAssessmentResponse, PedagogicalQualityReport, QualityFinding } from "./validators/qualityTypes.ts";
import { validatePedagogicalQuality } from "./validators/validatePedagogicalQuality.ts";
import { validateQuestionQuality } from "./validators/validateQuestionQuality.ts";
import { validateVisualReferences } from "./visual-refs.ts";

export const assessmentValidationGateVersion = "assessment-validation-gates-v2.1" as const;

export type ResponseSchemaValidation = { ok: boolean; errors: string[] };

type SchemaObject = Record<string, unknown>;

function isRecord(value: unknown): value is SchemaObject {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function matchesType(value: unknown, type: unknown): boolean {
  if (type === "object") return isRecord(value);
  if (type === "array") return Array.isArray(value);
  if (type === "integer") return Number.isInteger(value);
  if (type === "number") return typeof value === "number" && Number.isFinite(value);
  if (type === "string") return typeof value === "string";
  if (type === "boolean") return typeof value === "boolean";
  if (type === "null") return value === null;
  if (Array.isArray(type)) return type.some((entry) => matchesType(value, entry));
  return true;
}

/**
 * Validates the JSON Schema subset emitted by the prompt compiler. It is local,
 * deterministic and deliberately independent of any provider SDK.
 */
export function validateResponseSchema(value: unknown, rawSchema: SchemaObject): ResponseSchemaValidation {
  const errors: string[] = [];
  const walk = (node: unknown, schema: SchemaObject, path: string, target: string[]): void => {
    if (Array.isArray(schema.anyOf)) {
      const branchErrors = schema.anyOf.map((branch, index) => {
        const result: string[] = [];
        if (isRecord(branch)) walk(node, branch, `${path}.anyOf[${index}]`, result);
        else result.push(`${path}.anyOf[${index}]: schema node must be an object`);
        return result;
      });
      if (!branchErrors.some((result) => result.length === 0)) {
        target.push(`${path}: no anyOf branch matched`);
        for (const result of branchErrors) target.push(...result);
      }
    }
    if (schema.type !== undefined && !matchesType(node, schema.type)) {
      target.push(`${path}: expected ${JSON.stringify(schema.type)}`);
      return;
    }
    if (schema.enum !== undefined && Array.isArray(schema.enum) && !schema.enum.some((entry) => entry === node)) {
      target.push(`${path}: value is outside enum`);
    }
    if (typeof node === "string" && typeof schema.minLength === "number" && node.length < schema.minLength)
      target.push(`${path}: shorter than minLength`);
    if (typeof node === "number" && typeof schema.minimum === "number" && node < schema.minimum)
      target.push(`${path}: below minimum`);
    if (Array.isArray(node)) {
      if (typeof schema.minItems === "number" && node.length < schema.minItems) target.push(`${path}: fewer than minItems`);
      if (typeof schema.maxItems === "number" && node.length > schema.maxItems) target.push(`${path}: more than maxItems`);
      if (isRecord(schema.items)) node.forEach((entry, index) => walk(entry, schema.items as SchemaObject, `${path}[${index}]`, target));
    }
    if (isRecord(node)) {
      const properties = isRecord(schema.properties) ? schema.properties : {};
      if (Array.isArray(schema.required)) {
        for (const key of schema.required) {
          if (typeof key === "string" && !Object.hasOwn(node, key)) target.push(`${path}.${key}: required`);
        }
      }
      for (const [key, child] of Object.entries(node)) {
        const propertySchema = properties[key];
        if (!propertySchema) {
          if (schema.additionalProperties === false) target.push(`${path}.${key}: additional property`);
          continue;
        }
        if (isRecord(propertySchema)) walk(child, propertySchema, `${path}.${key}`, target);
      }
    }
  };
  walk(value, rawSchema, "$", errors);
  return { ok: errors.length === 0, errors };
}

export type AssessmentGateInput = {
  response: unknown;
  compiledPrompt: CompiledAssessmentPrompt;
  blueprint: AssessmentBlueprint;
  groundingPack: GroundingSet;
  grade: number;
  subject: string;
  requestedMarks: number;
  requestedDuration: number;
  requestedQuestionCount?: number;
};

export type AssessmentGateResult = {
  status: "PASS" | "WARNING" | "FAIL";
  stage: "schema" | "evidence" | "quality" | "document" | "complete";
  schema: ResponseSchemaValidation;
  evidenceFindings: QualityFinding[];
  report?: PedagogicalQualityReport;
  documentErrors: string[];
  documentWarnings: string[];
  findings: QualityFinding[];
};

function documentChecks(input: AssessmentGateInput, response: GeneratedAssessmentResponse) {
  const errors: string[] = [];
  const warnings: string[] = [];
  const metadata = response.metadata;
  if (metadata?.documentType !== input.blueprint.documentType) errors.push("metadata.documentType mismatch");
  if (metadata?.totalMarks !== input.requestedMarks) errors.push("metadata.totalMarks mismatch");
  if (metadata?.durationMinutes !== input.requestedDuration) errors.push("metadata.durationMinutes mismatch");
  const groundedLessonIds = lessonIdsOf(input.groundingPack);
  if (!groundedLessonIds.every((lessonId) => metadata?.sourceLessonIds?.includes(lessonId)))
    errors.push("metadata.sourceLessonIds omits a grounded lesson");
  if (response.sections.length !== input.blueprint.sections.length) errors.push("section count mismatch");
  const seenIds = new Set<string>();
  response.sections.forEach((section, index) => {
    if (seenIds.has(section.id)) errors.push(`duplicate section id at ${index}`);
    seenIds.add(section.id);
    const expected = input.blueprint.sections[index];
    if (expected && section.id !== expected.id) errors.push(`sections[${index}].id mismatch`);
    if (!section.title?.trim()) errors.push(`sections[${index}].title missing`);
    if (!section.purpose?.trim()) warnings.push(`sections[${index}].purpose missing; using the blueprint activity purpose.`);
    if (expected && section.marks !== expected.marks) errors.push(`sections[${index}].marks mismatch`);
  });
  const sectionMarks = response.sections.reduce((sum, section) => sum + (section.marks ?? 0), 0);
  if (sectionMarks !== input.requestedMarks) errors.push("section marks do not reconcile to requested marks");
  const nodes = collectAssessableNodes(response);
  if (!nodes.length) errors.push("no assessable items returned");
  // Practical monthly requests count main scenarios, while each scenario still
  // has three independently validated/marked assessable parts.
  const requestedCount=input.blueprint.subjectProfile==='practical_training'&&input.blueprint.documentType==='monthly_exam'
    ?response.sections.reduce((n,s)=>n+(s.questions?.length??0),0)+(response.questions?.length??0):nodes.length;
  if (input.requestedQuestionCount && requestedCount !== input.requestedQuestionCount)
    warnings.push(`Returned ${requestedCount} assessable items; teacher requested ${input.requestedQuestionCount}.`);
  const catalog = buildEvidenceCatalog(input.groundingPack);
  for (const node of nodes) {
    if (!node.evidenceRefs.length) errors.push(`${node.path}: missing evidenceRefs`);
    for (const ref of node.evidenceRefs) {
      if (!catalog.has(ref)) errors.push(`${node.path}: unsupported evidence ref ${ref}`);
    }
  }
  return { errors, warnings };
}

/**
 * Ordered gates: structured response -> schema -> strict evidence -> pedagogical
 * quality -> marks/document. A WARNING never blocks; any FAIL blocks before persistence.
 */
export function runAssessmentValidationGates(input: AssessmentGateInput): AssessmentGateResult {
  const schema = validateResponseSchema(input.response, input.compiledPrompt.responseSchema);
  if (!schema.ok) {
    return { status: "FAIL", stage: "schema", schema, evidenceFindings: [], documentErrors: [], documentWarnings: [], findings: [] };
  }
  const response = input.response as GeneratedAssessmentResponse;
  const evidenceFindings = [
    ...validateQuestionQuality({
      response,
      blueprint: input.blueprint,
      groundingPack: input.groundingPack,
      subject: input.subject,
      strictRubric: true,
      strictDistractors: true,
    }).filter((entry) => entry.severity === "FAIL" && entry.category === "grounding"),
    ...validateVisualReferences(response, input.groundingPack),
  ];
  if (evidenceFindings.length) {
    return { status: "FAIL", stage: "evidence", schema, evidenceFindings, documentErrors: [], documentWarnings: [], findings: evidenceFindings };
  }
  const report = validatePedagogicalQuality({
    response,
    blueprint: input.blueprint,
    groundingPack: input.groundingPack,
    grade: input.grade,
    subject: input.subject,
    strictRubric: true,
    strictStructure: true,
    strictDistractors: true,
  });
  if (report.status === "FAIL") {
    return { status: "FAIL", stage: "quality", schema, evidenceFindings, report, documentErrors: [], documentWarnings: [], findings: report.findings };
  }
  const document = documentChecks(input, response);
  if (document.errors.length) {
    return { status: "FAIL", stage: "document", schema, evidenceFindings, report, documentErrors: document.errors, documentWarnings: document.warnings, findings: report.findings };
  }
  return {
    status: report.status,
    stage: "complete",
    schema,
    evidenceFindings,
    report,
    documentErrors: [],
    documentWarnings: document.warnings,
    findings: report.findings,
  };
}
