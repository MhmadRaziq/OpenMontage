import type { CurriculumCoordinates } from "../data/teacher-curriculum.ts";
import { defaultConfig } from "../lib/generation.ts";
import { defaultGenerationModel } from "../lib/generation-model.ts";
import type { Config } from "../types.ts";
import {
  createAssessmentBlueprint,
  palestinianSchoolV1,
  resolveSubjectProfileId,
  type AssessmentBlueprint,
  type Difficulty,
  type DocumentTypeId,
  type GroundingOpportunity,
  type SubjectId,
} from "../assessment-style/index.ts";
import { compileAssessmentPrompt } from "./compiler/compileAssessmentPrompt.ts";
import { calculateAssessmentOutputBudget, type AssessmentOutputBudget } from "./output-budget.ts";
import { validateStrictResponseSchema } from "./strict-schema.ts";
import type {
  AssessmentPromptInput,
  CompiledAssessmentPrompt,
  CompiledStyleVersions,
  GroundingPack,
  PromptSizeEstimate,
} from "./compiler/compilerTypes.ts";
import { promptCompilerVersion, qualityValidatorVersion } from "./compiler/promptVersions.ts";
import { lesson01GroundingPack } from "./fixtures/lesson-01-01-grounding-pack.ts";


export const liveRouteDryRunVersion = "live-route-dry-run-v1" as const;
export const assessmentResponseSchemaVersion = "assessment-response-v2.1" as const;
export const monthlyExamLiveGenerationEnabled = import.meta.env?.VITE_MONTHLY_EXAM_LIVE === "true";

export class UnsupportedLiveRouteRequestError extends Error {
  override name = "UnsupportedLiveRouteRequestError";
}

function fail(message: string): never {
  throw new UnsupportedLiveRouteRequestError(message);
}

function validatePositiveInteger(value: unknown, name: string): number {
  if (!Number.isInteger(value) || (typeof value!=="number"||value <= 0)) fail(`${name} must be a positive integer, got ${String(value)}`);
  return value as number;
}

function gradeFromSelection(selection: CurriculumCoordinates): number {
  const match = /^grade-0?(\d+)$/iu.exec(selection.gradeId ?? "");
  const grade = match ? Number(match[1]) : NaN;
  if (!Number.isInteger(grade) || grade < 1 || grade > 12) fail(`Unsupported grade id: ${String(selection.gradeId)}`);
  return grade;
}

function subjectFromSelection(selection: CurriculumCoordinates): SubjectId {
  const subject = resolveSubjectProfileId(selection.subjectId);
  if (!subject || !Object.hasOwn(palestinianSchoolV1.subjects, subject)) fail(`Unsupported subject id: ${String(selection.subjectId)}`);
  return subject as SubjectId;
}

export function teacherSelectionDiagnostics(request: TeacherAssessmentRequest, difficulty: Difficulty): TeacherSelectionDiagnostics {
  const selectedLessonIds = request.config.lessonIds.length ? [...request.config.lessonIds] :
    request.selection.lessonId ? [request.selection.lessonId] : [];
  const enabledRows = request.config.rows.filter((row) => row.enabled)
    .map((row) => {
      validatePositiveInteger(row.count, "question count");
      validatePositiveInteger(row.marks, "question marks");
      return { type: row.type, count: row.count, marks: row.marks };
    });
  const counts = new Map(enabledRows.map((row) => [row.type, row.count]));
  const detected = enabledRows.length === 3 && counts.get("mcq") === 4 &&
    counts.get("true_false") === 3 && counts.get("short") === 3;
  const isPracticalTraining = resolveSubjectProfileId(request.selection.subjectId) === "practical_training"&&["daily_exam","monthly_exam","daily_exam_2","final_exam"].includes(request.documentType??"");
  return {
    selectedLessonIds,
    selectedUnitId: request.selection.unitId,
    requestedMarks: validatePositiveInteger(request.config.target, "target marks"),
    requestedDuration: validatePositiveInteger(request.config.duration, "duration"),
    ...(isPracticalTraining
      ? { requestedQuestionCount: counts.get("problem") ?? enabledRows.reduce((sum,row)=>sum+row.count,0) }
      : { requestedQuestionCount: validatePositiveInteger(enabledRows.reduce((sum, row) => sum + row.count, 0), "question count") }),
    difficulty,
    enabledRows,
    legacyStructureConflict: {
      detected,
      ...(detected ? { note: "Legacy 4/3/3 defaults were detected; the resolved AssessmentBlueprint is the sole structure authority." } : {}),
    },
  };
}

export function buildPromptInput(options: {
  request: TeacherAssessmentRequest;
  pack: GroundingPack;
  blueprint: AssessmentBlueprint;
  documentType: DocumentTypeId;
  grade: number;
  subject: SubjectId;
  difficulty: Difficulty;
  unitLabelAr?: string;
  selectionDiagnostics: TeacherSelectionDiagnostics;
  exactQuestionMix?: boolean;
  /** Full multi-lesson grounding set; when more than one pack is supplied the compiler emits a multi-lesson exam grounding context. */
  packs?: readonly GroundingPack[];
}): AssessmentPromptInput {
  const { request, pack, blueprint, documentType, grade, subject, difficulty, unitLabelAr, selectionDiagnostics } = options;
  const packs = options.packs?.length ? [...options.packs] : [pack];
  const packByLesson = new Map(packs.map((entry) => [entry.lessonId, entry]));
  const lessonIds = selectionDiagnostics.selectedLessonIds.includes(pack.lessonId)
    ? selectionDiagnostics.selectedLessonIds
    : [pack.lessonId];
  const lessons = lessonIds.map((id) => ({ id, ...(packByLesson.get(id)?.lessonTitle ? { labelAr: packByLesson.get(id)!.lessonTitle } : {}) }));
  const groundingPacks = packs.length > 1 && packs.some((entry) => entry.lessonId !== pack.lessonId)
    ? packs
    : undefined;
  return {
    groundingPack: pack,
    ...(groundingPacks ? { groundingPacks } : {}),
    blueprint,
    teacherOptions: {
      language: "ar",
      direction: "rtl",
      ...(request.schoolName ? { schoolName: request.schoolName } : {}),
      ...(request.teacherName ? { teacherName: request.teacherName } : {}),
      ...(request.classSection ? { classSection: request.classSection } : {}),
      ...(request.academicYear ? { academicYear: request.academicYear } : {}),
      includeStudentInfo: true,
      includeTeacherAnswerKey: true,
      visualActivitiesEnabled: request.visualActivitiesEnabled !== false,
      ...(request.config.instructions?.trim() ? { instructions: request.config.instructions.trim() } : {}),
      ...(request.config.approach?.trim() ? { approach: request.config.approach.trim() } : {}),
    },
    documentType,
    grade,
    subject,
    unit: {
      ...(request.selection.unitId || pack.unitId ? { id: request.selection.unitId ?? pack.unitId } : {}),
      ...(unitLabelAr ? { labelAr: unitLabelAr } : {}),
    },
    lessons,
    requestedMarks: selectionDiagnostics.requestedMarks,
    requestedDuration: selectionDiagnostics.requestedDuration,
    difficulty,
    assessmentStyleVersion: blueprint.assessmentStyleVersion,
    subjectProfileVersion: blueprint.subjectProfileVersion,
    documentProfileVersion: blueprint.documentProfileVersion,
    requestedQuestionCount: selectionDiagnostics.requestedQuestionCount,
    ...(options.exactQuestionMix ? { worksheetQuestionRows: selectionDiagnostics.enabledRows } : {}),
  };
}

export function buildStructuredRequest(options: {
  compiled: CompiledAssessmentPrompt;
  pack: GroundingPack;
  model: string;
  selectionDiagnostics: TeacherSelectionDiagnostics;
  outputBudget: AssessmentOutputBudget;
  name?: string;
}): StructuredGenerationRequest {
  const { compiled, model, selectionDiagnostics, outputBudget } = options;
  return {
    model,
    name: options.name ?? "palestinian_teacher_worksheet",
    instructions: compiled.systemInstructions,
    input: [{ role: "user", content: [
      { type: "input_text", text: compiled.generationInstructions },
      { type: "input_text", text: JSON.stringify({
        groundingContext: compiled.groundingContext,
        requestedQuestionCount: selectionDiagnostics.requestedQuestionCount,
      }) },
    ] }],
    schema: compiled.responseSchema,
    outputLimit: outputBudget.outputLimit,
    ...(compiled.styleVersions ? { serviceTier: "default" } : {}),
  };
}

export function buildPromptInputForWorksheet(options: {
  request: TeacherWorksheetRequest;
  pack: GroundingPack;
  blueprint: AssessmentBlueprint;
  documentType: DocumentTypeId;
  grade: number;
  subject: SubjectId;
  difficulty: Difficulty;
  unitLabelAr?: string;
  selectionDiagnostics: TeacherSelectionDiagnostics;
}): AssessmentPromptInput {
  return buildPromptInput({
    ...options,
    request: options.request,
    documentType: "worksheet",
  });
}


export type TeacherAssessmentRequest=Omit<TeacherWorksheetRequest,'task'>&{task:'worksheet'|'exam'|'monthly_exam'};
export type TeacherSelectionDiagnostics={selectedLessonIds:string[];selectedUnitId?:string;requestedMarks:number;requestedDuration:number;requestedQuestionCount:number;difficulty:Difficulty;enabledRows:{type:string;count:number;marks:number}[];legacyStructureConflict:{detected:boolean;note?:string}};
export function normalizeTeacherDifficulty(value:string):Difficulty {
 if(value==='سهل'||value==='easy')return 'easy';
 if(value==='متقدم'||value==='challenging')return 'challenging';
 return 'balanced';
}
export function groundingSignalsFromPack(pack:GroundingPack):GroundingOpportunity[]{
 const result:GroundingOpportunity[]=[];
 if(pack.concepts.length)result.push('concept');if(pack.facts.length)result.push('fact');if(pack.definitions.length)result.push('definition');
 if(pack.figures.length)result.push('diagram','visual');if(pack.tables.length)result.push('table');if(pack.scientificNotation.length)result.push('calculation');
 for(const opportunity of pack.questionOpportunities){const type=opportunity.suggestedType; if(['concept','fact','definition','experiment','procedure','diagram','visual','table','calculation','comparison','sequence','map','text'].includes(type))result.push(type as GroundingOpportunity);}
 return [...new Set(result)];
}

export type GroundingPackLookup = (lessonId: string) =>
  | { status: "HIT"; pack: GroundingPack }
  | { status: "MISS"; reason: string; code?: string };

export type LiveRouteDryRun = {
  kind: "LIVE-ROUTE DRY RUN";
  version: string;
  status: "READY" | "BLOCKED";
  documentType: DocumentTypeId;
  teacherRequest: TeacherWorksheetRequest;
  teacherSelection: TeacherSelectionDiagnostics;
  groundingPackStatus: "HIT" | "MISS";
  lessonId: string;
  blockers: string[];
  modelCalls: number;
  blueprint?: AssessmentBlueprint;
  promptCompilerVersion?: string;
  qualityValidatorVersion?: string;
  responseSchemaVersion?: string;
  strictSchemaStatus?: "PASS" | "FAIL";
  strictSchemaErrors?: string[];
  outputBudget?: AssessmentOutputBudget;
  promptEstimate?: PromptSizeEstimate;
  estimatedPromptSize?:PromptSizeEstimate;
  styleVersions?:CompiledStyleVersions;
  structuredRequest?: StructuredGenerationRequest;
  compiledPromptPreview?: Pick<CompiledAssessmentPrompt, "systemInstructions" | "generationInstructions" | "groundingContext" | "responseSchema">;
  stoppedBefore: string[];
  request?: StructuredGenerationRequest;
  strictSchemaConformance?: "PASS"|"FAIL";
  groundingPack?: {packKey?:string;lessonId:string;lessonTitle?:string;physicalPages:number[];printedPages:(number|null)[];contributionCharacters:number};
};

export type StructuredGenerationRequest = {
  model: string;
  name: string;
  instructions: string;
  input: { role: "user"; content: { type: "input_text"; text: string }[] }[];
  schema: Record<string, unknown>;
  outputLimit: number;
  cacheKey?: string;
  generationRequestId?: string;
}

export type TeacherWorksheetRequest = {
  task: "worksheet";
  documentType?: DocumentTypeId;
  selection: CurriculumCoordinates;
  config: Config;
  schoolName?: string;
  teacherName?: string;
  classSection?: string;
  academicYear?: string;
  visualActivitiesEnabled?: boolean;
};

export function planTeacherWorksheetGeneration(options: {
  request: TeacherWorksheetRequest;
  lookup: GroundingPackLookup;
  model?: string;
  unitLabelAr?: string;
  exactQuestionMix?: boolean;
}): LiveRouteDryRun {
  const request = options.request;
  const lookup = options.lookup;
  const model = options.model ?? defaultGenerationModel;
  const documentType: DocumentTypeId = "worksheet";
  const stoppedBefore = ["budget_reservation", "model_request", "artifact_persistence"];
  const selectionDiagnostics = teacherSelectionDiagnostics(request as TeacherAssessmentRequest, normalizeTeacherDifficulty(request.config.difficulty));
  const selectedLessonIds = selectionDiagnostics.selectedLessonIds;
  const lessonId = selectedLessonIds[0];
  const base: LiveRouteDryRun = {
    kind: "LIVE-ROUTE DRY RUN",
    version: liveRouteDryRunVersion,
    status: "BLOCKED",
    documentType,
    teacherRequest: request,
    teacherSelection: selectionDiagnostics,
    lessonId,groundingPackStatus:"MISS",
    stoppedBefore,
    modelCalls: 0,
    blockers: [],
  };
  if (!lessonId) {
    return { ...base, blockers: ["No lesson was selected."] };
  }
  const found = lookup(lessonId);
  if (found.status !== "HIT") {
    return { ...base, lessonId, groundingPackStatus: "MISS", blockers: [found.reason || "Cached grounding pack is unavailable."] };
  }
  const pack = found.pack;
  if (pack.lessonId !== lessonId) {
    return { ...base, lessonId, groundingPackStatus: "MISS", blockers: ["Cached grounding pack belongs to another lesson."] };
  }
  const grade = gradeFromSelection(request.selection);
  const subject = subjectFromSelection(request.selection);
  const blueprint = createAssessmentBlueprint({
    grade,
    subject,
    documentType,
    totalMarks: request.config.target,
    difficulty: selectionDiagnostics.difficulty,
    groundingSignals: groundingSignalsFromPack(pack),
    sourceLessonIds: selectedLessonIds,
  });
  if (options.exactQuestionMix) {
    selectionDiagnostics.legacyStructureConflict = { detected: false };
    blueprint.sections = selectionDiagnostics.enabledRows.map((row, index) => {
      const section = blueprint.sections[Math.min(index, blueprint.sections.length - 1)]!;
      return { ...section, id: `worksheet-activity-${index + 1}`, marks: row.count * row.marks };
    });
  }
  const promptInput = buildPromptInput({
    request,
    pack,
    blueprint,
    exactQuestionMix: options.exactQuestionMix,
    documentType,
    grade,
    subject,
    difficulty: selectionDiagnostics.difficulty,
    unitLabelAr: options.unitLabelAr,
    selectionDiagnostics,
  });
  const compiled = compileAssessmentPrompt(promptInput);
  const strictSchema = validateStrictResponseSchema(compiled.responseSchema);
  const outputBudget = calculateAssessmentOutputBudget({
    documentType,
    blueprint,
    responseSchema: compiled.responseSchema,
    requestedQuestionCount: selectionDiagnostics.requestedQuestionCount,
  });
  const structuredRequest = buildStructuredRequest({
    compiled,
    pack,
    model,
    selectionDiagnostics,
    outputBudget,
  });
  const contributionCharacters = compiled.estimatedPromptSize.groundingCharacters;
  return {
    ...base,
    status: strictSchema.ok ? "READY" : "BLOCKED",
    lessonId,
    groundingPackStatus: "HIT",
    groundingPack: {
      ...(pack.packKey ? { packKey: pack.packKey } : {}),
      lessonId: pack.lessonId,
      lessonTitle: pack.lessonTitle,
      physicalPages: [...pack.physicalPages],
      printedPages: [...(pack.printedPages ?? [])],
      contributionCharacters,
    },
    blueprint,
    promptCompilerVersion,
    qualityValidatorVersion,
    responseSchemaVersion: assessmentResponseSchemaVersion,
    strictSchemaStatus: strictSchema.ok ? "PASS" : "FAIL",
    strictSchemaErrors: strictSchema.errors,
    outputBudget,
    promptEstimate: compiled.estimatedPromptSize,
    estimatedPromptSize:compiled.estimatedPromptSize,
    styleVersions:compiled.styleVersions,
    structuredRequest,
    request:structuredRequest,
    strictSchemaConformance:strictSchema.ok?"PASS":"FAIL",
    compiledPromptPreview:{systemInstructions:compiled.systemInstructions,generationInstructions:compiled.generationInstructions,groundingContext:compiled.groundingContext,responseSchema:compiled.responseSchema},
    blockers: strictSchema.ok ? [] : strictSchema.errors,
    modelCalls: 0,
  };
}

export const grade8ScienceWorksheetRequest: TeacherWorksheetRequest = {
  task: "worksheet",
  documentType: "worksheet",
  selection: {
    gradeId: "grade-08",
    subjectId: "science",
    semester: 1,
    assignmentId: "official-375efc827963afb6f9",
    unitId: "unit-01",
    lessonId: "lesson-01-01",
  },
  config: {...defaultConfig("worksheet", "lesson-01-01"),target:13,rows:defaultConfig("worksheet","lesson-01-01").rows.map(r=>({...r,enabled:r.type!=="problem",count:r.type==="mcq"?4:3,marks:r.type==="short"?2:1}))},
  schoolName: "مدرسة البنات الثانوية",
  teacherName: "أ. فاطمة الزهراء",
  classSection: "العاشر أ",
  academicYear: "2026/2027",
}

export const grade8ScienceWorksheetPackLookup: (lessonId: string) =>
  | { status: "HIT"; pack: GroundingPack }
  | { status: "MISS"; reason: string; code?: string } = (lessonId) =>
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

export const grade8ScienceWorksheetReadiness: (lessonId: string) =>
  | { lessonGroundingReady: boolean; activationReady?: boolean; sourcePages?: number[] }
  | undefined = (lessonId) =>
  lessonId === lesson01GroundingPack.lessonId
    ? { lessonGroundingReady: true, activationReady: false, sourcePages: [...lesson01GroundingPack.physicalPages] }
    : undefined;


export const grade8WorksheetTeacherRequest=grade8ScienceWorksheetRequest;
export const grade8WorksheetLiveRouteDryRun=planTeacherWorksheetGeneration({request:grade8WorksheetTeacherRequest,lookup:grade8ScienceWorksheetPackLookup});
