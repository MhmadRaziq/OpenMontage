import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  calculateAssessmentOutputBudget,
  grade8ScienceMonthlyExamDryRun,
  grade8ScienceMonthlyExamResponse,
  grade8WorksheetLiveRouteDryRun,
  lesson01GroundingPack,
  monthlyExamPromptCompilerVersion,
  monthlyExamQualityValidatorVersion,
  promptCompilerVersion,
  qualityValidatorVersion,
  runAssessmentValidationGates,
  validateResponseSchema,
  validateStrictResponseSchema,
  validateVisualReferences,
} from "../src/assessment-generation/index.ts";
import { resolveMonthlyExamBlueprint } from "../src/assessment-style/monthly-exam.ts";
import { buildMonthlyExamDocument, reconcileMonthlyExamResponse } from "../src/document-engine/monthly-exam-document.ts";
import { adaptArtifactToAssessmentDocument } from "../src/document-engine/adapter.ts";
import { renderAssessmentDocument } from "../src/document-engine/renderer.ts";
import { demoAssessmentProfile, reviewedWorksheetArtifact } from "../src/document-engine/fixtures.ts";
import {
  assessmentEngineApplies,
  monthlyExamLiveGenerationBlocked,
  monthlyExamLiveGenerationEnabled,
  monthlyExamLiveGenerationEnabledFromEnv,
} from "../server/curriculum/assessment-route.ts";

const report = grade8ScienceMonthlyExamDryRun;
const document = buildMonthlyExamDocument({
  response: grade8ScienceMonthlyExamResponse,
  groundingPack: lesson01GroundingPack,
  profile: demoAssessmentProfile,
});
const student = renderAssessmentDocument(document, "STUDENT", demoAssessmentProfile);
const teacher = renderAssessmentDocument(document, "TEACHER", demoAssessmentProfile);

test("monthly blueprint is derived from teacher marks and duration with science cognitive guidance", () => {
  const blueprint = resolveMonthlyExamBlueprint({
    grade: 8,
    subject: "science",
    documentType: "monthly_exam",
    totalMarks: 20,
    difficulty: "balanced",
    durationMinutes: 35,
    groundingSignals: ["concept", "fact", "definition", "diagram", "visual", "calculation", "comparison"],
    sourceLessonIds: ["lesson-01-01"],
  });
  assert.equal(blueprint.totalMarks, 20);
  assert.equal(blueprint.suggestedDuration, 35);
  assert.deepEqual(blueprint.sections.map((section) => section.marks), [6, 8, 6]);
  const shares = Object.fromEntries(blueprint.cognitiveTargets.map((target) => [target.level, target.share]));
  assert.equal(shares.knowledge! + shares.understanding!, 0.4);
  assert.equal(shares.application, 0.3);
  assert.equal(shares.analysis, 0.3);
  assert.deepEqual(report.reconciliation.sections.map((section) => section.marks), [6, 8, 6]);
});

test("offline response passes strict schema, canonical visual validation and validation gates", () => {
  const compiled = report.compiled;
  assert.equal(compiled.compilerVersion, monthlyExamPromptCompilerVersion);
  assert.deepEqual(validateStrictResponseSchema(compiled.responseSchema), { ok: true, errors: [] });
  assert.deepEqual(validateResponseSchema(grade8ScienceMonthlyExamResponse, compiled.responseSchema), { ok: true, errors: [] });
  assert.deepEqual(validateVisualReferences(grade8ScienceMonthlyExamResponse, lesson01GroundingPack), []);
  const gates = runAssessmentValidationGates({
    response: grade8ScienceMonthlyExamResponse,
    compiledPrompt: compiled,
    blueprint: report.blueprint,
    groundingPack: lesson01GroundingPack,
    grade: 8,
    subject: "science",
    requestedMarks: 20,
    requestedDuration: 35,
  });
  assert.notEqual(gates.status, "FAIL");
  assert.equal(gates.report?.validatorVersion, monthlyExamQualityValidatorVersion);
  assert.equal(report.strictSchemaStatus, "PASS");
  assert.equal(report.responseSchemaStatus, "PASS");
  assert.equal(report.visualStatus, "PASS");
  assert.equal(report.qualityValidatorVersion, "palestinian-assessment-quality-v1");
  assert.equal(report.compilerVersion, "palestinian-assessment-prompt-v1");
});

test("dry run reports actual deterministic prompt size and output budget, never the stale 7900 value", () => {
  assert.ok(report.compiledPrompt.characters > 0);
  assert.ok(report.compiledPrompt.estimatedTokens > 0);
  assert.notEqual(report.outputBudget.outputLimit, 7900);
  const recomputed = calculateAssessmentOutputBudget({
    documentType: "monthly_exam",
    blueprint: report.blueprint,
    responseSchema: report.compiled.responseSchema,
    requestedQuestionCount: report.teacherSelection.requestedQuestionCount,
  });
  assert.deepEqual(report.outputBudget, recomputed);
  assert.equal(report.outputBudget.outputLimit, 8700);
  assert.ok(report.outputBudget.computedTokens <= report.outputBudget.outputLimit);
});

test("student and teacher documents keep exact marks, formal hierarchy and honest visual status", () => {
  assert.equal(document.template, "monthly_exam");
  assert.equal(document.metadata.totalMarks, 20);
  assert.deepEqual(document.sections.map((section) => section.title), [
    "السؤال الأول: المعرفة والفهم",
    "السؤال الثاني: التطبيق",
    "السؤال الثالث: التحليل والتفكير",
  ]);
  assert.deepEqual(reconcileMonthlyExamResponse(grade8ScienceMonthlyExamResponse).sections
    .flatMap((section) => section.questions.flatMap((question) => question.parts.map((part) => part.marks))),
  [2, 1, 3, 4, 3, 1, 3, 3]);
  assert.equal((student.match(/class="assessment-part-header"/gu) ?? []).length, 8);
  assert.equal((student.match(/class="assessment-item-label"/gu) ?? []).length, 8);
  assert.match(student, /يتكون الاختبار من \(٣\) أسئلة رئيسية تضم \(٨\) فقرات\./u);
  for (const label of [
    "دولـــــــــة فلســــــــــــطين", "وزارة التربية و التعليم العالي", "مديرية التربية والتعليم",
    "مدرسة", "اختبار شهري", "المبحث", "الصف", "الفصل الدراسي",
    "العام الدراسي", "التاريخ", "المدة الزمنية", "العلامة الكلية", "اسم الطالب", "الشعبة",
  ]) assert.ok(student.includes(label), `missing header field ${label}`);
  // The formal exam header no longer carries the unit/lesson scope row.
  assert.doesNotMatch(student, /assessment-exam-scope|الوحدة:|الدرس:/u);
  assert.match(student, /class="assessment-figure assessment-figure--grounded assessment-figure--source-text"/u);
  const examImages = student.match(/<img[^>]*>/gu) ?? [];
  assert.equal(examImages.length, 1, "only the static exam crest may be an image");
  assert.match(examImages[0]!, /class="assessment-exam-crest"/u);
  assert.match(examImages[0]!, /src="\/assets\/exam\/palestinian-emblem\.png"/u);
  assert.doesNotMatch(student, /نشاط\s*[（(]/u);
  assert.doesNotMatch(student, /الإجابة المتوقعة|سلم التصحيح|lesson-01-01:/u);
  assert.match(teacher, /الإجابة المتوقعة/u);
  assert.match(teacher, /سلم التصحيح/u);
  assert.match(teacher, /المصدر: الكتاب المدرسي/u);
  assert.doesNotMatch(teacher, /lesson-01-01:/u);
});

test("offline dry run stops before every live boundary with zero counters", () => {
  assert.equal(report.status, "READY");
  assert.deepEqual(report.blockers, []);
  assert.equal(report.providerCalls, 0);
  assert.equal(report.lunaCalls, 0);
  assert.equal(report.terraCalls, 0);
  assert.equal(report.budgetReservations, 0);
  assert.equal(report.persistence, 0);
  for (const step of [
    "grounding_regeneration", "budget_reservation", "model_request", "luna_call", "terra_call", "artifact_persistence",
  ]) assert.ok(report.stoppedBefore.includes(step));
  assert.ok(Object.values(report.renderChecks).every(Boolean));
});

test("monthly dry-run module stays pure and the server live gate follows environment", () => {
  const source = readFileSync(new URL("../src/assessment-generation/monthly-exam-dry-run.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /\bfetch\s*\(/u);
  assert.doesNotMatch(source, /reserveBudget|openAIPilotStore|provider_response_diagnostics/u);
  assert.doesNotMatch(source, /from\s+["'][^"']*(?:providers|guarded-openai|openai-ledger|assessment-route)/u);
  assert.equal(monthlyExamLiveGenerationEnabled, monthlyExamLiveGenerationEnabledFromEnv());
  assert.equal(monthlyExamLiveGenerationBlocked("monthly_exam"), true);
  assert.equal(monthlyExamLiveGenerationBlocked("worksheet"), false);
  assert.equal(assessmentEngineApplies({ context: { task: "monthly_exam" } } as never, true), false);
});

test("worksheet v2.1 behavior remains frozen", () => {
  assert.equal(promptCompilerVersion, "palestinian-assessment-prompt-v2.1");
  assert.equal(qualityValidatorVersion, "palestinian-assessment-quality-v2.1");
  assert.equal(grade8WorksheetLiveRouteDryRun.promptCompilerVersion, promptCompilerVersion);
  assert.equal(grade8WorksheetLiveRouteDryRun.qualityValidatorVersion, qualityValidatorVersion);
  assert.notEqual(monthlyExamPromptCompilerVersion, promptCompilerVersion);
  assert.notEqual(monthlyExamQualityValidatorVersion, qualityValidatorVersion);
  const worksheet = renderAssessmentDocument(
    adaptArtifactToAssessmentDocument(reviewedWorksheetArtifact),
    "STUDENT",
    demoAssessmentProfile,
  );
  assert.match(worksheet, /تتكون ورقة العمل من/u);
  assert.doesNotMatch(worksheet, /اختبار شهري/u);
  assert.doesNotMatch(worksheet, /يتكون الاختبار من/u);
});
