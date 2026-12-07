import type { AssessmentBlueprint, DocumentTypeId } from "../assessment-style/index.ts";

/**
 * Deterministic output-capacity budget for structured assessment generation.
 *
 * It never inspects generated content or calls a provider: the ceiling is derived
 * only from the compiled request shape (document type, blueprint complexity,
 * requested question/item count, nested subparts, rubric/answer obligations and
 * response-schema size). The hard ceiling matches the repository's existing
 * structured-generation limit of 16,000 output tokens.
 */
export const assessmentOutputBudgetVersion = "assessment-output-budget-v1" as const;
export const minimumAssessmentOutputTokens = 6000;
export const maximumAssessmentOutputTokens = 16_000;

export type AssessmentOutputBudgetInput = {
  documentType: DocumentTypeId;
  blueprint: AssessmentBlueprint;
  responseSchema: Record<string, unknown>;
  requestedQuestionCount?: number;
};

export type AssessmentOutputBudget = {
  version: typeof assessmentOutputBudgetVersion;
  documentType: DocumentTypeId;
  outputLimit: number;
  computedTokens: number;
  minimumTokens: number;
  maximumTokens: number;
  factors: {
    documentTypeBase: number;
    sectionCount: number;
    sectionTokens: number;
    questionCount: number;
    questionTokens: number;
    nestedPartSlots: number;
    nestedPartTokens: number;
    rubricTokens: number;
    extendedAnswerCount: number;
    extendedAnswerTokens: number;
    schemaObjectNodes: number;
    schemaCharacters: number;
    schemaTokens: number;
  };
};

const documentTypeBaseTokens: Record<DocumentTypeId, number> = {
  worksheet: 2800,
  quiz: 2600,
  monthly_exam: 3200,
  midterm_exam: 3600,
  final_exam: 4000,
};

const sectionTokens = 250;
const questionTokens = 180;
const nestedPartTokens = 250;
const rubricPointTokens = 30;
const extendedAnswerTokens = 100;
const schemaObjectTokens = 25;
const schemaCharacterDivisor = 300;
const outputRounding = 100;

const extendedAnswerTypes = new Set([
  "explanation", "comparison", "short_answer", "problem", "essay", "performance_task",
]);

function schemaObjectNodeCount(value: unknown, seen = new Set<unknown>()): number {
  if (!value || typeof value !== "object" || seen.has(value)) return 0;
  seen.add(value);
  const node = value as Record<string, unknown>;
  const isObject = node.type === "object" || (Array.isArray(node.type) && node.type.includes("object"));
  let count = isObject ? 1 : 0;
  if (node.properties && typeof node.properties === "object") {
    for (const child of Object.values(node.properties as Record<string, unknown>)) count += schemaObjectNodeCount(child, seen);
  }
  if (Array.isArray(node.items)) node.items.forEach((child) => { count += schemaObjectNodeCount(child, seen); });
  else if (node.items) count += schemaObjectNodeCount(node.items, seen);
  for (const keyword of ["anyOf", "oneOf", "allOf"] as const) {
    const branches = node[keyword];
    if (Array.isArray(branches)) branches.forEach((child) => { count += schemaObjectNodeCount(child, seen); });
  }
  return count;
}

function positiveCount(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function calculateAssessmentOutputBudget(input: AssessmentOutputBudgetInput): AssessmentOutputBudget {
  const { documentType, blueprint, responseSchema, requestedQuestionCount } = input;
  const sectionCount = blueprint.sections.length;
  const nestedPartSlots = blueprint.sections.filter((section) => section.subpartsAllowed).length * 2;
  const questionCount = Math.max(
    positiveCount(requestedQuestionCount),
    blueprint.questionTypeTargets.length,
    Math.ceil(positiveCount(blueprint.totalMarks) / 2),
  );
  const extendedAnswerCount = blueprint.questionTypeTargets.filter((target) => extendedAnswerTypes.has(target.type)).length;
  const schemaCharacters = JSON.stringify(responseSchema).length;
  const schemaObjectNodes = schemaObjectNodeCount(responseSchema);
  const documentTypeBase = documentTypeBaseTokens[documentType];
  if (!Number.isSafeInteger(documentTypeBase)) throw new Error(`Unsupported assessment document type: ${String(documentType)}`);

  const factors = {
    documentTypeBase,
    sectionCount,
    sectionTokens: sectionCount * sectionTokens,
    questionCount,
    questionTokens: questionCount * questionTokens,
    nestedPartSlots,
    nestedPartTokens: nestedPartSlots * nestedPartTokens,
    rubricTokens: positiveCount(blueprint.totalMarks) * rubricPointTokens,
    extendedAnswerCount,
    extendedAnswerTokens: extendedAnswerCount * extendedAnswerTokens,
    schemaObjectNodes,
    schemaCharacters,
    schemaTokens: schemaObjectNodes * schemaObjectTokens + Math.ceil(schemaCharacters / schemaCharacterDivisor),
  };
  const computedTokens = factors.documentTypeBase + factors.sectionTokens + factors.questionTokens +
    factors.nestedPartTokens + factors.rubricTokens + factors.extendedAnswerTokens + factors.schemaTokens;
  const rounded = Math.ceil(computedTokens / outputRounding) * outputRounding;
  const outputLimit = Math.min(maximumAssessmentOutputTokens, Math.max(minimumAssessmentOutputTokens, rounded));
  return {
    version: assessmentOutputBudgetVersion,
    documentType,
    outputLimit,
    computedTokens,
    minimumTokens: minimumAssessmentOutputTokens,
    maximumTokens: maximumAssessmentOutputTokens,
    factors,
  };
}
