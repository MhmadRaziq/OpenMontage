import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import {
  grade8ScienceCompiledPrompts,
  grade8ScienceMonthlyExamDryRun,
  grade8ScienceMonthlyExamResponse,
  lesson01GroundingPack,
  monthlyExamPromptCompilerVersion,
  monthlyExamQualityValidatorVersion,
  promptCompilerVersion,
  qualityValidatorVersion,
  validateCrossMajorDuplication,
  validatePedagogicalQuality,
  type GeneratedAssessmentResponse,
  type GeneratedQuestion,
} from "../src/assessment-generation/index.ts";
import { adaptArtifactToAssessmentDocument } from "../src/document-engine/adapter.ts";
import { buildMonthlyExamDocument } from "../src/document-engine/monthly-exam-document.ts";
import {
  applyMonthlyComparisonOverlay,
  monthlyResponseFromArtifact,
} from "../src/document-engine/monthly-exam-preview.ts";
import { computeAssessmentMarks, countDocumentAssessableItems, countDocumentMajorQuestions } from "../src/document-engine/marks.ts";
import { renderAssessmentDocument } from "../src/document-engine/renderer.ts";
import { demoAssessmentProfile } from "../src/document-engine/fixtures.ts";
import { persistedV21WorksheetDocument } from "../src/document-engine/persisted-v21-preview.ts";
import type { Artifact } from "../src/types.ts";

const artifactDbPath = new URL("../data/teacher-platform.sqlite3.artifacts.sqlite3", import.meta.url);
const monthlyArtifactId = "81cb9413-ce61-4653-a8e5-aa5a5d7167e5";

type ResponseNode = {
  id: string;
  prompt: string;
  evidenceRefs: string[];
  questionType: string;
  cognitiveLevel: GeneratedQuestion["cognitiveLevel"];
  marks: number;
};

function responseFromNodes(nodes: ResponseNode[]): GeneratedAssessmentResponse {
  return {
    metadata: {
      title: "اختبار شهري",
      documentType: "monthly_exam",
      totalMarks: nodes.reduce((total, node) => total + node.marks, 0),
      durationMinutes: 35,
      sourceLessonIds: ["lesson-01-01"],
    },
    sections: nodes.map((node, index) => ({
      id: `section-${index + 1}`,
      title: `السؤال ${index + 1}`,
      marks: node.marks,
      evidenceRefs: node.evidenceRefs,
      questions: [{
        id: node.id,
        kind: "short_answer",
        prompt: node.prompt,
        marks: node.marks,
        options: null,
        expectedAnswer: "إجابة مستندة إلى المادة المصدرية.",
        rubric: [{ point: "نقطة تصحيح مستندة إلى المادة المصدرية.", marks: node.marks }],
        evidenceRefs: node.evidenceRefs,
        cognitiveLevel: node.cognitiveLevel,
        difficulty: "balanced",
        questionType: node.questionType,
        visualRef: null,
        comparisonSubjects: null,
        comparisonDimensions: null,
        parts: [],
        items: [],
      }],
    })),
  };
}

function readPersistedMonthlyArtifact(): Artifact {
  const database = new DatabaseSync(`file:${artifactDbPath.pathname}?immutable=1`, { readOnly: true });
  try {
    const row = database.prepare("SELECT original FROM visual_artifacts WHERE id = ?").get(monthlyArtifactId) as
      | { original: string }
      | undefined;
    assert.ok(row, "persisted monthly artifact is missing");
    return JSON.parse(row.original) as Artifact;
  } finally {
    database.close();
  }
}

test("cross-major duplication blocks a reworded comparison with the same grounded learning target", () => {
  const response = responseFromNodes([
    {
      id: "compare-a",
      prompt: "قارن بين خلايا بشرة الصبار وخلايا الفلين من حيث الحياة والأنوية.",
      evidenceRefs: ["lesson-01-01:concept:plant_cells", "lesson-01-01:relationship:2"],
      questionType: "comparison",
      cognitiveLevel: "understanding",
      marks: 2,
    },
    {
      id: "compare-b",
      prompt: "بيّن أوجه الشبه والاختلاف في الحياة ووجود النوى بين الفلين وخلايا الصبار.",
      evidenceRefs: ["lesson-01-01:relationship:2", "lesson-01-01:concept:plant_cells"],
      questionType: "comparison",
      cognitiveLevel: "analysis",
      marks: 2,
    },
  ]);
  const findings = validateCrossMajorDuplication(response, lesson01GroundingPack);
  assert.deepEqual(findings.map((finding) => [finding.severity, finding.code]), [["FAIL", "duplicate_question"]]);
  assert.match(findings[0]!.path ?? "", /^sections\[1\]/u);

  const aggregate = validatePedagogicalQuality({
    response,
    blueprint: grade8ScienceMonthlyExamDryRun.blueprint,
    groundingPack: lesson01GroundingPack,
    grade: 8,
    subject: "science",
  });
  assert.equal(aggregate.validatorVersion, monthlyExamQualityValidatorVersion);
  assert.equal(aggregate.status, "FAIL");
  assert.ok(aggregate.findings.some((finding) => finding.code === "duplicate_question" && finding.severity === "FAIL"));
});

test("related but distinct cross-section questions remain allowed", () => {
  const response = responseFromNodes([
    {
      id: "calculate",
      prompt: "احسب مقدار التكبير الكلي عندما كانت العدسة العينية ١٥× والشيئية ٤٠×.",
      evidenceRefs: ["lesson-01-01:concept:compound", "lesson-01-01:relationship:1"],
      questionType: "calculation",
      cognitiveLevel: "application",
      marks: 2,
    },
    {
      id: "error-analysis",
      prompt: "علّل خطأ طالب قال إن التكبير الكلي يُحصل بجمع مقداري العدستين.",
      evidenceRefs: ["lesson-01-01:concept:compound", "lesson-01-01:relationship:1"],
      questionType: "explanation",
      cognitiveLevel: "analysis",
      marks: 2,
    },
  ]);
  assert.deepEqual(validateCrossMajorDuplication(response, lesson01GroundingPack), []);
});

test("the persisted duplicated comparison is detected offline and the database is not mutated", () => {
  const before = createHash("sha256").update(readFileSync(artifactDbPath)).digest("hex");
  const artifact = readPersistedMonthlyArtifact();
  const findings = validateCrossMajorDuplication(monthlyResponseFromArtifact(artifact), lesson01GroundingPack);
  assert.deepEqual(findings.map((finding) => [finding.severity, finding.code]), [["FAIL", "duplicate_question"]]);
  assert.match(findings[0]!.message, /الهدف المصدرى نفسه/u);
  const after = createHash("sha256").update(readFileSync(artifactDbPath)).digest("hex");
  assert.equal(after, before);
});

test("structured two-subject comparison renders the required three-column table", () => {
  const document = buildMonthlyExamDocument({
    response: grade8ScienceMonthlyExamResponse,
    groundingPack: lesson01GroundingPack,
    profile: demoAssessmentProfile,
  });
  const html = renderAssessmentDocument(document, "STUDENT", demoAssessmentProfile);
  assert.match(
    html,
    /<thead><tr><th>وجه المقارنة<\/th><th>الطرف الأول<\/th><th>الطرف الثاني<\/th><\/tr><\/thead>/u,
  );
  assert.match(html, /assessment-table--two-sided/u);
  assert.match(html, /خلايا بشرة الصبار/u);
  assert.doesNotMatch(html, /comparisonSubjects|comparisonDimensions/u);
});

test("legacy comparison metadata still renders safely", () => {
  const html = renderAssessmentDocument(persistedV21WorksheetDocument, "STUDENT", demoAssessmentProfile);
  assert.match(html, /assessment-table--two-sided/u);
  assert.match(html, /خلايا بشرة الصبار/u);
  assert.match(html, /خلايا الفلين/u);
});

test("instruction counts are derived from the document tree for a flat persisted artifact", () => {
  const artifact = readPersistedMonthlyArtifact();
  const overlay = {
    q5: {
      comparisonSubjects: ["خلايا بشرة الصبار", "خلايا الفلين التي شاهدها هوك"],
      comparisonDimensions: ["الحياة", "وجود النوى"],
    },
    q11: {
      comparisonSubjects: ["خلايا بشرة الصبار", "خلايا الفلين التي شاهدها هوك"],
      comparisonDimensions: ["الحياة", "وجود النوى"],
    },
  };
  const previewArtifact = applyMonthlyComparisonOverlay(artifact, overlay);
  assert.equal(artifact.questions.find((question) => question.id === "q5")?.comparison, undefined);
  assert.ok(previewArtifact.questions.find((question) => question.id === "q5")?.comparison);

  const document = adaptArtifactToAssessmentDocument(previewArtifact, {
    template: "monthly_exam",
    profile: demoAssessmentProfile,
  });
  assert.equal(countDocumentMajorQuestions(document), 3);
  assert.equal(countDocumentAssessableItems(document), 14);
  assert.equal(computeAssessmentMarks(document), 20);
  const html = renderAssessmentDocument(document, "STUDENT", demoAssessmentProfile);
  assert.match(html, /يتكون الاختبار من \(٣\) أسئلة رئيسية تضم \(١٤\) فقرة\./u);
  assert.match(html, /الوحدة: الخلية والحياة/u);
  assert.match(html, /الدرس: المجاهر/u);
  assert.doesNotMatch(html, /الوحدة: الوحدة/u);
  assert.doesNotMatch(html, /الخلية والحياة\s*الدرس/u);
  assert.doesNotMatch(html, /localhost|127\.0\.0\.1|http:\/\/|https:\/\//iu);
  assert.equal((html.match(/assessment-table--two-sided/gu) ?? []).length, 2);
});

test("monthly prompt compiler carries the concise anti-duplication constraint and the extra fields", () => {
  const exactConstraint = "Each major assessable item should primarily test a distinct learning target unless deliberate progression is required. Do not repeat the same comparison/fact in different exam sections.";
  assert.ok(grade8ScienceMonthlyExamDryRun.compiled.generationInstructions.includes(exactConstraint));
  assert.ok(grade8ScienceMonthlyExamDryRun.compiledPrompt.instructionCharacters < 12_000);
  assert.match(JSON.stringify(grade8ScienceMonthlyExamDryRun.compiled.responseSchema), /comparisonSubjects/u);
  assert.doesNotMatch(JSON.stringify(grade8ScienceCompiledPrompts.worksheet.responseSchema), /comparisonSubjects/u);
  assert.equal(grade8ScienceMonthlyExamDryRun.compilerVersion, monthlyExamPromptCompilerVersion);
});

test("offline fixture quality remains above the 90 target", () => {
  const report = validatePedagogicalQuality({
    response: grade8ScienceMonthlyExamResponse,
    blueprint: grade8ScienceMonthlyExamDryRun.blueprint,
    groundingPack: lesson01GroundingPack,
    grade: 8,
    subject: "science",
  });
  assert.equal(report.validatorVersion, monthlyExamQualityValidatorVersion);
  assert.ok(report.qualityScore.total >= 90, `offline quality score was ${report.qualityScore.total}`);
});

test("worksheet v2.1 remains frozen and monthly fixes stay provider-free", () => {
  assert.equal(promptCompilerVersion, "palestinian-assessment-prompt-v2.1");
  assert.equal(qualityValidatorVersion, "palestinian-assessment-quality-v2.1");
  assert.equal(monthlyExamPromptCompilerVersion, "palestinian-assessment-prompt-v1");
  assert.equal(monthlyExamQualityValidatorVersion, "palestinian-assessment-quality-v1");

  assert.equal(grade8ScienceMonthlyExamDryRun.providerCalls, 0);
  assert.equal(grade8ScienceMonthlyExamDryRun.lunaCalls, 0);
  assert.equal(grade8ScienceMonthlyExamDryRun.terraCalls, 0);

  const validatorSource = readFileSync(
    new URL("../src/assessment-generation/validators/validateCrossMajorDuplication.ts", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(validatorSource, /صبار|فلين|cactus|cork/iu);
  assert.doesNotMatch(validatorSource, /\bfetch\s*\(|\b(?:openai|luna|terra)\b/iu);

  const panelSource = readFileSync(
    new URL("../src/features/MonthlyExamTeacherPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(panelSource, /Headers and footers/u);
  assert.match(panelSource, /screen-only/u);
  const cssSource = readFileSync(new URL("../src/document-engine/assessment.css", import.meta.url), "utf8");
  assert.match(cssSource, /@media print/u);
});
