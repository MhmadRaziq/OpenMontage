import {
  resolveSubjectProfileId,
  type AssessmentBlueprint,
} from "../../src/assessment-style/index.ts";
import { GenerationError, resolveLiveDocumentType } from "../../src/lib/generation-contract.ts";
import { isSchoolAssessment } from "../../src/assessment-style/school-assessments.ts";
import {
  planTeacherWorksheetGeneration,
  type GroundingPackLookup,
  type LiveRouteDryRun,
  type StructuredGenerationRequest,
  type TeacherWorksheetRequest,
} from "../../src/assessment-generation/live-route.ts";
import {
  planMonthlyExamLiveRoute,
  type MonthlyExamGroundingPackLookup,
  type MonthlyExamLiveRouteDryRun,
  type MonthlyExamReadinessLookup,
  type TeacherMonthlyExamRequest,
} from "../../src/assessment-generation/monthly-exam-dry-run.ts";
import { runAssessmentValidationGates, type AssessmentGateResult } from "../../src/assessment-generation/response-gates.ts";
import type { CompiledAssessmentPrompt, GroundingPack as CompilerGroundingPack } from "../../src/assessment-generation/compiler/compilerTypes.ts";
import type { GeneratedAssessmentResponse } from "../../src/assessment-generation/validators/qualityTypes.ts";
import type { ResponsesCall } from "../openai-responses.ts";
import { validatePack, type LessonGroundingPack } from "./grounding-pack.ts";
import { textbookRepository } from "./textbook.ts";
import type { Grounding } from "./visual-pilot.ts";

const pilotAssignmentId = "official-375efc827963afb6f9";

/**
 * Server-only monthly canary. Missing, "false" and "0" are OFF; only "true"
 * and "1" enable it. The value is read from server environment at startup,
 * never from `import.meta.env`, and is never exposed to the browser bundle.
 */
export function parseMonthlyExamLiveGenerationFlag(value: string | undefined): boolean {
  const normalized = value?.trim().toLowerCase();
  return normalized === "true" || normalized === "1";
}

export function monthlyExamLiveGenerationEnabledFromEnv(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return parseMonthlyExamLiveGenerationFlag(env.ALLOW_MONTHLY_EXAM_LIVE_GENERATION);
}

export const monthlyExamLiveGenerationEnabled = monthlyExamLiveGenerationEnabledFromEnv();

export function monthlyExamLiveGenerationBlocked(
  task: string,
  enabled = monthlyExamLiveGenerationEnabled,
): boolean {
  return task === "monthly_exam" && !enabled;
}

export function monthlyExamDocumentGenerationBlocked(
  documentType: string | undefined,
  enabled = monthlyExamLiveGenerationEnabled,
): boolean {
  return documentType === "monthly_exam" && !enabled;
}

export function assertMonthlyExamLiveRouteAllowed(
  scope: Grounding,
  enabled = monthlyExamLiveGenerationEnabled,
): void {
  const documentType = monthlyExamDocumentFromScope(scope);
  if (monthlyExamDocumentGenerationBlocked(documentType, enabled))
    throw new GenerationError("monthly_exam_disabled");
}

export function compilerPackFromLessonPack(pack: LessonGroundingPack): CompilerGroundingPack {
  return {
    packKey: pack.key,
    lessonId: pack.lessonId,
    lessonTitle: pack.lessonTitle,
    unitId: pack.unitId,
    physicalPages: [...pack.physicalPages],
    printedPages: [...(pack.printedPages ?? [])],
    concepts: pack.concepts.map((entry) => ({ ...entry, sourcePages: [...entry.sourcePages] })),
    facts: pack.facts.map((entry) => ({ ...entry, sourcePages: [...entry.sourcePages] })),
    definitions: pack.definitions.map((entry) => ({ ...entry, sourcePages: [...entry.sourcePages] })),
    relationships: pack.relationships.map((entry) => ({ ...entry, sourcePages: [...entry.sourcePages] })),
    scientificNotation: pack.scientificNotation.map((entry) => ({ ...entry, sourcePages: [...entry.sourcePages] })),
    tables: pack.tables.map((entry) => ({ ...entry, sourcePages: [...entry.sourcePages] })),
    figures: pack.figures.map((entry) => ({ ...entry, sourcePages: [...entry.sourcePages] })),
    learningObjectivesSuggested: [...pack.learningObjectivesSuggested],
    questionOpportunities: pack.questionOpportunities.map((entry) => ({
      conceptIds: [...entry.conceptIds], suggestedType: entry.suggestedType, sourcePages: [...entry.sourcePages],
    })),
  };
}

export function teacherWorksheetRequestFromScope(scope: Grounding): TeacherWorksheetRequest {
  const selection = scope.context.input.selection;
  return {
    task: "worksheet",
    selection: {
      ...(selection.gradeId ? { gradeId: selection.gradeId } : {}),
      ...(selection.subjectId ? { subjectId: selection.subjectId } : {}),
      ...(selection.semesterId !== undefined ? { semester: Number(selection.semesterId) } : {}),
      assignmentId: scope.provenance.assignmentId,
      ...(selection.unitId ? { unitId: selection.unitId } : {}),
      lessonId: scope.context.config.lessonIds[0] ?? selection.lessonId,
    },
    config: structuredClone(scope.context.config),
    visualActivitiesEnabled: !/بدون\s*(?:نشاط\s*)?(?:بصري|صور|رسوم|رسم)|no[\s-]?visual/iu.test(scope.context.config.approach ?? ""),
  };
}

/** Explicit documentType wins; a bare `exam` task is never treated as a monthly exam. */
export function monthlyExamDocumentFromScope(scope: Grounding): import("../../src/lib/generation-contract.ts").LiveDocumentType | undefined {
  const explicit = resolveLiveDocumentType(scope.context?.input);
  if (explicit) return explicit;
  // Injected test scaffolding may omit context.input; a legacy worksheet task
  // remains worksheet-compatible without ever inferring a monthly exam.
  return scope.context?.task === "worksheet" ? "worksheet" : undefined;
}

export function monthlyExamRequestFromScope(scope: Grounding): TeacherMonthlyExamRequest {
  const input = scope.context?.input;
  const selection = input?.selection ?? {};
  const documentType = isSchoolAssessment(input?.documentType) ? input!.documentType : "monthly_exam";
  return {
    task: "exam",
    documentType,
    selection: {
      ...(selection.gradeId ? { gradeId: selection.gradeId } : {}),
      ...(selection.subjectId ? { subjectId: selection.subjectId } : {}),
      ...(selection.semesterId !== undefined ? { semester: Number(selection.semesterId) } : {}),
      assignmentId: scope.provenance.assignmentId,
      ...(selection.unitId ? { unitId: selection.unitId } : {}),
      lessonId: scope.context.config.lessonIds[0] ?? selection.lessonId,
    },
    config: structuredClone(scope.context.config),
    visualActivitiesEnabled: !/بدون\s*(?:نشاط\s*)?(?:بصري|صور|رسوم|رسم)|no[\s-]?visual/iu.test(scope.context.config.approach ?? ""),
  } as TeacherMonthlyExamRequest;
}

export function monthlyExamPackLookupFromLessonPacks(
  packs: LessonGroundingPack[],
  scope?: Grounding,
): MonthlyExamGroundingPackLookup {
  return (lessonId) => {
    const pack = packs.find((entry) => entry.lessonId === lessonId);
    if (!pack) return { status: "MISS", reason: "No cached grounding pack for this lesson.", code: "grounding_pack_missing" };
    const lesson = scope?.lessons.find((entry) => entry.id === lessonId);
    const identityMatches = !scope || (
      pack.assignmentId === scope.provenance.assignmentId &&
      pack.bookEditionId === scope.provenance.bookEditionId &&
      pack.pdfSha256 === scope.provenance.pdfSha256 &&
      (!lesson || JSON.stringify(pack.physicalPages) === JSON.stringify(lesson.pages))
    );
    if (!identityMatches) {
      return { status: "MISS", reason: "Cached grounding pack identity does not match the selection.", code: "invalid_grounding_pack" };
    }
    try {
      validatePack(pack, pack.physicalPages);
    } catch {
      return { status: "MISS", reason: "Cached grounding pack did not pass validatePack.", code: "invalid_grounding_pack" };
    }
    return {
      status: "HIT",
      pack: compilerPackFromLessonPack(pack),
      cacheStatus: "VALID",
      packValid: true,
      identityMatches: true,
      sourcePages: [...(lesson?.pages ?? pack.physicalPages)],
    };
  };
}

export function monthlyExamReadinessLookupFromRepository(
  scope: Grounding,
  repository: {
    getLessonGroundingReadiness: (id: string) => { lessonGroundingReady: boolean; reason?: string };
    getLessonReviewReadiness?: (id: string) => { lessonGroundingReady: boolean; reason?: string };
    activationReady?: () => boolean;
  },
): MonthlyExamReadinessLookup {
  return (lessonId) => {
    const state = (repository.getLessonReviewReadiness ?? repository.getLessonGroundingReadiness)(lessonId);
    const lesson = scope.lessons.find((entry) => entry.id === lessonId);
    return {
      lessonGroundingReady: state.lessonGroundingReady,
      activationReady: repository.activationReady?.() ?? false,
      ...(state.reason !== undefined ? { reason: String(state.reason) } : {}),
      ...(lesson ? { sourcePages: [...lesson.pages] } : {}),
    };
  };
}

/** Only the pinned Grade 8 Science lesson uses the new engine; all other flows stay on the existing path. */
export function assessmentEngineApplies(
  scope: Grounding,
  enabled: boolean,
  monthlyEnabled = monthlyExamLiveGenerationEnabled,
): boolean {
  const task = String(scope.context.task);
  return enabled && !monthlyExamLiveGenerationBlocked(task, monthlyEnabled) && task === "worksheet" &&
    scope.provenance.assignmentId === pilotAssignmentId &&
    scope.lessons.length === 1 && scope.lessons[0]?.id === "lesson-01-01";
}

export function planLiveRouteWorksheet(options: {
  scope: Grounding;
  packs: LessonGroundingPack[];
  model: string;
  unitLabelAr?: string;
  exactQuestionMix?: boolean;
}): LiveRouteDryRun {
  const pack = options.packs.find((entry) => entry.lessonId === options.scope.context.config.lessonIds[0]) ?? options.packs[0];
  const lookup: GroundingPackLookup = (lessonId) => pack?.lessonId === lessonId
    ? { status: "HIT", pack: compilerPackFromLessonPack(pack) }
    : { status: "MISS", reason: "No cached grounding pack for this lesson." };
  return planTeacherWorksheetGeneration({
    request: teacherWorksheetRequestFromScope(options.scope),
    exactQuestionMix: options.exactQuestionMix,
    lookup,
    model: options.model,
    ...(options.unitLabelAr ? { unitLabelAr: options.unitLabelAr } : {}),
  });
}

export function planMonthlyExamLiveRouteFromScope(options: {
  scope: Grounding;
  packs: LessonGroundingPack[];
  model: string;
  unitLabelAr?: string;
  enabled?: boolean;
  /** Defaults to true: a live request always compiles the teacher's selected mix. */
  exactQuestionMix?: boolean;
  repository?: { getLessonGroundingReadiness: (id: string) => { lessonGroundingReady: boolean; reason?: string } };
  /** Source-readiness lookup override (e.g. verified development sources). Defaults to the textbook repository review readiness. */
  readiness?: MonthlyExamReadinessLookup;
}): MonthlyExamLiveRouteDryRun {
  const { scope, packs } = options;
  const repository = options.repository ?? textbookRepository();
  return planMonthlyExamLiveRoute({
    request: monthlyExamRequestFromScope(scope),
    lookup: monthlyExamPackLookupFromLessonPacks(packs, scope),
    readiness: options.readiness ?? monthlyExamReadinessLookupFromRepository(scope, repository),
    enabled: options.enabled ?? monthlyExamLiveGenerationEnabled,
    model: options.model,
    exactQuestionMix: options.exactQuestionMix ?? true,
    ...(options.unitLabelAr ? { unitLabelAr: options.unitLabelAr } : {}),
  });
}

type AssessmentLiveRoutePlan = LiveRouteDryRun | MonthlyExamLiveRouteDryRun;

/** Both planners produce the same structured provider request contract. */
function structuredRequestFromPlan(plan: AssessmentLiveRoutePlan): StructuredGenerationRequest | undefined {
  if (plan.kind === "MONTHLY EXAM LIVE ROUTE DRY RUN") return plan.structuredRequest;
  return plan.request;
}

export function responsesCallFromDryRun(plan: AssessmentLiveRoutePlan, requestId?: string): ResponsesCall {
  const request = structuredRequestFromPlan(plan);
  if (!request) throw new Error("Live route dry run is blocked; no structured request exists.");
  return {
    model: request.model,
    name: request.name,
    instructions: request.instructions,
    input: request.input,
    schema: request.schema,
    outputLimit: request.outputLimit,
    ...(request.cacheKey ? { cacheKey: request.cacheKey } : {}),
    ...(requestId ? { generationRequestId: requestId } : {}),
  };
}

export function liveRouteGates(options: {
  response: unknown;
  plan: AssessmentLiveRoutePlan;
  /** One pack, or the full multi-lesson grounding set of packs. */
  pack: LessonGroundingPack | readonly LessonGroundingPack[];
  grade: number;
  subject: string;
}): AssessmentGateResult {
  const plan = options.plan;
  if (!plan.blueprint || !structuredRequestFromPlan(plan) || !plan.compiledPromptPreview) {
    return {
      status: "FAIL", stage: "schema", schema: { ok: false, errors: ["No compiled assessment request."] },
      evidenceFindings: [], documentErrors: ["No compiled assessment request."], documentWarnings: [], findings: [],
    };
  }
  const packs = Array.isArray(options.pack) ? options.pack : [options.pack];
  const compilerPacks = packs.map((entry) => compilerPackFromLessonPack(entry));
  const compiledPrompt = { responseSchema: plan.compiledPromptPreview.responseSchema } as CompiledAssessmentPrompt;
  const blueprint: AssessmentBlueprint = plan.blueprint;
  const result=runAssessmentValidationGates({
    response: options.response,
    compiledPrompt,
    blueprint,
    groundingPack: compilerPacks.length > 1 ? compilerPacks : compilerPacks[0]!,
    grade: options.grade,
    subject: options.subject,
    requestedMarks: plan.teacherRequest.config.target,
    requestedDuration: plan.teacherRequest.config.duration,
    requestedQuestionCount: plan.teacherSelection.requestedQuestionCount,
  });
  return result;
}

export function gradeAndSubjectFromScope(scope: Grounding) {
  const selection = scope.context.input.selection;
  return {
    grade: Number(String(selection.gradeId ?? "").replace(/^grade-0?/iu, "")),
    subject: resolveSubjectProfileId(selection.subjectId ?? "science") ?? "science",
  };
}

export type StructuredResponseWithReport = { response: GeneratedAssessmentResponse; report: AssessmentGateResult };
