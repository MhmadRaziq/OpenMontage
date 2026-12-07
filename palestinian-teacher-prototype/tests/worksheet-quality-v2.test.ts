import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { lesson01BlueprintFixtures } from "../src/assessment-style/fixtures.ts";
import {
  buildAllowedEvidenceRefs,
  grade8ScienceCompiledPrompts,
  lesson01GroundingPack,
  promptCompilerVersion,
  qualityValidatorVersion,
  validateConceptualRedundancy,
  validateLowerOrderRecallConcentration,
  validatePedagogicalQuality,
  validateVisualOpportunity,
} from "../src/assessment-generation/index.ts";
import { realGrade8WorksheetResponse } from "../src/assessment-generation/fixtures/real-grade8-worksheet-response.ts";
import type { GeneratedAssessmentResponse } from "../src/assessment-generation/validators/qualityTypes.ts";
import { answerSpaceForQuestion } from "../src/document-engine/answer-space.ts";
import { demoAssessmentProfile, reviewedWorksheetArtifact } from "../src/document-engine/fixtures.ts";
import { marksNoun, marksPhrase, computeAssessmentMarks } from "../src/document-engine/marks.ts";
import { offlineImprovedWorksheetDocument, renderGeneratedRubric } from "../src/document-engine/offline-improved-preview.ts";
import { renderAssessmentDocument } from "../src/document-engine/renderer.ts";
import type { AssessmentQuestion } from "../src/document-engine/types.ts";
import { deriveWorksheetActivityPlan, groupQuestionsIntoActivities } from "../src/document-engine/worksheet-activities.ts";

function baseQuestion(overrides: Partial<AssessmentQuestion>): AssessmentQuestion {
  return {
    id: "test-question",
    kind: "short_answer",
    prompt: "أجب عما يأتي.",
    marks: 1,
    ...overrides,
  };
}

test("Arabic mark grammar is centralized and never renders one plural mark", () => {
  assert.equal(marksNoun(1), "علامة");
  assert.equal(marksNoun(2), "علامتان");
  assert.equal(marksNoun(3), "علامات");
  assert.equal(marksPhrase(1), "١ علامة");
  assert.equal(marksPhrase(2), "٢ علامتان");
  assert.equal(marksPhrase(3), "٣ علامات");
  assert.equal(marksPhrase(10), "١٠ علامات");
  assert.equal(marksPhrase(11), "١١ علامة");

  const paths = [
    "src/components.tsx",
    "src/main.tsx",
    "src/features/Editor.tsx",
    "src/features/AssessmentPreview.tsx",
    "src/features/AssessmentBlueprintPreview.tsx",
    "src/features/ProductShowcase.tsx",
  ];
  for (const path of paths) {
    const source = readFileSync(path, "utf8");
    assert.doesNotMatch(source, /\$\{[^}\n]+\}\s*علامات?/u, `${path} hard-codes a mark noun after an interpolated value`);
    assert.doesNotMatch(source, /\{[^}\n]+\}\s*(?:<small>\s*)?علامات?/u, `${path} hard-codes a mark noun after a JSX value`);
  }
  assert.match(readFileSync("src/components.tsx", "utf8"), /marksPhrase\(/u);
  assert.match(readFileSync("src/features/Editor.tsx", "utf8"), /marksPhrase\(/u);
  assert.doesNotMatch(readFileSync("src/components.tsx", "utf8"), /محتوى تعليمي تجريبي/u);
});

test("worksheet activity grouping is derived from the document profile, subject and grade", () => {
  const plan = deriveWorksheetActivityPlan(lesson01BlueprintFixtures.worksheet, "science", 8);
  assert.equal(plan.length, 3);
  assert.deepEqual(plan.map((activity) => activity.derivedFrom), plan.map(() => ({
    documentType: "worksheet",
    subject: "science",
    grade: 8,
    gradeBand: "grades-8-10",
  })));
  assert.equal(plan[0]!.titleAr, "نشاط (1): التعرّف والفهم");
  assert.equal(plan[1]!.titleAr, "نشاط (2): التطبيق والممارسة العملية");
  assert.equal(plan[2]!.titleAr, "نشاط (3): التفكير والمقارنة");

  const questions = offlineImprovedWorksheetDocument.sections.flatMap((section) => section.questions ?? []);
  const regrouped = groupQuestionsIntoActivities(structuredClone(questions), plan);
  assert.deepEqual(regrouped.map((section) => section.title), plan.map((activity) => activity.titleAr));
  assert.equal(regrouped.flatMap((section) => section.questions ?? []).length, questions.length);
  assert.deepEqual(
    regrouped.flatMap((section) => section.questions ?? []).map((question) => question.id),
    questions.map((question) => question.id),
  );
});

test("answer space adapts to the response type", () => {
  assert.equal(answerSpaceForQuestion(baseQuestion({ questionType: "definition", prompt: "عرّف المفهوم." })).style, "short_line");
  assert.equal(answerSpaceForQuestion(baseQuestion({ questionType: "procedure", prompt: "اذكر خطوتين." })).lines, 2);
  assert.equal(answerSpaceForQuestion(baseQuestion({ questionType: "comparison", prompt: "قارن بينهما." })).style, "comparison_table");
  const working = answerSpaceForQuestion(baseQuestion({ questionType: "calculation", prompt: "احسب الناتج." }));
  assert.equal(working.style, "working");
  assert.equal(working.labelAr, "العمل:");
  const diagram = answerSpaceForQuestion(baseQuestion({ questionType: "image", prompt: "سمّ الرسم." }));
  assert.equal(diagram.style, "diagram_area");
  assert.equal(diagram.labelAr, "التسمية:");
});

test("student worksheet print body excludes internal diagnostics and follows the header hierarchy", () => {
  const html = renderAssessmentDocument(offlineImprovedWorksheetDocument, "STUDENT", demoAssessmentProfile);
  assert.doesNotMatch(html, /محتوى تعليمي تجريبي|صفحة ١ من ١|data-artifact|data-mode|provider|GroundingPack/iu);
  assert.doesNotMatch(html, /lesson-01-01:(concept|fact|definition|figure|page):/u);
  const school = html.indexOf(demoAssessmentProfile.schoolName!);
  const title = html.indexOf("ورقة عمل علوم: المجاهر");
  const scope = html.indexOf("العلوم والحياة");
  const lesson = html.indexOf("الوحدة");
  const student = html.indexOf("اسم الطالب");
  assert.ok(school >= 0 && school < title && title < scope && scope < lesson && lesson < student);
  assert.match(html, /\(٢ علامتان\)/u);
  assert.match(html, /assessment-answer-space--working/u);
  assert.match(html, /assessment-table--comparison/u);
});

test("teacher worksheet keeps friendly source information but never evidence IDs", () => {
  const html = renderAssessmentDocument(offlineImprovedWorksheetDocument, "TEACHER", demoAssessmentProfile);
  assert.match(html, /المصدر: الكتاب المدرسي/u);
  assert.match(html, /سلم التصحيح/u);
  assert.doesNotMatch(html, /lesson-01-01:(concept|fact|definition|figure|page):/u);
  assert.doesNotMatch(html, /provider_response_diagnostics/u);
});

test("compiled prompt states pedagogy as an explicit instruction block", () => {
  const prompt = grade8ScienceCompiledPrompts.worksheet;
  assert.equal(promptCompilerVersion, "palestinian-assessment-prompt-v2.1");
  assert.equal(qualityValidatorVersion, "palestinian-assessment-quality-v2.1");
  for (const key of [
    "pedagogyInstructions", "sectionPurposes", "recallRule", "visualRule",
    "groundedVisualAssets", "answerSpaceRule", "subjectGuidanceAr", "gradeGuidanceAr",
  ]) {
    assert.match(prompt.generationInstructions, new RegExp(`"${key}"`, "u"));
  }
  assert.match(prompt.generationInstructions, /نشاط \(1\)/u);
  assert.match(prompt.generationInstructions, /answerSpaceAr/u);
});

test("conceptual redundancy warning uses shared evidence metadata and comparable low-order levels", () => {
  const response = {
    metadata: { documentType: "worksheet", totalMarks: 2 },
    sections: [{
      id: "activity-1",
      questions: [
        {
          id: "r1", kind: "short_answer", questionType: "short_answer", prompt: "ما الخاصية التي تميّز بها الكائن المذكور؟",
          marks: 1, evidenceRefs: ["lesson-01-01:fact:shared_property"], cognitiveLevel: "knowledge",
        },
        {
          id: "r2", kind: "short_answer", questionType: "short_answer", prompt: "كيف تظهر هذه الخاصية في الموقف المذكور؟",
          marks: 1, evidenceRefs: ["lesson-01-01:fact:shared_property"], cognitiveLevel: "understanding",
        },
      ],
    }],
  } as unknown as GeneratedAssessmentResponse;
  const findings = validateConceptualRedundancy(response, lesson01GroundingPack);
  assert.equal(findings.length, 1);
  assert.equal(findings[0]!.code, "conceptual_redundancy");
  assert.equal(findings[0]!.severity, "WARNING");

  const application = structuredClone(response);
  application.sections[0]!.questions![1]!.cognitiveLevel = "application";
  assert.deepEqual(validateConceptualRedundancy(application, lesson01GroundingPack), []);
});

test("lower-order recall warning is advisory and scoped to Grade 8-10 Science", () => {
  const response = {
    metadata: { documentType: "worksheet", totalMarks: 4 },
    sections: [{
      id: "activity-1",
      questions: [
        { id: "recall-1", kind: "short_answer", prompt: "اذكر خاصية مصدرية.", marks: 1, evidenceRefs: ["lesson-01-01:fact:shared_property"], cognitiveLevel: "knowledge" },
        { id: "recall-2", kind: "short_answer", prompt: "عرّف الفكرة المصدرية.", marks: 1, evidenceRefs: ["lesson-01-01:concept:shared_idea"], cognitiveLevel: "understanding" },
        { id: "apply-1", kind: "short_answer", prompt: "طبّق الفكرة في موقف جديد.", marks: 1, evidenceRefs: ["lesson-01-01:concept:shared_idea"], cognitiveLevel: "application" },
        { id: "apply-2", kind: "short_answer", prompt: "قارن بين حالتين.", marks: 1, evidenceRefs: ["lesson-01-01:concept:shared_idea"], cognitiveLevel: "analysis" },
      ],
    }],
  } as unknown as GeneratedAssessmentResponse;

  const science8 = validateLowerOrderRecallConcentration(response, 8, "science");
  assert.equal(science8.length, 1);
  assert.equal(science8[0]!.code, "lower_order_recall_concentration");
  assert.equal(science8[0]!.severity, "WARNING");
  assert.deepEqual(validateLowerOrderRecallConcentration(response, 5, "science"), []);
  assert.deepEqual(validateLowerOrderRecallConcentration(response, 8, "mathematics"), []);

  const balanced = structuredClone(response);
  balanced.sections[0]!.questions![1]!.cognitiveLevel = "application";
  assert.deepEqual(validateLowerOrderRecallConcentration(balanced, 8, "science"), []);
});

test("visual warning is warning-only and disappears when a grounded visual activity exists", () => {
  const response = structuredClone(realGrade8WorksheetResponse);
  const missing = validateVisualOpportunity(response, lesson01GroundingPack, lesson01BlueprintFixtures.worksheet);
  assert.deepEqual(missing.map((entry) => entry.code), ["grounded_visual_opportunity_missed"]);
  assert.equal(missing[0]!.severity, "WARNING");

  const figureRef = buildAllowedEvidenceRefs(lesson01GroundingPack).find((ref) => ref.includes(":figure:"));
  assert.ok(figureRef);
  response.sections[0]!.questions![0]!.questionType = "diagram_interpretation";
  response.sections[0]!.questions![0]!.evidenceRefs = [figureRef!];
  assert.deepEqual(validateVisualOpportunity(response, lesson01GroundingPack, lesson01BlueprintFixtures.worksheet), []);

  const noSourceVisual = { ...lesson01GroundingPack, figures: [], tables: [], questionOpportunities: [] };
  const noVisualResponse = structuredClone(realGrade8WorksheetResponse);
  assert.deepEqual(validateVisualOpportunity(noVisualResponse, noSourceVisual), []);
});

test("offline improved preview preserves every frozen prompt, mark, answer and rubric", () => {
  const frozenQuestions = realGrade8WorksheetResponse.sections.flatMap((section) => section.questions ?? []);
  const questions = offlineImprovedWorksheetDocument.sections.flatMap((section) => section.questions ?? []);
  assert.equal(questions.length, 10);
  assert.equal(computeAssessmentMarks(offlineImprovedWorksheetDocument), 13);
  for (const frozen of frozenQuestions) {
    const projected = questions.find((question) => question.id === frozen.id);
    assert.ok(projected, `missing ${frozen.id}`);
    assert.equal(projected.prompt, frozen.prompt);
    assert.equal(projected.marks, frozen.marks);
    assert.equal(projected.answer, frozen.expectedAnswer);
    assert.equal(projected.rubric, renderGeneratedRubric(frozen.rubric));
    assert.equal(projected.cognitiveLevel, frozen.cognitiveLevel);
  }

  const report = validatePedagogicalQuality({
    response: realGrade8WorksheetResponse,
    blueprint: lesson01BlueprintFixtures.worksheet,
    groundingPack: lesson01GroundingPack,
    grade: 8,
    subject: "science",
  });
  for (const code of ["conceptual_redundancy", "grounded_visual_opportunity_missed"]) {
    const matching = report.findings.filter((finding) => finding.code === code);
    assert.ok(matching.length > 0, `missing warning ${code}`);
    for (const entry of matching) assert.equal(entry.severity, "WARNING");
  }

  assert.equal(reviewedWorksheetArtifact.id, "ee3c31b5-f67b-482b-92a5-46b230529deb");
  const readme = readFileSync("README.md", "utf8");
  assert.match(readme, /window\.print\(\)/u);
  assert.match(readme, /CSS cannot reliably suppress/u);
});
