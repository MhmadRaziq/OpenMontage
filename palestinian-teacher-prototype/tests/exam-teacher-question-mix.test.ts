import assert from "node:assert/strict";
import test from "node:test";
import {
  grade8ScienceMonthlyExamRequest,
  lesson01GroundingPack,
  planMonthlyExamLiveRoute,
  runAssessmentValidationGates,
  type MonthlyExamLiveRouteDryRun,
  type TeacherMonthlyExamRequest,
} from "../src/assessment-generation/index.ts";
import { monthlyExactMixResponse } from "./fixtures/monthly-exact-mix-response.ts";
import { validateResponseSchema } from "../src/assessment-generation/response-gates.ts";
import type { CompiledAssessmentPrompt } from "../src/assessment-generation/compiler/compilerTypes.ts";
import { adaptGeneratedAssessmentToArtifact } from "../src/document-engine/structured-adapter.ts";
import { assessmentScope, schoolAssessmentConfig, type SchoolAssessmentType } from "../src/assessment-style/school-assessments.ts";
import { defaultConfig } from "../src/lib/generation.ts";
import { evaluateGenerationQuality } from "../src/lib/generation-quality.ts";
import { initialState } from "../src/lib/storage.ts";
import type { MixRow } from "../src/types.ts";
import type { GeneratedAssessmentResponse } from "../src/assessment-generation/validators/qualityTypes.ts";

/** The evidence ref every synthetic question cites; it exists in the frozen pack. */
const ref = "lesson-01-01:concept:compound";
const sectionTitle = ["اختر الإجابة الصحيحة", "أجب عن الأسئلة الآتية", "حل المسائل والتطبيقات"];
const questionTypeOf: Record<string, string> = {
  mcq: "mcq",
  true_false: "true_false",
  short: "short_answer",
  problem: "calculation",
};

function requestFor(documentType: SchoolAssessmentType, rows: MixRow[], target: number): TeacherMonthlyExamRequest {
  return {
    task: "exam",
    documentType,
    selection: {
      gradeId: "grade-08",
      subjectId: "science",
      semester: 1,
      assignmentId: "official-375efc827963afb6f9",
      unitId: "unit-01",
      lessonId: "lesson-01-01",
    },
    config: {
      ...defaultConfig("exam", "lesson-01-01"),
      rows: structuredClone(rows),
      target,
      duration: 60,
      difficulty: "متوازن",
      instructions: "",
      approach: "تلقائي",
      lessonIds: ["lesson-01-01"],
    },
  };
}

/** The mix the teacher selected on the reported failing final exam. */
const reportedMix: MixRow[] = [
  { type: "mcq", enabled: true, count: 10, marks: 1 },
  { type: "true_false", enabled: false, count: 5, marks: 1 },
  { type: "short", enabled: true, count: 5, marks: 3 },
  { type: "problem", enabled: true, count: 3, marks: 5 },
];

const reportedRequest = requestFor("final_exam", reportedMix, 40);
const reportedPlan = planMonthlyExamLiveRoute({ request: reportedRequest, enabled: true });

function mixResponse(plan: MonthlyExamLiveRouteDryRun): GeneratedAssessmentResponse {
  const rows = plan.teacherRequest.config.rows.filter((row) => row.enabled);
  return {
    metadata: {
      title: "اختبار نهائي في العلوم",
      documentType: plan.blueprint!.documentType,
      totalMarks: plan.teacherRequest.config.target,
      durationMinutes: plan.teacherRequest.config.duration,
      sourceLessonIds: ["lesson-01-01"],
    },
    sections: rows.map((row, sectionIndex) => {
      const type = questionTypeOf[row.type]!;
      return {
        id: `exam-section-${sectionIndex + 1}`,
        title: sectionTitle[sectionIndex] ?? `السؤال ${sectionIndex + 1}`,
        purpose: "أسئلة مستندة إلى المادة المصدرية.",
        marks: row.count * row.marks,
        evidenceRefs: [ref],
        questions: Array.from({ length: row.count }, (_, item) => ({
          id: `q-${sectionIndex}-${item}`,
          kind: type,
          questionType: type,
          prompt: `بند مصدرى رقم ${sectionIndex + 1}-${item + 1} عن المجهر المركب وتركيبته.`,
          problemStatement: null,
          marks: row.marks,
          options: row.type === "mcq" ? ["العدسة الشيئية", "العدسة العينية", "المikanism", "الحزمة"] : null,
          expectedAnswer: row.type === "true_false" ? "صحيح" : row.type === "mcq" ? "العدسة الشيئية" : "الإجابة المستندة إلى المصدر.",
          rubric: [{ point: "نقطة تصحيح مستندة إلى المادة المصدرية.", marks: row.marks }],
          evidenceRefs: [ref],
          cognitiveLevel: "understanding",
          difficulty: "balanced",
          visualRef: null,
          comparisonSubjects: null,
          comparisonDimensions: null,
          parts: [],
          items: [],
        })),
      };
    }),
  } as GeneratedAssessmentResponse;
}

test("a live exam compiles the teacher's selected families, counts and marks as its structure", () => {
  assert.equal(reportedPlan.status, "READY");
  assert.deepEqual(reportedPlan.blockers, []);
  assert.equal(reportedPlan.exactQuestionMix, true);
  assert.ok(reportedPlan.devDiagnostics.includes("TEACHER_QUESTION_MIX_APPLIED"));
  assert.equal(reportedPlan.strictSchemaStatus, "PASS");
  assert.equal(reportedPlan.teacherSelection.requestedQuestionCount, 18);
  assert.equal(reportedPlan.teacherSelection.requestedMarks, 40);

  const blueprint = reportedPlan.blueprint!;
  assert.equal(blueprint.documentType, "final_exam");
  assert.equal(blueprint.totalMarks, 40);
  assert.deepEqual(blueprint.sections.map((section) => [section.id, section.marks]), [
    ["exam-section-1", 10],
    ["exam-section-2", 15],
    ["exam-section-3", 15],
  ]);
  assert.deepEqual(blueprint.sections.map((section) => section.questionTypeTargets.map((target) => target.type)), [
    ["mcq"],
    ["short_answer", "definition", "explanation", "comparison"],
    ["calculation", "word_problem", "multi_step_calculation"],
  ]);
  assert.equal(blueprint.sections.reduce((sum, section) => sum + section.marks, 0), 40);

  const instructions = reportedPlan.compiledPromptPreview!.generationInstructions;
  assert.match(instructions, /"requiredQuestionMix"/u);
  assert.match(instructions, /"exactMixRule"/u);
  assert.match(instructions, /"teacherPreferences"/u);
  const mix = JSON.parse(instructions.slice(instructions.indexOf("{")))
    .structure.requiredQuestionMix as { type: string; count: number; marks: number; sectionId: string }[];
  assert.deepEqual(mix.map(({ type, count, marks }) => ({ type, count, marks })), [
    { type: "mcq", count: 10, marks: 1 },
    { type: "short", count: 5, marks: 3 },
    { type: "problem", count: 3, marks: 5 },
  ]);
  assert.deepEqual(mix.map((entry) => entry.sectionId), ["exam-section-1", "exam-section-2", "exam-section-3"]);
});

test("the compiled schema enforces the selected mix and rejects every deviation", () => {
  const schema = reportedPlan.compiledPromptPreview!.responseSchema;
  const sections = (schema.properties as Record<string, any>).sections;
  assert.equal(sections.minItems, 3);
  assert.equal(sections.maxItems, 3);

  const good = mixResponse(reportedPlan);
  assert.deepEqual(validateResponseSchema(good, schema), { ok: true, errors: [] });

  // A disabled family can never enter the document.
  const disabled = structuredClone(good);
  disabled.sections.splice(1, 0, { ...structuredClone(disabled.sections[0]!), id: "exam-section-extra" });
  assert.equal(validateResponseSchema(disabled, schema).ok, false);

  // Counts and per-question marks are fixed by the teacher.
  const extraQuestion = structuredClone(good);
  extraQuestion.sections[1]!.questions!.push(structuredClone(extraQuestion.sections[1]!.questions![0]!));
  assert.equal(validateResponseSchema(extraQuestion, schema).ok, false);

  const wrongMarks = structuredClone(good);
  wrongMarks.sections[2]!.questions![0]!.marks = 3;
  assert.equal(validateResponseSchema(wrongMarks, schema).ok, false);

  const wrongType = structuredClone(good);
  Object.assign(wrongType.sections[0]!.questions![0]!, { kind: "true_false", questionType: "true_false", options: null, expectedAnswer: "صحيح" });
  assert.equal(validateResponseSchema(wrongType, schema).ok, false);

  const wrongSection = structuredClone(good);
  wrongSection.sections[0]!.id = "monthly-knowledge";
  assert.equal(validateResponseSchema(wrongSection, schema).ok, false);

  const wrongTotal = structuredClone(good);
  wrongTotal.metadata!.totalMarks = 20;
  assert.equal(validateResponseSchema(wrongTotal, schema).ok, false);
});

test("the adapted exam keeps the teacher's families, counts and 40-mark total", () => {
  const adapted = adaptGeneratedAssessmentToArtifact(mixResponse(reportedPlan), lesson01GroundingPack, {
    title: "اختبار نهائي في العلوم",
    instructions: "أجب عن الأسئلة الآتية بخط واضح.",
    lessonId: "lesson-01-01",
  });
  assert.deepEqual(adapted.questions.map((question) => question.type), [
    ...Array(10).fill("mcq"),
    ...Array(5).fill("short"),
    ...Array(3).fill("problem"),
  ]);
  assert.deepEqual(adapted.questions.map((question) => question.marks), [
    ...Array(10).fill(1),
    ...Array(5).fill(3),
    ...Array(3).fill(5),
  ]);
  assert.equal(adapted.questions.reduce((sum, question) => sum + question.marks, 0), 40);
  assert.deepEqual([...new Set(adapted.questions.map((question) => question.activitySectionId))], [
    "exam-section-1", "exam-section-2", "exam-section-3",
  ]);

  const artifact = {
    ...initialState().artifacts[0],
    ...adapted,
    type: "exam" as const,
    target: 40,
    duration: 60,
    difficulty: "متوازن",
    approach: "تلقائي",
    creationConfig: reportedRequest.config,
    generationMeta: { ...initialState().artifacts[0].generationMeta!, mode: "real" as const },
  };
  const context = {
    config: reportedRequest.config,
    packs: [lesson01GroundingPack],
    lessonIds: ["lesson-01-01"],
    documentType: "final_exam",
    structured: true,
    exactQuestionMix: true,
  };
  const issues = evaluateGenerationQuality(artifact, context).report.issuesFound;
  assert.ok(!issues.some((issue) => issue.code === "requested_question_mix_mismatch"));
  assert.ok(!issues.some((issue) => issue.code === "marks_total_mismatch"));

  const drifted = structuredClone(artifact);
  drifted.questions[0]!.type = "true_false";
  assert.ok(evaluateGenerationQuality(drifted, context).report.issuesFound.some(
    (issue) => issue.code === "requested_question_mix_mismatch" && issue.severity === "BLOCK",
  ));
});

test("daily exams reuse the monthly document profile while keeping their own selected mix", () => {
  const policyRows = schoolAssessmentConfig("daily_exam",
    assessmentScope({ gradeId: "grade-08", subjectId: "science" }),
    defaultConfig("exam", "lesson-01-01")).rows;
  const request = requestFor("daily_exam", policyRows, 10);
  const plan = planMonthlyExamLiveRoute({ request, enabled: true });
  assert.equal(plan.status, "READY");
  assert.equal(plan.documentType, "daily_exam");
  assert.equal(plan.exactQuestionMix, true);
  assert.equal(plan.blueprint!.documentType, "monthly_exam");
  assert.equal(plan.blueprint!.totalMarks, 10);
  assert.deepEqual(plan.blueprint!.sections.map((section) => section.marks), [4, 2, 4]);
  assert.equal(mixResponse(plan).metadata!.documentType, "monthly_exam");
  assert.equal(validateResponseSchema(mixResponse(plan), plan.compiledPromptPreview!.responseSchema).ok, true);
});

test("the live response gates accept an exact-mix exam and reconcile every mark", () => {
  const request = requestFor("final_exam", [
    { type: "mcq", enabled: true, count: 2, marks: 2 },
    { type: "true_false", enabled: false, count: 5, marks: 1 },
    { type: "short", enabled: true, count: 1, marks: 3 },
    { type: "problem", enabled: true, count: 1, marks: 4 },
  ], 11);
  request.config.duration = 30;
  const plan = planMonthlyExamLiveRoute({ request, enabled: true });
  assert.equal(plan.status, "READY");
  assert.equal(plan.exactQuestionMix, true);
  const question = (over: Record<string, unknown>) => ({
    id: "q", kind: "short_answer", questionType: "short_answer",
    prompt: "بند مصدرى مستند إلى المادة.", problemStatement: null, marks: 1,
    options: null, expectedAnswer: "الإجابة المصدرية.",
    rubric: [{ point: "نقطة تصحيح مستندة إلى المصدر.", marks: 1 }],
    evidenceRefs: [ref], cognitiveLevel: "understanding", difficulty: "balanced",
    visualRef: null, comparisonSubjects: null, comparisonDimensions: null, parts: [], items: [],
    ...over,
  });
  const response = {
    metadata: {
      title: "اختبار نهائي", documentType: "final_exam", totalMarks: 11, durationMinutes: 30,
      sourceLessonIds: ["lesson-01-01"],
    },
    sections: [
      {
        id: "exam-section-1", title: "اختر الإجابة الصحيحة", purpose: "خيارات مصدرية.", marks: 4,
        evidenceRefs: ["lesson-01-01:concept:compound"],
        questions: [
          question({
            id: "mcq-1", kind: "mcq", questionType: "mcq", marks: 2,
            prompt: "أي العدسات تُستعمل للتكبير في المجهر المركب؟",
            options: ["العدسة الشيئية", "العدسة العينية", "عدسة المكبرة اليدوية", "عدسة النظارة"],
            expectedAnswer: "العدسة الشيئية",
            rubric: [{ point: "ذكر العدسة الشيئية.", marks: 2 }],
            evidenceRefs: ["lesson-01-01:concept:compound", "lesson-01-01:definition:1"],
            cognitiveLevel: "knowledge", difficulty: "easy",
          }),
          question({
            id: "mcq-2", kind: "mcq", questionType: "mcq", marks: 2,
            prompt: "على أي شيء يعتمد المجهر الإلكتروني في عمله؟",
            options: ["حزمة إلكترونات", "حزمة بروتونات", "حزمة نيوترونات", "حزمة فوتونات"],
            expectedAnswer: "حزمة إلكترونات",
            rubric: [{ point: "ذكر حزمة الإلكترونات.", marks: 2 }],
            evidenceRefs: ["lesson-01-01:concept:electron"],
            cognitiveLevel: "understanding", difficulty: "balanced",
          }),
        ],
      },
      {
        id: "exam-section-2", title: "أجب عن الأسئلة الآتية", purpose: "إجابات قصيرة.", marks: 3,
        evidenceRefs: ["lesson-01-01:relationship:1"],
        questions: [question({
          id: "short-1", marks: 3,
          prompt: "علل: كيف يُحسب مقدار التكبير الكلي في المجهر المركب؟",
          expectedAnswer: "بضرب مقدارَي تكبير العدسة العينية والعدسة الشيئية.",
          rubric: [{ point: "ذكر عملية الضرب.", marks: 2 }, { point: "اسم العدستين.", marks: 1 }],
          evidenceRefs: ["lesson-01-01:relationship:1"],
          cognitiveLevel: "application", difficulty: "balanced",
        })],
      },
      {
        id: "exam-section-3", title: "حل المسائل والتطبيقات", purpose: "تطبيق حسابي.", marks: 4,
        evidenceRefs: ["lesson-01-01:notation:3"],
        questions: [question({
          id: "problem-1", kind: "calculation", questionType: "calculation", marks: 4,
          prompt: "احسب مقدار التكبير الكلي عندما كانت العدسة العينية ١٥× والعدسة الشيئية ٤٠×.",
          expectedAnswer: "٦٠٠ مرة.",
          rubric: [{ point: "عملية الضرب.", marks: 2 }, { point: "الناتج الصحيح.", marks: 2 }],
          evidenceRefs: ["lesson-01-01:notation:3", "lesson-01-01:concept:compound"],
          cognitiveLevel: "application", difficulty: "balanced",
        })],
      },
    ],
  } as unknown as GeneratedAssessmentResponse;

  assert.equal(validateResponseSchema(response, plan.compiledPromptPreview!.responseSchema).ok, true);
  const gates = runAssessmentValidationGates({
    response,
    compiledPrompt: { responseSchema: plan.compiledPromptPreview!.responseSchema } as CompiledAssessmentPrompt,
    blueprint: plan.blueprint!,
    groundingPack: lesson01GroundingPack,
    grade: 8,
    subject: "science",
    requestedMarks: 11,
    requestedDuration: 30,
    requestedQuestionCount: plan.teacherSelection.requestedQuestionCount,
  });
  assert.notEqual(gates.status, "FAIL", JSON.stringify(gates.findings.filter((entry) => entry.severity === "FAIL")));
  assert.deepEqual(gates.documentErrors, []);
  assert.equal(gates.stage, "complete");
});

test("a live monthly exam passes the response gates and the Quality Engine on its selected mix", () => {
  const plan = planMonthlyExamLiveRoute({ request: grade8ScienceMonthlyExamRequest, enabled: true });
  assert.equal(plan.status, "READY");
  assert.equal(plan.exactQuestionMix, true);
  assert.equal(plan.blueprint!.sections.length, 4);
  const response = monthlyExactMixResponse() as GeneratedAssessmentResponse;
  assert.equal(validateResponseSchema(response, plan.compiledPromptPreview!.responseSchema).ok, true);
  const gates = runAssessmentValidationGates({
    response,
    compiledPrompt: { responseSchema: plan.compiledPromptPreview!.responseSchema } as CompiledAssessmentPrompt,
    blueprint: plan.blueprint!,
    groundingPack: lesson01GroundingPack,
    grade: 8,
    subject: "science",
    requestedMarks: grade8ScienceMonthlyExamRequest.config.target,
    requestedDuration: grade8ScienceMonthlyExamRequest.config.duration,
    requestedQuestionCount: plan.teacherSelection.requestedQuestionCount,
  });
  assert.notEqual(gates.status, "FAIL", JSON.stringify(gates.findings.filter((entry) => entry.severity === "FAIL")));
  assert.deepEqual(gates.documentErrors, []);

  const adapted = adaptGeneratedAssessmentToArtifact(response, lesson01GroundingPack, {
    title: "اختبار شهري: المجاهر",
    instructions: "أجب عن الأسئلة الآتية بخط واضح.",
    lessonId: "lesson-01-01",
  });
  const base = initialState().artifacts[0]!;
  const artifact = {
    ...base,
    ...adapted,
    type: "exam" as const,
    scope: { ...base.scope, lessonIds: ["lesson-01-01"], subjectId: "science", gradeId: "grade-08" },
    target: grade8ScienceMonthlyExamRequest.config.target,
    duration: grade8ScienceMonthlyExamRequest.config.duration,
    difficulty: grade8ScienceMonthlyExamRequest.config.difficulty,
    approach: grade8ScienceMonthlyExamRequest.config.approach,
    creationConfig: grade8ScienceMonthlyExamRequest.config,
    generationMeta: { ...base.generationMeta!, mode: "real" as const },
  };
  const issues = evaluateGenerationQuality(artifact, {
    config: grade8ScienceMonthlyExamRequest.config,
    packs: [lesson01GroundingPack],
    lessonIds: ["lesson-01-01"],
    documentType: "monthly_exam",
    structured: true,
    exactQuestionMix: true,
  }).report.issuesFound;
  assert.ok(!issues.some((issue) => issue.code === "requested_question_mix_mismatch"), JSON.stringify(issues));
  assert.ok(!issues.some((issue) => issue.code === "marks_total_mismatch"), JSON.stringify(issues));
});

test("Practical Training keeps its source-grounded task blueprint instead of a uniform mix", () => {
  const practicalPack = { ...lesson01GroundingPack, lessonId: "lesson-11-01", lessonTitle: "المتغيرات البرمجية" };
  const request: TeacherMonthlyExamRequest = {
    task: "exam",
    documentType: "monthly_exam",
    selection: { gradeId: "grade-11", subjectId: "subject-practical-training", semester: 1, assignmentId: "official-375efc827963afb6f9", lessonId: "lesson-11-01" },
    config: {
      ...defaultConfig("exam", "lesson-11-01"),
      rows: [
        { type: "mcq", enabled: false, count: 0, marks: 0 },
        { type: "true_false", enabled: false, count: 0, marks: 0 },
        { type: "short", enabled: false, count: 0, marks: 0 },
        { type: "problem", enabled: true, count: 4, marks: 10 },
      ],
      target: 40,
      duration: 60,
      difficulty: "متوازن",
      instructions: "",
      approach: "تلقائي",
      lessonIds: ["lesson-11-01"],
    },
  };
  const plan = planMonthlyExamLiveRoute({
    request,
    enabled: true,
    readiness: () => ({ lessonGroundingReady: true }),
    lookup: () => ({ status: "HIT", pack: practicalPack, cacheStatus: "VALID", packValid: true, identityMatches: true, sourcePages: [...practicalPack.physicalPages] }),
  });
  assert.equal(plan.status, "READY");
  assert.equal(plan.exactQuestionMix, false);
  assert.ok(!plan.devDiagnostics.includes("TEACHER_QUESTION_MIX_APPLIED"));
  assert.ok(plan.blueprint!.sections.every((section) => section.id.startsWith("practical-program-")));
  assert.equal(plan.blueprint!.sections.length, 4);
});