import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  createAssessmentBlueprint,
  lesson01AssessmentMetadata,
  lesson01BlueprintFixtures,
  palestinianSchoolV1,
} from "../src/assessment-style/index.ts";
import type { AssessmentBlueprint, CognitiveLevel, Difficulty } from "../src/assessment-style/index.ts";
import {
  compileAssessmentPrompt,
  grade8ScienceCompiledPrompts,
  grade8SciencePromptInputs,
  grade8ScienceTokenEfficiencyReport,
  legacyWorksheetResponse,
  lesson01GroundingPack,
  promptCompilerVersion,
  qualityValidatorVersion,
  validatePedagogicalQuality,
} from "../src/assessment-generation/index.ts";
import type {
  GeneratedAssessmentResponse,
  GeneratedQuestion,
  PedagogicalQualityReport,
  QualityFinding,
} from "../src/assessment-generation/index.ts";
import { assessmentFixtures, demoAssessmentProfile } from "../src/document-engine/fixtures.ts";
import { renderAssessmentDocument } from "../src/document-engine/renderer.ts";

const conceptIds = [
  "leeuwenhoek", "compound", "hooke_cells", "pond_organisms",
  "plant_cells", "dissecting", "electron", "model",
];
const difficulties: Difficulty[] = ["easy", "balanced", "challenging"];
const kinds = ["short_answer", "mcq", "true_false", "calculation", "explanation", "procedure", "comparison"];

function rubricFor(marks: number, index: number) {
  return Array.from({ length: marks }, (_, pointIndex) => ({
    point: `نقطة التصحيح ${index + 1}.${pointIndex + 1} للطالب`,
    marks: 1,
  }));
}

/** Deterministic valid response used as a baseline for negative quality tests. */
export function buildValidResponse(blueprint: AssessmentBlueprint): GeneratedAssessmentResponse {
  let questionIndex = 0;
  const sections = blueprint.sections.map((section) => {
    const questions: GeneratedQuestion[] = [];
    for (const target of section.cognitiveTargets.filter((entry) => entry.marks > 0)) {
      const index = questionIndex;
      questionIndex += 1;
      const kind = kinds[index % kinds.length]!;
      const conceptId = conceptIds[index % conceptIds.length]!;
      const isMcq = kind === "mcq";
      const question: GeneratedQuestion = {
        id: `${section.id}-q${index + 1}`,
        kind,
        questionType: kind,
        prompt: `السؤال رقم ${index + 1}: أجب بما يطابق المادة المصدرية حول المجاهر والعينات؟`,
        marks: target.marks,
        options: isMcq
          ? ["المجهر المركب", "المجهر التشريحي", "المجهر الإلكتروني"]
          : undefined,
        expectedAnswer: isMcq ? "المجهر المركب" : "إجابة مستندة إلى المادة المصدرية",
        rubric: rubricFor(target.marks, index),
        evidenceRefs: [
          `lesson-01-01:concept:${conceptId}`,
          `lesson-01-01:objective:${(index % 4) + 1}`,
          `lesson-01-01:page:${8 + (index % 6)}`,
        ],
        cognitiveLevel: target.level as CognitiveLevel,
        difficulty: difficulties[index % difficulties.length],
      };
      questions.push(question);
    }
    return {
      id: section.id,
      title: section.titleAr,
      marks: questions.reduce((sum, question) => sum + question.marks, 0),
      questions,
    };
  });
  return {
    metadata: {
      title: "ورقة عمل: المجاهر",
      documentType: blueprint.documentType,
      totalMarks: blueprint.totalMarks,
      durationMinutes: blueprint.suggestedDuration,
      sourceLessonIds: ["lesson-01-01"],
    },
    sections,
  };
}

function validate(response: GeneratedAssessmentResponse, blueprint: AssessmentBlueprint): PedagogicalQualityReport {
  return validatePedagogicalQuality({
    response,
    blueprint,
    groundingPack: lesson01GroundingPack,
    grade: 8,
    subject: "science",
  });
}

function structureOf(prompt: (typeof grade8ScienceCompiledPrompts)["worksheet"]): unknown {
  const json = prompt.generationInstructions.slice(prompt.generationInstructions.indexOf("\n") + 1);
  return (JSON.parse(json) as { structure: unknown }).structure;
}

function codes(report: PedagogicalQualityReport, severity?: QualityFinding["severity"]): string[] {
  return report.findings.filter((entry) => !severity || entry.severity === severity).map((entry) => entry.code);
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

test("compiled prompt is deterministic and versioned", () => {
  const first = compileAssessmentPrompt(grade8SciencePromptInputs.worksheet);
  const second = compileAssessmentPrompt(grade8SciencePromptInputs.worksheet);
  assert.deepStrictEqual(first, second);
  assert.equal(first.compilerVersion, promptCompilerVersion);
  assert.equal(promptCompilerVersion, "palestinian-assessment-prompt-v2.1");
  assert.equal(first.styleVersions.assessmentStyleVersion, "palestinian-school-v1");
  assert.equal(first.styleVersions.subjectProfileVersion, "science-v1");
  assert.equal(first.styleVersions.documentProfileVersion, "worksheet-v2");
  assert.equal(first.styleVersions.gradeBandVersion, "grades-8-10-v1");
});

test("Grade 8 Science fixtures use blueprint-specific structure and never the universal 4/3/3 rule", () => {
  const worksheet = grade8ScienceCompiledPrompts.worksheet;
  const monthly = grade8ScienceCompiledPrompts.monthly_exam;
  const formal = grade8ScienceCompiledPrompts.formal_exam;
  const blueprintStructure = (prompt: typeof worksheet) => JSON.stringify(structureOf(prompt));
  assert.notEqual(blueprintStructure(worksheet), blueprintStructure(monthly));
  assert.notEqual(blueprintStructure(monthly), blueprintStructure(formal));
  assert.match(blueprintStructure(formal), /final-knowledge/);
  assert.doesNotMatch(blueprintStructure(worksheet), /final-knowledge/);
  const allInstructions = [worksheet, monthly, formal]
    .map((prompt) => `${prompt.systemInstructions}\n${prompt.generationInstructions}`)
    .join("\n");
  assert.doesNotMatch(allInstructions, /4 MCQ|3 True.False|3 short answer|four multiple.choice/iu);
  assert.deepEqual(
    grade8ScienceTokenEfficiencyReport.rows.map((row) => row.fixture),
    ["worksheet", "monthly_exam", "formal_exam"],
  );
  assert.equal(grade8ScienceTokenEfficiencyReport.tokenizerEndpointCalls, 0);
});

test("multi-lesson compiled prompt records each lesson's own unitId, not the scope's anchor unit", () => {
  const lesson02GroundingPack = {
    packKey: "pack-b-key",
    lessonId: "lesson-02-02",
    lessonTitle: "الدرس الثاني",
    unitId: "unit-02",
    physicalPages: [20, 21, 22],
    printedPages: [11, 12, 13],
    concepts: [],
    facts: [],
    definitions: [],
    relationships: [],
    scientificNotation: [],
    tables: [],
    figures: [],
    learningObjectivesSuggested: [],
    questionOpportunities: [],
  };
  const multiInput = {
    ...grade8SciencePromptInputs.monthly_exam,
    groundingPack: lesson01GroundingPack,
    groundingPacks: [lesson01GroundingPack, lesson02GroundingPack],
    lessons: [
      { id: "lesson-01-01", labelAr: "المجاهر" },
      { id: "lesson-02-02", labelAr: "الدرس الثاني" },
    ],
    unit: { id: "unit-01", labelAr: "الخلية والحياة" },
  };
  const compiled = compileAssessmentPrompt(multiInput);
  const grounding = compiled.groundingContext as Record<string, unknown>;
  assert.equal(grounding.scope, "multi_lesson_grounding_set");
  const lessons = grounding.lessons as Array<{ id: string; unitId: string | undefined; unitLabelAr: string | undefined }>;
  assert.deepEqual(lessons.map((l) => l.id), ["lesson-01-01", "lesson-02-02"]);
  // Each lesson keeps its own unitId; the scope's anchor unit (unit-01) must not leak to lesson-02-02.
  assert.deepEqual(lessons.map((l) => l.unitId), ["unit-01", "unit-02"]);
  assert.equal(lessons[0]!.unitLabelAr, "الخلية والحياة");
  assert.equal(lessons[1]!.unitLabelAr, "الخلية والحياة");
});

test("compiler varies subject, document and grade profiles", () => {
  const scienceTypes = JSON.stringify(structureOf(grade8ScienceCompiledPrompts.worksheet));
  const mathBlueprint = createAssessmentBlueprint({
    grade: 5,
    subject: "mathematics",
    documentType: "worksheet",
    totalMarks: 10,
    difficulty: "balanced",
    groundingSignals: lesson01AssessmentMetadata.groundingSignals,
    sourceLessonIds: ["lesson-01-01"],
  });
  const mathPrompt = compileAssessmentPrompt({
    ...grade8SciencePromptInputs.worksheet,
    blueprint: mathBlueprint,
    documentType: "worksheet",
    grade: 5,
    subject: "mathematics",
    requestedMarks: 10,
    requestedDuration: mathBlueprint.suggestedDuration,
    difficulty: mathBlueprint.difficultyTarget.level,
    assessmentStyleVersion: mathBlueprint.assessmentStyleVersion,
    subjectProfileVersion: mathBlueprint.subjectProfileVersion,
    documentProfileVersion: mathBlueprint.documentProfileVersion,
  });
  const mathStructure = JSON.stringify(structureOf(mathPrompt));
  assert.notEqual(scienceTypes, mathStructure);
  assert.match(mathStructure, /"grade":5/);
  assert.match(mathStructure, /"gradeBand":"grades-5-7"/);
  assert.equal(mathPrompt.styleVersions.subjectProfileVersion, palestinianSchoolV1.subjects.mathematics.version);
});

test("compiled grounding pack excludes raw textbook artifacts and provider credentials", () => {
  for (const prompt of Object.values(grade8ScienceCompiledPrompts)) {
    const text = JSON.stringify(prompt);
    assert.doesNotMatch(text, /OPENAI_API_KEY|api[_-]?key|bearer|authorization/iu);
    assert.doesNotMatch(text, /base64|data:image|application\/pdf|nuqta_text|ocr_text|rawTextbookData/iu);
    assert.match(text, /supplied_grounding_pack_only/);
    assert.match(text, /Every assessable claim must have valid evidence/);
  }
});

test("baseline quality report reconciles marks and keeps page coverage diagnostic", () => {
  const report = validate(buildValidResponse(lesson01BlueprintFixtures.worksheet), lesson01BlueprintFixtures.worksheet);
  assert.equal(report.validatorVersion, qualityValidatorVersion);
  assert.equal(report.counts.totalMarks, 13);
  assert.ok(!codes(report, "FAIL").includes("total_mark_mismatch"));
  assert.ok(!codes(report, "FAIL").includes("rubric_mark_mismatch"));
  assert.ok(report.pageCoverage.missingPages.includes(14));
  assert.deepEqual(
    report.findings.filter((entry) => entry.code === "page_coverage_diagnostic").map((entry) => entry.severity),
    ["WARNING"],
  );
  assert.ok(!codes(report, "FAIL").some((code) => code.includes("page")));
});

test("unsupported evidence fails validation", () => {
  const response = buildValidResponse(lesson01BlueprintFixtures.worksheet);
  const question = response.sections[0]!.questions![0]!;
  question.evidenceRefs = ["lesson-01-01:concept:not_in_pack"];
  const report = validate(response, lesson01BlueprintFixtures.worksheet);
  assert.ok(codes(report, "FAIL").includes("unsupported_evidence_ref"));
  assert.ok(report.status === "FAIL");
});

test("near-duplicate questions are detected", () => {
  const response = buildValidResponse(lesson01BlueprintFixtures.worksheet);
  const section = response.sections[0]!;
  section.questions!.push(clone(section.questions![0]!));
  const report = validate(response, lesson01BlueprintFixtures.worksheet);
  assert.ok(codes(report).includes("duplicate_question"));
});

test("bad MCQ distractors and invalid answer structure are detected", () => {
  const distractorResponse = buildValidResponse(lesson01BlueprintFixtures.worksheet);
  const distractorQuestion = distractorResponse.sections[0]!.questions!.find((question) => question.kind === "mcq")!;
  distractorQuestion.options = ["المجهر المركب", "قمر صناعي", "مريخ"];
  const distractorReport = validate(distractorResponse, lesson01BlueprintFixtures.worksheet);
  assert.ok(codes(distractorReport, "FAIL").includes("absurd_distractor"));

  const answerResponse = buildValidResponse(lesson01BlueprintFixtures.worksheet);
  const answerQuestion = answerResponse.sections[0]!.questions!.find((question) => question.kind === "mcq")!;
  answerQuestion.expectedAnswer = "لا توجد إجابة";
  const answerReport = validate(answerResponse, lesson01BlueprintFixtures.worksheet);
  assert.ok(codes(answerReport, "FAIL").includes("correct_answer_not_in_options"));
});

test("open response without a rubric fails", () => {
  const response = buildValidResponse(lesson01BlueprintFixtures.worksheet);
  const openQuestion = response.sections[0]!.questions!.find((question) => question.kind === "short_answer")!;
  delete openQuestion.rubric;
  const report = validate(response, lesson01BlueprintFixtures.worksheet);
  assert.ok(codes(report, "FAIL").includes("missing_rubric"));
});

test("cognitive imbalance and limited diversity are detected", () => {
  const response = buildValidResponse(lesson01BlueprintFixtures.formal_exam);
  for (const section of response.sections) {
    for (const question of section.questions ?? []) question.cognitiveLevel = "knowledge";
  }
  const report = validate(response, lesson01BlueprintFixtures.formal_exam);
  const imbalance = codes(report).filter((code) => code === "cognitive_imbalance" || code === "cognitive_level_missing");
  assert.ok(imbalance.length > 0);

  const lowDiversity = buildValidResponse(lesson01BlueprintFixtures.worksheet);
  for (const section of lowDiversity.sections) {
    for (const question of section.questions ?? []) {
      question.kind = "short_answer";
      question.questionType = "short_answer";
    }
  }
  const diversityReport = validate(lowDiversity, lesson01BlueprintFixtures.worksheet);
  assert.ok(codes(diversityReport, "WARNING").includes("limited_type_diversity"));
});

test("legacy worksheet validator findings are read-only and advisory only", () => {
  const report = validatePedagogicalQuality({
    response: structuredClone(legacyWorksheetResponse),
    blueprint: lesson01BlueprintFixtures.worksheet,
    groundingPack: lesson01GroundingPack,
    grade: 8,
    subject: "science",
    strictRubric: false,
    strictStructure: false,
    strictDistractors: false,
  });
  assert.equal(report.status, "WARNING");
  assert.equal(codes(report, "FAIL").length, 0);
  assert.ok(report.qualityScore.total > 0 && report.qualityScore.total <= 100);
});

test("legacy teacher and student rendering is unchanged by compiler fixtures", () => {
  const beforeStudent = renderAssessmentDocument(assessmentFixtures.worksheet, "STUDENT", demoAssessmentProfile);
  const beforeTeacher = renderAssessmentDocument(assessmentFixtures.worksheet, "TEACHER", demoAssessmentProfile);
  void grade8ScienceCompiledPrompts;
  const afterStudent = renderAssessmentDocument(assessmentFixtures.worksheet, "STUDENT", demoAssessmentProfile);
  const afterTeacher = renderAssessmentDocument(assessmentFixtures.worksheet, "TEACHER", demoAssessmentProfile);
  assert.equal(afterStudent, beforeStudent);
  assert.equal(afterTeacher, beforeTeacher);
  assert.doesNotMatch(afterStudent, /lesson-01-01:concept:/);
  assert.doesNotMatch(afterTeacher, /lesson-01-01:fact:/);
});

test("dev prompt preview exposes inspection data but no credentials", () => {
  const preview = readFileSync("src/features/PromptPreview.tsx", "utf8");
  assert.match(preview, /AssessmentBlueprint/);
  assert.match(preview, /responseSchema/);
  assert.match(preview, /estimatedPromptSize/);
  assert.match(preview, /styleVersions/);
  assert.doesNotMatch(preview, /import\.meta\.env|process\.env|OPENAI_API_KEY|api[_-]?key|fetch\s*\(/iu);
  const main = readFileSync("src/main.tsx", "utf8");
  assert.match(main, /\/dev\/prompt-preview/);
});

test("compiler and validators make zero provider calls", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => {
    throw new Error("Network call attempted from offline compiler");
  }) as typeof fetch;
  try {
    compileAssessmentPrompt(grade8SciencePromptInputs.monthly_exam);
    validate(buildValidResponse(lesson01BlueprintFixtures.worksheet), lesson01BlueprintFixtures.worksheet);
  } finally {
    globalThis.fetch = originalFetch;
  }

  const files: string[] = [];
  const walk = (directory: string) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith(".ts")) files.push(path);
    }
  };
  walk("src/assessment-generation");
  assert.ok(files.length > 0);
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    if (file.endsWith("monthly-exam-dry-run.ts")) {
      // The offline monthly report names stopped provider boundaries and records zero counters.
      assert.doesNotMatch(source, /\bfetch\s*\(|OPENAI_API_KEY|openai|reserveBudget|openAIPilotStore/iu, file);
      assert.match(source, /lunaCalls: 0/);
      assert.match(source, /terraCalls: 0/);
      assert.match(source, /"luna_call"/);
      assert.match(source, /"terra_call"/);
      continue;
    }
    assert.doesNotMatch(source, /\bfetch\s*\(|OPENAI_API_KEY|openai|luna|terra/iu, file);
  }
});
