import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  evaluateGenerationQuality,
  qualityRuleDisposition,
  runGenerationQuality,
  type QualityContext,
} from "../src/lib/generation-quality.ts";
import { qualityRuleDisposition as policyQualityRuleDisposition } from "../src/lib/semantic-warning-policy.ts";
import type { GroundingPack } from "../src/assessment-generation/compiler/compilerTypes.ts";
import { initialState } from "../src/lib/storage.ts";
import { visualArtifactStore } from "../server/local/visual-artifacts.ts";
import {
  adaptGeneratedAssessmentToArtifact,
} from "../src/document-engine/structured-adapter.ts";
import {
  grade8ScienceMonthlyExamDryRun,
  grade8ScienceMonthlyExamResponse,
  lesson01GroundingPack,
  runAssessmentValidationGates,
  type GeneratedAssessmentResponse,
} from "../src/assessment-generation/index.ts";

const blockingRules = [
  "answer_key_incomplete", "answer_not_in_options", "assessment_rule_marks_mismatch", "broken_or_empty_text",
  "document_subtype_mismatch", "duplicate_item_identity", "duplicate_section_identity", "empty_assessment",
  "evidence_page_mismatch", "invalid_mcq_options", "invalid_marks", "invalid_section_duration",
  "invalid_true_false_answer", "item_answer_key_incomplete", "item_marks_mismatch", "lesson_plan_duration",
  "lesson_plan_roles", "lesson_plan_structure", "lesson_scope_mismatch", "marks_total_mismatch",
  "missing_evidence", "missing_page_citations", "missing_source_lesson", "pack_scope_mismatch",
  "practical_assessment_structure", "requested_question_mix_mismatch", "source_lesson_mismatch",
  "source_page_not_allowed", "unknown_section_question", "unsupported_evidence",
] as const;
const autoFixRules = [
  "whitespace_normalized", "duplicate_evidence_removed", "answer_option_canonicalized", "declared_marks_reconciled",
] as const;
const advisoryRules = [
  "answer_semantics_requires_review", "arabic_wording_review", "assessment_validator_warning", "duplicate_question",
  "grade_difficulty_requires_review", "grade_readability_review", "item_answer_semantics_requires_review",
  "learned_preferences_not_applied", "limited_question_diversity", "near_duplicate_question", "print_font_risk",
  "print_overflow_risk", "repeated_concept_demand", "requested_approach_mismatch", "requested_difficulty_mismatch",
  "requested_duration_mismatch", "semantic_grounding_requires_review", "unknown_difficulty", "unknown_print_break",
  "unsupported_claims_require_source_review",
] as const;

test("every reviewed quality rule has its explicit disposition and future codes default to WARNING", () => {
  assert.equal(qualityRuleDisposition, policyQualityRuleDisposition);
  for (const code of blockingRules) assert.equal(qualityRuleDisposition(code), "BLOCK", code);
  for (const code of autoFixRules) assert.equal(qualityRuleDisposition(code), "AUTO_FIX", code);
  for (const code of advisoryRules) assert.equal(qualityRuleDisposition(code), "WARNING", code);
  assert.equal(blockingRules.length + advisoryRules.length, 50);
  assert.equal(new Set([...blockingRules, ...advisoryRules, ...autoFixRules]).size, 54);
  for (const future of ["incomplete_comparison_answer", "some_future_quality_rule"]) {
    assert.equal(qualityRuleDisposition(future), "WARNING", future);
  }
});

function legacyFixture() {
  const a = structuredClone(initialState().artifacts[0]);
  a.id = crypto.randomUUID(); a.type = "worksheet"; a.sections = [];
  a.scope.lessonIds = ["lesson-test"]; a.scope.gradeId = "grade-08"; a.scope.subjectId = "science";
  const pack: GroundingPack = {
    lessonId: "lesson-test", lessonTitle: "درس تجريبي", physicalPages: [8, 9],
    concepts: [
      { id: "one", label: "عدسة", explanation: "العدسة تكبر الصورة.", sourcePages: [8] },
      { id: "two", label: "مجهر", explanation: "المجهر أداة للفحص.", sourcePages: [9] },
    ],
    facts: [], definitions: [], relationships: [], scientificNotation: [], tables: [], figures: [],
    learningObjectivesSuggested: [], questionOpportunities: [],
  };
  a.questions = a.questions.slice(0, 2).map((q, i) => ({
    ...q, id: "q" + i, type: "short" as const, prompt: i ? "وضح استخدام أداة الفحص." : "ما وظيفة العدسة في الجهاز؟",
    expression: undefined, options: [], answer: i ? "أداة للفحص" : "تكبر الصورة", rubric: "علامتان للإجابة الصحيحة",
    marks: 2, sourceLessonId: "lesson-test", sourceEvidence: [`lesson-test:concept:${i ? "two" : "one"}`],
    answerEvidence: [`lesson-test:concept:${i ? "two" : "one"}`], sources: [{ page: i ? 9 : 8 }], items: undefined,
  }));
  a.target = 4; a.difficulty = "متوازن"; a.duration = 45;
  a.generationMeta = { mode: "real", provider: "offline-test", generatedAt: a.createdAt, sourceLessonIds: a.scope.lessonIds, sourceEditionIds: [a.scope.bookEdition] };
  const config = {
    ...a.creationConfig!, target: 4, duration: 45, difficulty: "متوازن", lessonIds: ["lesson-test"],
    rows: a.creationConfig!.rows.map((row) => ({ ...row, enabled: row.type === "short", count: 2, marks: 2 })),
  };
  const context: QualityContext = { config, packs: [pack], allowedPages: [8, 9], lessonIds: ["lesson-test"] };
  a.creationConfig = config;
  return { a, context };
}

test("repairable request mismatches and duplicates are non-blocking warnings while structural failures still block", async () => {
  const { a, context } = legacyFixture();
  a.duration = 30; a.approach = "نهج مختلف"; a.difficulty = "غير معروف";
  a.questions[1].prompt = a.questions[0].prompt;
  a.questions[0].prompt = `  ${a.questions[0].prompt}  `;
  const result = await runGenerationQuality(a, context);
  const report = result.generationMeta!.quality!;
  assert.equal(report.status, "WARNING");
  assert.equal(result.generationMeta!.artifactState, "DRAFT");
  assert.equal(result.generationMeta!.reviewStatus, "HUMAN_REVIEW_REQUIRED");
  for (const code of ["requested_approach_mismatch", "requested_difficulty_mismatch", "requested_duration_mismatch", "unknown_difficulty", "duplicate_question"]) {
    assert.equal(qualityRuleDisposition(code), "WARNING", code);
    assert.ok(report.remainingWarnings.some((issue) => issue.code === code), code);
  }
  assert.ok(report.remainingWarnings.some((issue) => issue.code === "duplicate_question" && issue.path === "questions.1"));
  assert.ok(report.autoFixes.some((fix) => fix.code === "whitespace_normalized" && fix.path === "questions.0.prompt"));
  assert.equal(report.issuesFound.some((issue) => issue.severity === "BLOCK"), false);

  const broken = structuredClone(a);
  broken.questions[0].answer = "";
  await assert.rejects(runGenerationQuality(broken, context), /invalid_assessment_quality/);
  broken.questions[0].answer = a.questions[0].answer;
  broken.questions[0].marks = 3;
  assert.ok(evaluateGenerationQuality(broken, context).report.issuesFound.some((issue) => issue.code === "marks_total_mismatch" && issue.severity === "BLOCK"));
});

type Leaf = { node: { prompt: string; options?: string[]; expectedAnswer?: string }; path: string };
function structuralLeaves(response: GeneratedAssessmentResponse): Leaf[] {
  const leaves: Leaf[] = [];
  response.sections.forEach((section, sectionIndex) => (section.questions ?? []).forEach((question, questionIndex) => {
    const base = `sections[${sectionIndex}].questions[${questionIndex}]`;
    if (question.parts?.length) {
      question.parts.forEach((part, partIndex) => {
        if (part.items?.length) part.items.forEach((item, itemIndex) => leaves.push({ node: item as Leaf["node"], path: `${base}.parts[${partIndex}].items[${itemIndex}]` }));
        else leaves.push({ node: part as Leaf["node"], path: `${base}.parts[${partIndex}]` });
      });
    } else if (question.items?.length) question.items.forEach((item, itemIndex) => leaves.push({ node: item as Leaf["node"], path: `${base}.items[${itemIndex}]` }));
    else leaves.push({ node: question as Leaf["node"], path: base });
  }));
  return leaves;
}

test("advisory response-level findings stay WARNING through monthly gates, quality checks and SQLite artifact persistence", async (t) => {
  const plan = grade8ScienceMonthlyExamDryRun;
  const response = structuredClone(grade8ScienceMonthlyExamResponse);
  const leaves = structuralLeaves(response);
  const duplicatePath = leaves.at(-1)!.path;
  leaves.at(-1)!.node.prompt = leaves[0]!.node.prompt;
  const gate = runAssessmentValidationGates({
    response,
    compiledPrompt: plan.compiled!,
    blueprint: plan.blueprint!,
    groundingPack: lesson01GroundingPack,
    grade: 8,
    subject: "science",
    requestedMarks: 20,
    requestedDuration: 35,
  });
  assert.equal(gate.status, "WARNING");
  assert.equal(gate.stage, "complete");
  const duplicate = gate.findings.find((finding) => finding.code === "duplicate_question");
  assert.equal(duplicate?.severity, "WARNING");
  assert.equal(duplicate?.path, duplicatePath);
  assert.equal(gate.findings.some((finding) => finding.code === "duplicate_question" && finding.severity === "FAIL"), false);

  const document = adaptGeneratedAssessmentToArtifact(response, lesson01GroundingPack, {
    title: "اختبار شهري", instructions: "أجب عن الأسئلة.", lessonId: "lesson-01-01",
  });
  const base = structuredClone(initialState().artifacts[0]);
  const artifact = {
    ...base, ...document, type: "exam" as const, target: 20, duration: 35,
    scope: { ...base.scope, lessonIds: ["lesson-01-01"] },
    generationMeta: {
      ...base.generationMeta!, mode: "real" as const, provider: "offline-test", generatedAt: base.createdAt,
      sourceLessonIds: ["lesson-01-01"], sourceEditionIds: [base.scope.bookEdition],
    },
  };
  const warningFindings = gate.report!.findings.filter((finding) => finding.severity === "WARNING");
  artifact.generationMeta!.assessmentEngine = {
    compilerVersion: plan.compilerVersion, qualityValidatorVersion: plan.qualityValidatorVersion,
    responseSchemaVersion: plan.compiled!.compilerVersion, adapterVersion: "test", documentType: "monthly_exam",
    blueprintSections: plan.blueprint!.sections.length, validationStatus: "WARNING", validationStage: gate.stage,
    warnings: [...gate.documentWarnings, ...warningFindings.map((finding) => finding.code)],
    findings: warningFindings.map((finding) => ({ code: finding.code, path: finding.path, severity: "WARNING" as const, category: finding.category })),
  };
  const qualityContext: QualityContext = {
    config: plan.teacherRequest.config, packs: [lesson01GroundingPack], allowedPages: lesson01GroundingPack.physicalPages,
    lessonIds: ["lesson-01-01"], documentType: "monthly_exam", structured: true, upstreamAssessmentValidated: true,
  };
  const checked = await runGenerationQuality(artifact, qualityContext);
  assert.equal(checked.generationMeta!.artifactState, "DRAFT");
  assert.equal(checked.generationMeta!.reviewStatus, "HUMAN_REVIEW_REQUIRED");
  assert.ok(checked.generationMeta!.quality!.remainingWarnings.some((issue) => issue.code === "duplicate_question" && issue.path));
  assert.ok(checked.generationMeta!.assessmentEngine!.findings!.some((finding) => finding.code === "duplicate_question" && finding.path === duplicatePath && finding.severity === "WARNING"));

  const dir = mkdtempSync(join(tmpdir(), "quality-rule-disposition-")); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = visualArtifactStore(join(dir, "history.sqlite3"));
  store.record({
    requestId: "structured-warning-draft", teacherId: "teacher-a", task: "exam", bookEditionId: artifact.scope.bookEdition,
    lessonIds: artifact.scope.lessonIds, pageCount: 2, groundingMode: "VALIDATED_CACHED_PACK", provider: "offline-test",
    model: "offline-test", requestedAt: artifact.createdAt, durationMs: 0, status: "completed", modelCalls: 0,
  }, checked);
  const saved = store.list("teacher-a")[0]!;
  assert.equal(saved.generationMeta!.artifactState, "DRAFT");
  assert.ok(saved.generationMeta!.assessmentEngine!.findings!.some((finding) => finding.code === "duplicate_question" && finding.path === duplicatePath && finding.severity === "WARNING"));
  assert.ok(saved.generationMeta!.quality!.remainingWarnings.some((issue) => issue.code === "duplicate_question" && issue.path));
});
