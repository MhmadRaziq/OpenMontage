import { defaultConfig } from "../lib/generation.ts";
import { defaultGenerationModel } from "../lib/generation-model.ts";
import { palestinianSchoolV1, type AssessmentBlueprint, type DocumentTypeId, type SubjectId } from "../assessment-style/index.ts";
import { isUsableTeacherQuestionMix, reconcileBlueprintWithTeacherQuestionMix } from "../assessment-style/teacher-question-mix.ts";
import { monthlyExamBlueprintVersion, resolveMonthlyExamBlueprint } from "../assessment-style/monthly-exam.ts";
import { isSchoolAssessment, type SchoolAssessmentType } from "../assessment-style/school-assessments.ts";
import { resolveSubjectProfileId, subjectProfileAliases } from "../assessment-style/subject-aliases.ts";
import { buildMonthlyExamDocument, monthlyExamDocumentVersion, reconcileMonthlyExamResponse } from "../document-engine/monthly-exam-document.ts";
import { demoAssessmentProfile } from "../document-engine/fixtures.ts";
import { renderAssessmentDocument } from "../document-engine/renderer.ts";
import { compileAssessmentPrompt } from "./compiler/compileAssessmentPrompt.ts";
import type { CompiledAssessmentPrompt, CompiledStyleVersions, GroundingPack, PromptSizeEstimate } from "./compiler/compilerTypes.ts";
import { monthlyExamPromptCompilerVersion, monthlyExamQualityValidatorVersion } from "./compiler/promptVersions.ts";
import { grade8ScienceMonthlyExamResponse } from "./fixtures/monthly-exam-response.ts";
import { lesson01GroundingPack } from "./fixtures/lesson-01-01-grounding-pack.ts";
import {
  assessmentResponseSchemaVersion,
  buildPromptInput,
  buildStructuredRequest,
  groundingSignalsFromPack,
  normalizeTeacherDifficulty,
  teacherSelectionDiagnostics,
  type StructuredGenerationRequest,
  type TeacherAssessmentRequest,
  type TeacherWorksheetRequest,
} from "./live-route.ts";
import { calculateAssessmentOutputBudget } from "./output-budget.ts";
import { runAssessmentValidationGates, validateResponseSchema } from "./response-gates.ts";
import { validateStrictResponseSchema } from "./strict-schema.ts";
import { validateVisualReferences } from "./visual-refs.ts";
import type { AssessmentTeacherProfile } from "../document-engine/types.ts";

export const monthlyExamDryRunVersion = "monthly-exam-v1-offline-dry-run" as const;
export const monthlyExamLiveRouteDryRunVersion = "monthly-exam-live-route-dry-run-v2" as const;
export const monthlyExamIdentityAr = "اختبار شهري" as const;
export const monthlyExamStructuredRequestName = "palestinian_teacher_monthly_exam" as const;
/**
 * @deprecated Multi-lesson monthly exams are now supported through a real
 * multi-lesson grounding set (one validated pack per selected lesson). The
 * constant is kept only so older diagnostics remain readable.
 */
export const multiLessonMonthlyExamDiagnostic = "MULTI_LESSON_MONTHLY_EXAM_NOT_YET_ENABLED" as const;

/**
 * Registered subject profiles for curriculum specialization subject ids that
 * are not themselves registered profile ids. Unknown subjects stay rejected.
 */
export const monthlyExamSubjectAliases: Readonly<Record<string, SubjectId>> = subjectProfileAliases;

/** Explicit documentType is the contract; `monthly_exam` as a task is accepted only as a legacy alias. */
export type TeacherMonthlyExamRequest = Omit<TeacherWorksheetRequest, "task" | "documentType"> & {
  task: "exam" | "monthly_exam";
  /** Concrete school-assessment type (daily, daily_2, midterm, final, monthly). */
  documentType: SchoolAssessmentType;
};

/**
 * Daily assessments reuse the monthly document profile (the same mapping the
 * legacy `resolveAssessmentProfile` applies); midterm/final use their own.
 */
function blueprintDocumentTypeOf(documentType: SchoolAssessmentType): DocumentTypeId {
  return documentType === "daily_exam" || documentType === "daily_exam_2" ? "monthly_exam" : documentType;
}

export type MonthlyExamLessonReadiness = {
  lessonGroundingReady: boolean;
  activationReady?: boolean;
  sourcePages?: number[];
  reason?: string;
};

export type MonthlyExamReadinessLookup = (lessonId: string) => MonthlyExamLessonReadiness | undefined;

export type MonthlyExamPackEvidence = {
  cacheStatus?: string;
  packValid?: boolean;
  identityMatches?: boolean;
  sourcePages?: number[];
  reason?: string;
  code?: string;
};

export type MonthlyExamGroundingPackLookup = (lessonId: string) =>
  | ({ status: "HIT"; pack: GroundingPack } & MonthlyExamPackEvidence)
  | { status: "MISS"; reason: string; code?: string };

export type MonthlyExamLiveRouteDryRun = {
  kind: "MONTHLY EXAM LIVE ROUTE DRY RUN";
  version: typeof monthlyExamLiveRouteDryRunVersion;
  status: "READY" | "BLOCKED";
  documentType: SchoolAssessmentType;
  monthlyIdentityAr: typeof monthlyExamIdentityAr;
  canaryFlag: boolean;
  /** True when the compiled structure is the teacher's selected question mix. */
  exactQuestionMix: boolean;
  requestedTask: TeacherMonthlyExamRequest["task"];
  normalizedTask: "exam";
  teacherRequest: TeacherMonthlyExamRequest;
  teacherSelection: ReturnType<typeof teacherSelectionDiagnostics>;
  selectedLessons: (MonthlyExamLessonReadiness & { lessonId: string; activationReadyRequired: false })[];
  groundingPackStatus: "HIT" | "MISS";
  groundingPack?: {
    packKey?: string;
    lessonId: string;
    lessonTitle: string;
    physicalPages: number[];
    printedPages: (number | null)[];
    cacheStatus: string;
    packValid: boolean;
    identityMatches: boolean;
    contributionCharacters?: number;
  };
  /** Every validated pack of the multi-lesson grounding set, one per selected lesson. */
  groundingPacks?: {
    packKey?: string;
    lessonId: string;
    lessonTitle: string;
    physicalPages: number[];
    printedPages: (number | null)[];
    cacheStatus: string;
    packValid: boolean;
    identityMatches: boolean;
  }[];
  blueprintVersion: typeof monthlyExamBlueprintVersion;
  blueprint?: AssessmentBlueprint;
  promptCompilerVersion: typeof monthlyExamPromptCompilerVersion;
  qualityValidatorVersion: typeof monthlyExamQualityValidatorVersion;
  responseSchemaVersion: typeof assessmentResponseSchemaVersion;
  strictSchemaStatus: "PASS" | "FAIL";
  strictSchemaErrors: string[];
  resourceContractStatus: "PASS" | "FAIL";
  resourceContractErrors: string[];
  responseSchemaStatus: "PASS" | "FAIL";
  responseSchemaErrors: string[];
  visualStatus: "PASS" | "FAIL";
  visualErrors: string[];
  outputBudget?: ReturnType<typeof calculateAssessmentOutputBudget>;
  promptEstimate?: PromptSizeEstimate;
  styleVersions?: CompiledStyleVersions;
  structuredRequest?: StructuredGenerationRequest;
  compiledPromptPreview?: Pick<
    CompiledAssessmentPrompt,
    "systemInstructions" | "generationInstructions" | "groundingContext" | "responseSchema"
  >;
  stoppedBefore: string[];
  providerEligibility: "PASS" | "BLOCKED";
  providerCalls: 0;
  lunaCalls: 0;
  terraCalls: 0;
  budgetReservations: 0;
  persistence: 0;
  groundingRegenerations: 0;
  blockers: string[];
  devDiagnostics: string[];
};

export type MonthlyExamDryRunReport = {
  kind: "MONTHLY EXAM V1 OFFLINE DRY RUN";
  version: typeof monthlyExamDryRunVersion;
  status: "READY" | "BLOCKED";
  documentType: "monthly_exam";
  monthlyIdentityAr: typeof monthlyExamIdentityAr;
  teacherForm: {
    documentType: "نوع الاختبار: شهري";
    marks: "العلامة";
    duration: "الزمن";
    difficulty: "الصعوبة";
    scope: "الوحدة / الدرس";
  };
  teacherRequest: TeacherMonthlyExamRequest;
  teacherSelection: ReturnType<typeof teacherSelectionDiagnostics>;
  groundingPack: {
    status: "HIT" | "MISS";
    lessonId: string;
    lessonTitle: string;
    packKey?: string;
    regenerated: 0;
  };
  blueprintVersion: typeof monthlyExamBlueprintVersion;
  blueprint: AssessmentBlueprint;
  compilerVersion: typeof monthlyExamPromptCompilerVersion;
  qualityValidatorVersion: typeof monthlyExamQualityValidatorVersion;
  compiled: CompiledAssessmentPrompt;
  compiledPrompt: {
    characters: number;
    estimatedTokens: number;
    instructionCharacters: number;
    groundingCharacters: number;
    schemaCharacters: number;
  };
  strictSchemaStatus: "PASS" | "FAIL";
  strictSchemaErrors: string[];
  responseSchemaStatus: "PASS" | "FAIL";
  responseSchemaErrors: string[];
  visualStatus: "PASS" | "FAIL";
  gateStatus: "PASS" | "WARNING" | "FAIL";
  qualityStatus: "PASS" | "WARNING" | "FAIL";
  diagnosticWarnings: string[];
  outputBudget: ReturnType<typeof calculateAssessmentOutputBudget>;
  reconciliation: ReturnType<typeof reconcileMonthlyExamResponse>;
  monthlyExamDocumentVersion: typeof monthlyExamDocumentVersion;
  renderChecks: {
    studentHidesAnswers: boolean;
    studentHidesRubrics: boolean;
    studentHidesEvidenceIds: boolean;
    teacherShowsAnswers: boolean;
    teacherShowsRubrics: boolean;
    teacherShowsFriendlySources: boolean;
    noWorksheetGrouping: boolean;
    formalInstructionWording: boolean;
    formalHeaderFields: boolean;
    nestedParts: boolean;
    formalExamCrest: boolean;
    groundedVisualDescriptionOnly: boolean;
  };
  stoppedBefore: string[];
  providerCalls: 0;
  lunaCalls: 0;
  terraCalls: 0;
  budgetReservations: 0;
  persistence: 0;
  blockers: string[];
};

const monthlyConfig = defaultConfig("exam", "lesson-01-01");
monthlyConfig.target = 20;
monthlyConfig.duration = 35;

export const grade8ScienceMonthlyExamRequest: TeacherMonthlyExamRequest = {
  task: "exam",
  documentType: "monthly_exam",
  selection: {
    gradeId: "grade-08",
    subjectId: "science",
    semester: 1,
    assignmentId: "official-375efc827963afb6f9",
    unitId: "unit-01",
    lessonId: "lesson-01-01",
  },
  config: monthlyConfig,
  schoolName: demoAssessmentProfile.schoolName,
  teacherName: demoAssessmentProfile.teacherName,
  classSection: demoAssessmentProfile.defaultClassSection,
  academicYear: demoAssessmentProfile.academicYear,
};

export const grade8ScienceMonthlyPackLookup: MonthlyExamGroundingPackLookup = (lessonId) =>
  lessonId === lesson01GroundingPack.lessonId
    ? {
      status: "HIT",
      pack: lesson01GroundingPack,
      cacheStatus: "VALID",
      packValid: true,
      identityMatches: true,
      sourcePages: [...lesson01GroundingPack.physicalPages],
    }
    : { status: "MISS", reason: "No cached grounding pack for this lesson.", code: "grounding_pack_missing" };

export const grade8ScienceMonthlyReadiness: MonthlyExamReadinessLookup = (lessonId) =>
  lessonId === lesson01GroundingPack.lessonId
    ? {
      lessonGroundingReady: true,
      activationReady: false,
      sourcePages: [...lesson01GroundingPack.physicalPages],
    }
    : undefined;

const monthlyStoppedBefore = [
  "grounding_regeneration",
  "budget_reservation",
  "model_request",
  "luna_call",
  "terra_call",
  "artifact_persistence",
] as const;

const samePages = (left: readonly number[] | undefined, right: readonly number[] | undefined) =>
  Array.isArray(left) && Array.isArray(right) && JSON.stringify(left) === JSON.stringify(right);

function gradeFromMonthlyRequest(request: TeacherMonthlyExamRequest): number {
  const match = /^grade-0?(\d+)$/iu.exec(request.selection.gradeId ?? "");
  const grade = match ? Number(match[1]) : NaN;
  if (!Number.isInteger(grade) || grade < 1 || grade > 12) {
    throw new Error(`Unsupported monthly exam grade: ${String(request.selection.gradeId)}`);
  }
  return grade;
}

function subjectFromMonthlyRequest(request: TeacherMonthlyExamRequest): SubjectId {
  const raw = request.selection.subjectId;
  const subject = resolveSubjectProfileId(raw);
  if (!subject || !Object.hasOwn(palestinianSchoolV1.subjects, subject)) {
    throw new Error(`Unsupported monthly exam subject: ${String(raw)}`);
  }
  return subject as SubjectId;
}

/** Confirms the compiled contract still carries canonical grounded-resource fields. */
export function validateMonthlyExamResourceContract(schema: Record<string, unknown>): string[] {
  const text = JSON.stringify(schema);
  const errors: string[] = [];
  for (const field of ["evidenceRefs", "visualRef", "expectedAnswer", "rubric", "parts"] as const) {
    if (!text.includes(`"${field}"`)) errors.push(`response schema is missing resource field ${field}`);
  }
  return errors;
}

function monthlyPackEvidenceErrors(options: {
  pack: GroundingPack;
  cacheStatus?: string;
  packValid?: boolean;
  identityMatches?: boolean;
  sourcePages?: number[];
}): string[] {
  const { pack } = options;
  const errors: string[] = [];
  if (!pack.lessonId || !pack.lessonTitle) errors.push("grounding pack identity is incomplete");
  if (!Array.isArray(pack.physicalPages) || !pack.physicalPages.length ||
      !pack.physicalPages.every((page) => Number.isInteger(page) && page > 0)) {
    errors.push("grounding pack source pages are invalid");
  }
  if (options.cacheStatus !== "VALID") {
    errors.push(`cached grounding pack status is ${options.cacheStatus ?? "UNSPECIFIED"}`);
  }
  if (options.packValid !== true) errors.push("validatePack did not accept the cached grounding pack");
  if (options.identityMatches !== true) errors.push("cached grounding pack identity does not match the selection");
  if (options.sourcePages && !samePages(options.sourcePages, pack.physicalPages)) {
    errors.push("cached grounding pack source pages do not match the selected lesson");
  }
  return errors;
}

/**
 * Pure live-route readiness plan. It never reserves budget, builds a network
 * request, or calls a provider. The canary flag defaults to OFF; enabling it
 * only opens readiness -> blueprint -> compiler -> schema -> budget checks.
 */
export function planMonthlyExamLiveRoute(options: {
  request?: TeacherMonthlyExamRequest;
  lookup?: MonthlyExamGroundingPackLookup;
  readiness?: MonthlyExamReadinessLookup;
  enabled?: boolean;
  model?: string;
  unitLabelAr?: string;
  /**
   * Honor the teacher's selected question mix as the exam structure. Live
   * requests always do; the frozen Grade 8 Science pilot evidence opts out so
   * its published blueprint and fixture response stay comparable.
   */
  exactQuestionMix?: boolean;
} = {}): MonthlyExamLiveRouteDryRun {
  const request = options.request ?? grade8ScienceMonthlyExamRequest;
  const lookup = options.lookup ?? grade8ScienceMonthlyPackLookup;
  const readinessLookup = options.readiness ?? grade8ScienceMonthlyReadiness;
  const enabled = options.enabled ?? false;
  const exactMixRequested = options.exactQuestionMix ?? true;
  const model = options.model ?? defaultGenerationModel;
  const difficulty = normalizeTeacherDifficulty(request.config.difficulty);
  const selection = teacherSelectionDiagnostics(request as TeacherAssessmentRequest, difficulty);
  const selectedLessonIds = selection.selectedLessonIds;
  const blockers: string[] = [];
  const devDiagnostics: string[] = [];
  const base: MonthlyExamLiveRouteDryRun = {
    kind: "MONTHLY EXAM LIVE ROUTE DRY RUN",
    version: monthlyExamLiveRouteDryRunVersion,
    status: "BLOCKED",
    documentType: isSchoolAssessment(request.documentType) ? request.documentType : "monthly_exam",
    monthlyIdentityAr: monthlyExamIdentityAr,
    canaryFlag: enabled,
    exactQuestionMix: false,
    requestedTask: request.task,
    normalizedTask: "exam",
    teacherRequest: request,
    teacherSelection: selection,
    selectedLessons: [],
    groundingPackStatus: "MISS",
    blueprintVersion: monthlyExamBlueprintVersion,
    promptCompilerVersion: monthlyExamPromptCompilerVersion,
    qualityValidatorVersion: monthlyExamQualityValidatorVersion,
    responseSchemaVersion: assessmentResponseSchemaVersion,
    strictSchemaStatus: "FAIL",
    strictSchemaErrors: ["Monthly live route did not reach the compiler."],
    resourceContractStatus: "FAIL",
    resourceContractErrors: ["Monthly live route did not reach the compiler."],
    responseSchemaStatus: "FAIL",
    responseSchemaErrors: ["Monthly live route did not reach the compiler."],
    visualStatus: "FAIL",
    visualErrors: ["Monthly live route did not reach the compiler."],
    stoppedBefore: [...monthlyStoppedBefore],
    providerEligibility: "BLOCKED",
    providerCalls: 0,
    lunaCalls: 0,
    terraCalls: 0,
    budgetReservations: 0,
    persistence: 0,
    groundingRegenerations: 0,
    blockers,
    devDiagnostics,
  };

  if (!isSchoolAssessment(request.documentType)) {
    blockers.push("unsupported_document_type");
    devDiagnostics.push("EXPLICIT_SCHOOL_ASSESSMENT_DOCUMENT_TYPE_REQUIRED");
    return base;
  }
  if (request.task !== "exam" && request.task !== "monthly_exam") {
    blockers.push("unsupported_document_type");
    devDiagnostics.push("MONTHLY_EXAM_TASK_MUST_NORMALIZE_TO_EXAM");
    return base;
  }
  if (!enabled) {
    blockers.push("monthly_exam_disabled");
    devDiagnostics.push("MONTHLY_EXAM_LIVE_GENERATION_DISABLED");
    return base;
  }
  if (!selectedLessonIds.length) {
    blockers.push("invalid_request");
    devDiagnostics.push("NO_SELECTED_LESSON");
    return base;
  }

  const selectedLessons = selectedLessonIds.map((lessonId) => {
    const state = readinessLookup(lessonId);
    return {
      lessonId,
      lessonGroundingReady: state?.lessonGroundingReady === true,
      ...(state?.activationReady !== undefined ? { activationReady: state.activationReady } : {}),
      activationReadyRequired: false as const,
      ...(state?.sourcePages ? { sourcePages: [...state.sourcePages] } : {}),
      ...(state?.reason ? { reason: state.reason } : {}),
    };
  });
  base.selectedLessons = selectedLessons;
  for (const lesson of selectedLessons) {
    if (!lesson.lessonGroundingReady) {
      blockers.push("source_unreviewed");
      devDiagnostics.push(`SOURCE_UNREVIEWED:${lesson.lessonId}`);
    }
  }
  if (blockers.length) return base;

  // Every selected lesson needs its own cached, validated GroundingPack. A
  // multi-lesson monthly exam is grounded by the union of these packs; any
  // missing or invalid pack blocks the whole exam before compilation.
  const packs: GroundingPack[] = [];
  const packReports: NonNullable<MonthlyExamLiveRouteDryRun["groundingPacks"]> = [];
  for (const lesson of selectedLessons) {
    const found = lookup(lesson.lessonId);
    if (found.status !== "HIT") {
      blockers.push(found.code ?? "grounding_pack_missing");
      devDiagnostics.push(`GROUNDING_PACK_MISSING:${lesson.lessonId}`);
      continue;
    }
    const pack = found.pack;
    if (pack.lessonId !== lesson.lessonId) {
      blockers.push("grounding_pack_missing");
      devDiagnostics.push(`GROUNDING_PACK_LESSON_MISMATCH:${lesson.lessonId}:${pack.lessonId}`);
      continue;
    }
    const packErrors = monthlyPackEvidenceErrors({
      pack,
      ...(found.cacheStatus !== undefined ? { cacheStatus: found.cacheStatus } : {}),
      ...(found.packValid !== undefined ? { packValid: found.packValid } : {}),
      ...(found.identityMatches !== undefined ? { identityMatches: found.identityMatches } : {}),
      ...(found.sourcePages ? { sourcePages: found.sourcePages } : {}),
      ...(lesson.sourcePages && !found.sourcePages ? { sourcePages: lesson.sourcePages } : {}),
    });
    if (packErrors.length) {
      blockers.push("invalid_grounding_pack");
      devDiagnostics.push(...packErrors.map((error) => `INVALID_CACHED_GROUNDING_PACK:${lesson.lessonId}:${error}`));
      continue;
    }
    packs.push(pack);
    packReports.push({
      ...(pack.packKey ? { packKey: pack.packKey } : {}),
      lessonId: pack.lessonId,
      lessonTitle: pack.lessonTitle,
      physicalPages: [...pack.physicalPages],
      printedPages: [...(pack.printedPages ?? [])],
      cacheStatus: found.cacheStatus ?? "UNSPECIFIED",
      packValid: true,
      identityMatches: true,
    });
  }
  if (blockers.length) return base;
  base.groundingPackStatus = "HIT";
  base.groundingPacks = packReports;
  const primaryPack = packs[0]!;
  base.groundingPack = {
    ...(primaryPack.packKey ? { packKey: primaryPack.packKey } : {}),
    lessonId: primaryPack.lessonId,
    lessonTitle: primaryPack.lessonTitle,
    physicalPages: [...primaryPack.physicalPages],
    printedPages: [...(primaryPack.printedPages ?? [])],
    cacheStatus: packReports[0]!.cacheStatus,
    packValid: true,
    identityMatches: true,
  };
  if (packs.length > 1) {
    const packLessonIds = packs.map((pack) => pack.lessonId);
    if (new Set(packLessonIds).size !== selectedLessonIds.length ||
        !selectedLessonIds.every((lessonId) => packLessonIds.includes(lessonId))) {
      blockers.push("invalid_grounding_pack");
      devDiagnostics.push("GROUNDING_PACK_LESSON_SET_MISMATCH");
      return base;
    }
    const allPages = packs.flatMap((pack) => pack.physicalPages);
    if (new Set(allPages).size !== allPages.length) {
      blockers.push("invalid_grounding_pack");
      devDiagnostics.push("GROUNDING_PACK_PAGE_OVERLAP");
      return base;
    }
  }

  let grade: number;
  let subject: SubjectId;
  try {
    grade = gradeFromMonthlyRequest(request);
    subject = subjectFromMonthlyRequest(request);
  } catch (error) {
    blockers.push("unsupported_document_type");
    devDiagnostics.push(String(error instanceof Error ? error.message : error));
    return base;
  }
  const documentType: DocumentTypeId = blueprintDocumentTypeOf(request.documentType);
  const groundingSignals = [...new Set(packs.flatMap((pack) => groundingSignalsFromPack(pack)))];
  const resolvedBlueprint = resolveMonthlyExamBlueprint({
    grade,
    subject,
    documentType,
    totalMarks: selection.requestedMarks,
    difficulty,
    durationMinutes: selection.requestedDuration,
    groundingSignals,
    sourceLessonIds: selectedLessonIds,
  });
  // The teacher's selected mix is the structure authority for every live school
  // assessment: one section per enabled family, with the family's own count,
  // per-question marks and section total. Practical Training keeps its
  // source-grounded task blueprint because its marks follow the staged task
  // progression rather than a uniform per-question value.
  const mixRows = exactMixRequested && subject !== "practical_training" ? selection.enabledRows : [];
  const exactQuestionMix = isUsableTeacherQuestionMix(mixRows, selection.requestedMarks);
  if (mixRows.length && !exactQuestionMix) devDiagnostics.push("TEACHER_QUESTION_MIX_TOTAL_MISMATCH");
  if (exactQuestionMix) devDiagnostics.push("TEACHER_QUESTION_MIX_APPLIED");
  base.exactQuestionMix = exactQuestionMix;
  const blueprint = exactQuestionMix
    ? reconcileBlueprintWithTeacherQuestionMix(resolvedBlueprint, mixRows)
    : resolvedBlueprint;
  const compiled = compileAssessmentPrompt(buildPromptInput({
    request: request as TeacherAssessmentRequest,
    pack: primaryPack,
    packs,
    blueprint,
    documentType,
    grade,
    subject,
    difficulty,
    ...(exactQuestionMix ? { exactQuestionMix: true } : {}),
    ...(options.unitLabelAr ? { unitLabelAr: options.unitLabelAr } : {}),
    selectionDiagnostics: selection,
  }));
  const strict = validateStrictResponseSchema(compiled.responseSchema);
  const resourceErrors = validateMonthlyExamResourceContract(compiled.responseSchema);
  // The frozen Grade 8 Science response is the only offline fixture; it only
  // exercises the compiled schema when the request actually is that fixture's
  // grade/subject and still uses the published blueprint. A teacher-selected
  // mix compiles a different structure, so it is validated live by the response
  // gates after the single provider call instead.
  const fixtureApplies = !exactQuestionMix && request.documentType === "monthly_exam" && grade === 8 && subject === "science";
  const responseSchema = fixtureApplies
    ? validateResponseSchema(grade8ScienceMonthlyExamResponse, compiled.responseSchema)
    : { ok: true as const, errors: [] as string[] };
  const visualErrors = fixtureApplies
    ? validateVisualReferences(grade8ScienceMonthlyExamResponse, packs).map((finding) => finding.code)
    : [];
  if (!fixtureApplies) devDiagnostics.push("FIXTURE_RESPONSE_CHECK_NOT_APPLICABLE");
  const outputBudget = calculateAssessmentOutputBudget({
    documentType,
    blueprint,
    responseSchema: compiled.responseSchema,
    requestedQuestionCount: selection.requestedQuestionCount || undefined,
  });
  const structuredRequest = buildStructuredRequest({
    compiled,
    pack: primaryPack,
    model,
    selectionDiagnostics: selection,
    outputBudget,
    name: monthlyExamStructuredRequestName,
  });
  base.blueprint = blueprint;
  base.promptCompilerVersion = monthlyExamPromptCompilerVersion;
  base.styleVersions = compiled.styleVersions;
  base.outputBudget = outputBudget;
  base.promptEstimate = compiled.estimatedPromptSize;
  base.structuredRequest = structuredRequest;
  base.compiledPromptPreview = {
    systemInstructions: compiled.systemInstructions,
    generationInstructions: compiled.generationInstructions,
    groundingContext: compiled.groundingContext,
    responseSchema: compiled.responseSchema,
  };
  base.groundingPack!.contributionCharacters = compiled.estimatedPromptSize.groundingCharacters;
  base.strictSchemaStatus = strict.ok ? "PASS" : "FAIL";
  base.strictSchemaErrors = strict.errors;
  base.resourceContractStatus = resourceErrors.length ? "FAIL" : "PASS";
  base.resourceContractErrors = resourceErrors;
  base.responseSchemaStatus = responseSchema.ok ? "PASS" : "FAIL";
  base.responseSchemaErrors = responseSchema.errors;
  base.visualStatus = visualErrors.length ? "FAIL" : "PASS";
  base.visualErrors = visualErrors;
  blockers.push(...strict.errors, ...resourceErrors, ...responseSchema.errors, ...visualErrors);
  devDiagnostics.push(...strict.errors.map((error) => `STRICT_SCHEMA:${error}`));
  devDiagnostics.push(...resourceErrors.map((error) => `RESOURCE_CONTRACT:${error}`));
  base.status = blockers.length === 0 ? "READY" : "BLOCKED";
  base.providerEligibility = blockers.length === 0 ? "PASS" : "BLOCKED";
  return base;
}

/**
 * Frozen live-route evidence with the canary explicitly forced ON in-memory
 * only. It keeps the published Grade 8 Science blueprint instead of a
 * teacher-selected mix so the pilot evidence stays byte-comparable.
 */
export const grade8ScienceMonthlyExamLiveRouteDryRun = planMonthlyExamLiveRoute({
  enabled: true,
  unitLabelAr: "الخلية والحياة",
  exactQuestionMix: false,
});
export const monthlyExamLiveRouteDryRun = grade8ScienceMonthlyExamLiveRouteDryRun;

/** Offline verification: request -> cached pack -> blueprint -> compiler -> schema -> budget -> STOP. */
export function verifyMonthlyExamOffline(options: {
  request?: TeacherMonthlyExamRequest;
  lookup?: MonthlyExamGroundingPackLookup;
  model?: string;
  unitLabelAr?: string;
} = {}): MonthlyExamDryRunReport {
  const request = options.request ?? grade8ScienceMonthlyExamRequest;
  const lookup = options.lookup ?? grade8ScienceMonthlyPackLookup;
  const stoppedBefore = [
    "grounding_regeneration",
    "budget_reservation",
    "model_request",
    "luna_call",
    "terra_call",
    "artifact_persistence",
  ];
  const difficulty = normalizeTeacherDifficulty(request.config.difficulty);
  const selection = teacherSelectionDiagnostics(request as TeacherAssessmentRequest, difficulty);
  const lessonId = selection.selectedLessonIds[0];
  const blockers: string[] = [];
  const fallbackBlueprint = resolveMonthlyExamBlueprint({
    grade: 8,
    subject: "science",
    documentType: "monthly_exam",
    totalMarks: selection.requestedMarks,
    difficulty,
    durationMinutes: selection.requestedDuration,
    groundingSignals: groundingSignalsFromPack(lesson01GroundingPack),
    sourceLessonIds: selection.selectedLessonIds,
  });
  const fallbackCompiled = compileAssessmentPrompt(buildPromptInput({
    request: request as TeacherAssessmentRequest,
    pack: lesson01GroundingPack,
    blueprint: fallbackBlueprint,
    documentType: "monthly_exam",
    grade: 8,
    subject: "science",
    difficulty,
    unitLabelAr: options.unitLabelAr ?? "الخلية والحياة",
    selectionDiagnostics: selection,
  }));
  let compiled = fallbackCompiled;
  const blueprints: AssessmentBlueprint[] = [];
  let packKey: string | undefined;
  let lessonTitle = "";
  let compiledSize = { characters: 0, estimatedTokens: 0, instructionCharacters: 0, groundingCharacters: 0, schemaCharacters: 0 };
  let strictStatus: "PASS" | "FAIL" = "FAIL";
  let strictErrors: string[] = ["Monthly dry run did not reach the compiler."];
  let responseSchemaStatus: "PASS" | "FAIL" = "FAIL";
  let responseSchemaErrors: string[] = ["Monthly dry run did not reach schema validation."];
  let visualStatus: "PASS" | "FAIL" = "FAIL";
  let gateStatus: "PASS" | "WARNING" | "FAIL" = "FAIL";
  let qualityStatus: "PASS" | "WARNING" | "FAIL" = "FAIL";
  let budget = calculateAssessmentOutputBudget({
    documentType: "monthly_exam",
    blueprint: fallbackBlueprint,
    responseSchema: fallbackCompiled.responseSchema,
  });
  let reconciliation: ReturnType<typeof reconcileMonthlyExamResponse> | undefined;
  let renderChecks: MonthlyExamDryRunReport["renderChecks"] = {
    studentHidesAnswers: false, studentHidesRubrics: false, studentHidesEvidenceIds: false,
    teacherShowsAnswers: false, teacherShowsRubrics: false, teacherShowsFriendlySources: false,
    noWorksheetGrouping: false, formalInstructionWording: false, formalHeaderFields: false,
    nestedParts: false, formalExamCrest: false, groundedVisualDescriptionOnly: false,
  };
  let groundingStatus: "HIT" | "MISS" = "MISS";

  if (!lessonId) {
    blockers.push("No lesson was selected.");
  } else {
    const found = lookup(lessonId);
    if (found.status !== "HIT") {
      blockers.push(found.reason || "Cached grounding pack is unavailable.");
    } else if (found.pack.lessonId !== lessonId) {
      blockers.push("Cached grounding pack belongs to another lesson.");
    } else {
      groundingStatus = "HIT";
      const pack = found.pack;
      packKey = pack.packKey;
      lessonTitle = pack.lessonTitle;
      const blueprint = resolveMonthlyExamBlueprint({
        grade: 8,
        subject: "science",
        documentType: "monthly_exam",
        totalMarks: selection.requestedMarks,
        difficulty,
        durationMinutes: selection.requestedDuration,
        groundingSignals: groundingSignalsFromPack(pack),
        sourceLessonIds: selection.selectedLessonIds,
      });
      blueprints.push(blueprint);
      const promptInput = buildPromptInput({
        request: request as TeacherAssessmentRequest,
        pack,
        blueprint,
        documentType: "monthly_exam",
        grade: 8,
        subject: "science",
        difficulty,
        unitLabelAr: options.unitLabelAr ?? "الخلية والحياة",
        selectionDiagnostics: selection,
      });
      compiled = compileAssessmentPrompt(promptInput);
      compiledSize = {
        characters: compiled.estimatedPromptSize.characters,
        estimatedTokens: compiled.estimatedPromptSize.estimatedTokens,
        instructionCharacters: compiled.estimatedPromptSize.instructionCharacters,
        groundingCharacters: compiled.estimatedPromptSize.groundingCharacters,
        schemaCharacters: compiled.estimatedPromptSize.schemaCharacters,
      };
      const strict = validateStrictResponseSchema(compiled.responseSchema);
      strictStatus = strict.ok ? "PASS" : "FAIL";
      strictErrors = strict.errors;
      const instance = validateResponseSchema(grade8ScienceMonthlyExamResponse, compiled.responseSchema);
      responseSchemaStatus = instance.ok ? "PASS" : "FAIL";
      responseSchemaErrors = instance.errors;
      budget = calculateAssessmentOutputBudget({
        documentType: "monthly_exam",
        blueprint,
        responseSchema: compiled.responseSchema,
        requestedQuestionCount: selection.requestedQuestionCount || undefined,
      });
      visualStatus = validateVisualReferences(grade8ScienceMonthlyExamResponse, pack).length ? "FAIL" : "PASS";
      const gates = runAssessmentValidationGates({
        response: grade8ScienceMonthlyExamResponse,
        compiledPrompt: compiled,
        blueprint,
        groundingPack: pack,
        grade: 8,
        subject: "science",
        requestedMarks: selection.requestedMarks,
        requestedDuration: selection.requestedDuration,
      });
      gateStatus = gates.status;
      qualityStatus = gates.report?.status ?? "FAIL";
      reconciliation = reconcileMonthlyExamResponse(grade8ScienceMonthlyExamResponse);
      const profile: AssessmentTeacherProfile = {
        ...demoAssessmentProfile,
        schoolName: request.schoolName ?? demoAssessmentProfile.schoolName,
        teacherName: request.teacherName ?? demoAssessmentProfile.teacherName,
        academicYear: request.academicYear ?? demoAssessmentProfile.academicYear,
        defaultClassSection: request.classSection ?? demoAssessmentProfile.defaultClassSection,
      };
      const document = buildMonthlyExamDocument({
        response: grade8ScienceMonthlyExamResponse,
        groundingPack: pack,
        profile,
        day: "الأحد",
        date: "٢٩/١١/٢٠٢٦",
      });
      const student = renderAssessmentDocument(document, "STUDENT", profile);
      const teacher = renderAssessmentDocument(document, "TEACHER", profile);
      renderChecks = {
        studentHidesAnswers: !/الإجابة المتوقعة|سلم التصحيح|assessment-teacher-answer|assessment-teacher-rubric/u.test(student),
        studentHidesRubrics: !/سلم التصحيح/u.test(student),
        studentHidesEvidenceIds: !/lesson-01-01:|sourceEvidence|evidenceRefs/u.test(student),
        teacherShowsAnswers: /الإجابة المتوقعة/u.test(teacher),
        teacherShowsRubrics: /سلم التصحيح/u.test(teacher),
        teacherShowsFriendlySources: /المصدر: الكتاب المدرسي/u.test(teacher),
        noWorksheetGrouping: !/نشاط\s*[（(]/u.test(student) && !/نشاط\s*[（(]/u.test(teacher),
        formalInstructionWording: /يتكون الاختبار من/u.test(student) && /أجب عن جميع الأسئلة\./u.test(student),
        formalHeaderFields: ["دولـــــــــة فلســــــــــــطين", "وزارة التربية و التعليم العالي", "مديرية التربية والتعليم", "مدرسة", "اختبار شهري", "المبحث", "الصف", "الفصل الدراسي", "العام الدراسي", "اليوم", "التاريخ", "المدة الزمنية", "العلامة الكلية", "اسم الطالب", "الشعبة"]
          .every((label) => student.includes(label)),
        nestedParts: (student.match(/class="assessment-item-label"/gu) ?? []).length >= 6,
        formalExamCrest: (student.match(/class="assessment-exam-crest"/gu) ?? []).length === 1,
        groundedVisualDescriptionOnly: /assessment-figure--source-text/u.test(student)
          && (student.match(/<img[^>]+src=/giu) ?? []).every((tag) => tag.includes("assessment-exam-crest")),
      };
      if (strictStatus === "FAIL") blockers.push("Strict response schema conformance failed.");
      if (responseSchemaStatus === "FAIL") blockers.push("Offline response does not match the compiled schema.");
      if (gateStatus === "FAIL") blockers.push("Validation gates reported a blocking finding.");
      if (visualStatus === "FAIL") blockers.push("Visual reference validation failed.");
      for (const [label, passed] of Object.entries(renderChecks)) {
        if (!passed) blockers.push(`Render check failed: ${label}.`);
      }
    }
  }

  const status: "READY" | "BLOCKED" = blockers.length === 0 ? "READY" : "BLOCKED";
  return {
    kind: "MONTHLY EXAM V1 OFFLINE DRY RUN",
    version: monthlyExamDryRunVersion,
    status,
    documentType: "monthly_exam",
    monthlyIdentityAr: monthlyExamIdentityAr,
    teacherForm: {
      documentType: "نوع الاختبار: شهري",
      marks: "العلامة",
      duration: "الزمن",
      difficulty: "الصعوبة",
      scope: "الوحدة / الدرس",
    },
    teacherRequest: request,
    teacherSelection: selection,
    groundingPack: { status: groundingStatus, lessonId: lessonId ?? "", lessonTitle, ...(packKey ? { packKey } : {}), regenerated: 0 },
    blueprintVersion: monthlyExamBlueprintVersion,
    blueprint: blueprints[0] ?? fallbackBlueprint,
    compilerVersion: monthlyExamPromptCompilerVersion,
    qualityValidatorVersion: monthlyExamQualityValidatorVersion,
    compiled,
    compiledPrompt: compiledSize,
    strictSchemaStatus: strictStatus,
    strictSchemaErrors: strictErrors,
    responseSchemaStatus,
    responseSchemaErrors,
    visualStatus,
    gateStatus,
    qualityStatus,
    diagnosticWarnings: gateStatus === "WARNING" && reconciliation ? ["Validation warnings are diagnostic only; no blocking finding was reported."] : [],
    outputBudget: budget,
    reconciliation: reconciliation ?? { totalMarks: 0, sections: [] },
    monthlyExamDocumentVersion: monthlyExamDocumentVersion,
    renderChecks,
    stoppedBefore,
    providerCalls: 0,
    lunaCalls: 0,
    terraCalls: 0,
    budgetReservations: 0,
    persistence: 0,
    blockers,
  };
}

/** Frozen offline evidence for the Grade 8 Science monthly-exam pilot. */
export const grade8ScienceMonthlyExamDryRun = verifyMonthlyExamOffline();
