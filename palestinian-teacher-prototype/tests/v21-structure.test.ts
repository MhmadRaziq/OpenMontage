import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { lesson01BlueprintFixtures } from "../src/assessment-style/fixtures.ts";
import {
  compileAssessmentPrompt,
  grade8SciencePromptInputs,
  grade8WorksheetLiveRouteDryRun,
  hasStrongVisualOpportunity,
  lesson01GroundingPack,
  resolveVisualReference,
  runAssessmentValidationGates,
  validateResponseSchema,
  validateVisualOpportunity,
  validateVisualReferences,
  v21Grade8WorksheetResponse,
  type GeneratedAssessmentResponse,
} from "../src/assessment-generation/index.ts";
import { adaptArtifactToAssessmentDocument } from "../src/document-engine/adapter.ts";
import { demoAssessmentProfile, reviewedWorksheetArtifact } from "../src/document-engine/fixtures.ts";
import { renderAssessmentDocument } from "../src/document-engine/renderer.ts";
import { adaptGeneratedAssessmentToArtifact } from "../src/document-engine/structured-adapter.ts";
import { v21Grade8WorksheetArtifact, v21Grade8WorksheetDocument } from "../src/document-engine/v2-fixture.ts";

const blueprint = lesson01BlueprintFixtures.worksheet;
const livePrompt = grade8WorksheetLiveRouteDryRun.compiledPromptPreview!;

function parseStructure(text: string): Record<string, any> {
  return JSON.parse(text.slice(text.indexOf("\n") + 1)) as Record<string, any>;
}

function marksOf(questions: { marks?: number }[]): number {
  return questions.reduce((sum, question) => sum + (question.marks ?? 0), 0);
}

function gate(response: GeneratedAssessmentResponse) {
  return runAssessmentValidationGates({
    response,
    compiledPrompt: { responseSchema: livePrompt.responseSchema } as never,
    blueprint,
    groundingPack: lesson01GroundingPack,
    grade: 8,
    subject: "science",
    requestedMarks: 13,
    requestedDuration: 45,
    requestedQuestionCount: 10,
  });
}

test("V2.1 blueprint carries three pedagogical sections with purposes and cognitive targets", () => {
  assert.equal(blueprint.sections.length, 3);
  assert.ok(blueprint.sections.every((section) => section.purposeAr?.trim()));
  assert.ok(blueprint.sections.every((section) => section.cognitiveTargets.some((target) => target.marks > 0)));
  assert.equal(blueprint.sections.reduce((sum, section) => sum + section.marks, 0), 13);
  const structure = parseStructure(livePrompt.generationInstructions);
  const sections = structure.structure.sections;
  assert.deepEqual(sections.map((section: { id: string }) => section.id), blueprint.sections.map((section) => section.id));
  assert.deepEqual(sections.map((section: { purposeAr: string }) => section.purposeAr),
    blueprint.sections.map((section) => section.purposeAr));
});

test("V2.1 sections, purposes and visual refs survive schema and adapter without losing marks", () => {
  assert.equal(validateResponseSchema(v21Grade8WorksheetResponse, livePrompt.responseSchema).ok, true);
  const accepted = gate(v21Grade8WorksheetResponse);
  assert.equal(accepted.status, "WARNING");
  assert.equal(accepted.stage, "complete");
  assert.deepEqual(accepted.documentErrors, []);
  assert.equal(accepted.findings.some((entry) => entry.severity === "FAIL"), false);

  const adapted = adaptGeneratedAssessmentToArtifact(v21Grade8WorksheetResponse, lesson01GroundingPack, {
    title: "ورقة عمل علوم: المجاهر",
    instructions: "أجب عن الأسئلة الآتية.",
    lessonId: "lesson-01-01",
  });
  assert.equal(adapted.sections?.length, 3);
  assert.deepEqual(adapted.sections?.map((section) => section.id), blueprint.sections.map((section) => section.id));
  assert.ok(adapted.sections?.every((section) => Boolean(section.purpose?.trim())));
  assert.equal(adapted.questions.length, 10);
  assert.equal(marksOf(adapted.questions), 13);
  assert.equal((adapted.sections ?? []).reduce((sum, section) => sum + (section.questionIds?.length ?? 0), 0), 10);
  assert.deepEqual((adapted.sections ?? []).map((section) => marksOf(
    (section.questionIds ?? []).flatMap((id) => adapted.questions.filter((question) => question.id === id)),
  )), blueprint.sections.map((section) => section.marks));

  const visual = adapted.questions.find((question) => question.visualRef);
  assert.ok(visual);
  assert.equal(visual.questionType, "diagram");
  assert.equal(visual.visualRef, "lesson-01-01:figure:3");
  assert.ok(visual.visualCaption?.trim());
  assert.equal(visual.items?.length, 1);
});

test("Worksheet diagram subquestions are adapted once under one marked question", () => {
  const response = structuredClone(v21Grade8WorksheetResponse);
  const visual = response.sections.flatMap(section => section.questions ?? []).find(question => question.items?.length)!;
  const original = visual.items![0];
  visual.items!.push({ ...original, id: "visual-method", prompt: "صف طريقة فحص العينة." });
  visual.marks += original.marks;
  const adapted = adaptGeneratedAssessmentToArtifact(response, lesson01GroundingPack, {
    title: "ورقة عمل علوم: المجاهر", instructions: "أجب عن الأسئلة الآتية.", lessonId: "lesson-01-01",
  });
  const diagram = adapted.questions.filter(question => question.visualRef);
  assert.equal(diagram.length, 1);
  assert.deepEqual(diagram[0].items?.map(item => item.id), [original.id, "visual-method"]);
  assert.equal(diagram[0].marks, diagram[0].items?.reduce((sum, item) => sum + item.marks, 0));
  assert.ok(!diagram[0].items?.some(item => item.id === diagram[0].id));
});

test("rendered activities use the generic نشاط label and follow question metadata", () => {
  const document = adaptArtifactToAssessmentDocument(v21Grade8WorksheetArtifact, { template: "worksheet", blueprint });
  assert.equal(document.sections.length, 3);
  document.sections.forEach((section, index) => {
    assert.match(section.title, /نشاط/u);
    assert.equal(section.id, blueprint.sections[index]!.id);
    const allowed: string[] = blueprint.sections[index]!.cognitiveTargets
      .filter((target) => target.marks > 0)
      .map((target) => target.level);
    for (const question of section.questions ?? []) {
      assert.ok(allowed.includes(question.cognitiveLevel ?? ""), `${question.id} should stay in ${section.id}`);
    }
  });
  const html = renderAssessmentDocument(document, "STUDENT", demoAssessmentProfile);
  assert.equal((html.match(/class="assessment-section-title"/gu) ?? []).length, 3);
  assert.match(html, /نشاط/u);
  assert.match(html, /dir="rtl"/u);
});

test("flat legacy questions-only artifacts still render without declared sections", () => {
  const legacy = { ...reviewedWorksheetArtifact, sections: undefined };
  const document = adaptArtifactToAssessmentDocument(legacy, { template: "worksheet", profile: demoAssessmentProfile });
  assert.ok(document.sections.length > 0);
  const html = renderAssessmentDocument(document, "STUDENT", demoAssessmentProfile);
  for (const question of legacy.questions) assert.ok(html.includes(question.prompt));
  assert.doesNotMatch(html, /lesson-01-01:/u);
});

test("grounded visual refs resolve from evidence only and reject URLs or unsupported IDs", () => {
  const resolved = resolveVisualReference("lesson-01-01:figure:3", lesson01GroundingPack);
  assert.ok(resolved);
  assert.equal(resolved.kind, "figure");
  assert.ok(resolved.sourcePages.includes(11));
  assert.doesNotMatch(resolved.captionAr, /lesson-01-01:/u);
  assert.deepEqual(validateVisualReferences(v21Grade8WorksheetResponse, lesson01GroundingPack), []);

  for (const invalid of [
    "https://example.com/figure.png",
    "//example.com/figure.webp",
    "assets/page-011.jpg",
    "data:image/png;base64,AAAA",
    "lesson-01-01:figure:99",
    "lesson-01-01:table:1",
    "lesson-01-01:page:11",
    "lesson-01-01:concept:pond_organisms",
  ]) {
    assert.equal(resolveVisualReference(invalid, lesson01GroundingPack), undefined, invalid);
  }

  const bad = structuredClone(v21Grade8WorksheetResponse);
  bad.sections[1]!.questions![1]!.visualRef = "https://example.com/figure.png";
  const findings = validateVisualReferences(bad, lesson01GroundingPack);
  assert.ok(findings.some((entry) => entry.severity === "FAIL" && entry.code === "invalid_visual_ref"));
  // The canonical enum now rejects invented refs at the schema gate. The
  // resource validator remains unchanged and still rejects them independently.
  const gated = gate(bad);
  assert.equal(gated.stage, "schema");
  assert.equal(gated.schema.ok, false);
});

test("strong visual opportunity is required in Grade 8 Science but a missing visual stays a warning", () => {
  assert.equal(hasStrongVisualOpportunity(lesson01GroundingPack, blueprint), true);
  const structure = parseStructure(livePrompt.generationInstructions);
  assert.equal(structure.structure.pedagogy.visualActivityRequirement,
    "When the supplied GroundingPack contains a usable figure, table, experiment or visual opportunity, include one grounded visual or practical activity and use only source-supported labels. If no usable grounded visual exists, do not invent one.");
  assert.match(livePrompt.generationInstructions, /usable figure, table, experiment or visual opportunity/u);
  assert.match(livePrompt.generationInstructions, /one grounded visual or practical activity/u);

  const disabled = compileAssessmentPrompt({
    ...grade8SciencePromptInputs.worksheet,
    teacherOptions: { ...grade8SciencePromptInputs.worksheet.teacherOptions, visualActivitiesEnabled: false },
  });
  assert.equal(parseStructure(disabled.generationInstructions).structure.pedagogy.visualActivityRequirement,
    "When the supplied GroundingPack contains a usable figure, table, experiment or visual opportunity, include one grounded visual or practical activity and use only source-supported labels. If no usable grounded visual exists, do not invent one.");

  const withoutVisual = structuredClone(v21Grade8WorksheetResponse);
  const question = withoutVisual.sections[1]!.questions![1]!;
  question.kind = "explanation";
  question.questionType = "explanation";
  question.visualRef = null;
  question.items = [];
  question.prompt = "فسّر كيف تساعد الأهداب البراميسيوم.";
  question.expectedAnswer = "تُستخدم الأهداب وسيلةً لحركة البراميسيوم.";
  question.evidenceRefs = ["lesson-01-01:fact:paramecium_cilia"];
  question.rubric = [{ point: "يربط الأهداب بحركة البراميسيوم.", marks: 1 }];
  const warnings = validateVisualOpportunity(withoutVisual, lesson01GroundingPack, blueprint);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0]!.severity, "WARNING");
  assert.equal(warnings[0]!.code, "grounded_visual_opportunity_missed");
  const acceptedWithoutVisual = gate(withoutVisual);
  assert.equal(acceptedWithoutVisual.status, "WARNING");
  assert.equal(acceptedWithoutVisual.findings.some((entry) => entry.severity === "FAIL"), false);
});

test("student visual hides answers and teacher visual keeps the item with its answer and rubric", () => {
  const student = renderAssessmentDocument(v21Grade8WorksheetDocument, "STUDENT", demoAssessmentProfile);
  const teacher = renderAssessmentDocument(v21Grade8WorksheetDocument, "TEACHER", demoAssessmentProfile);
  const expected = "البراميسيوم، السبيروجيرا، الدافنيا.";
  assert.equal((student.match(/assessment-figure--grounded/gu) ?? []).length, 1);
  assert.equal((teacher.match(/assessment-figure--grounded/gu) ?? []).length, 1);
  assert.doesNotMatch(student, /الإجابة المتوقعة|الإجابة:/u);
  assert.ok(!student.includes(expected));
  assert.match(teacher, /الإجابة المتوقعة/u);
  assert.match(teacher, /سلم التصحيح/u);
  assert.ok(teacher.includes(expected));
  for (const html of [student, teacher]) {
    assert.doesNotMatch(html, /lesson-01-01:/u);
    assert.doesNotMatch(html, /localhost|127\.0\.0\.1|\/dev\//iu);
  }
  assert.match(student, /data-question-id="q6-visual-label"[\s\S]*?assessment-figure--grounded/u);
  assert.match(teacher, /assessment-figure--grounded[\s\S]*?assessment-teacher-answer/u);
});

test("A4 print CSS keeps the grounded visual readable and unsplit", () => {
  const css = readFileSync("src/document-engine/assessment.css", "utf8");
  assert.match(css, /@page\s*\{[\s\S]*?size:\s*A4/u);
  assert.match(css, /\.assessment-figure--grounded[\s\S]*?break-inside:\s*avoid/u);
  assert.match(css, /\.assessment-grounded-visual-surface[\s\S]*?min-height:\s*34mm/u);
  assert.match(css, /\.assessment-grounded-visual-surface[\s\S]*?width:\s*min\(100%,\s*110mm\)/u);
  assert.match(css, /@media print[\s\S]*?\.assessment-root[\s\S]*?direction:\s*rtl/u);
});

test("offline V2.1 fixture, gates and rendering make zero provider calls", () => {
  let calls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => {
    calls += 1;
    throw new Error("provider call attempted in V2.1 offline verification");
  }) as typeof fetch;
  try {
    const accepted = gate(v21Grade8WorksheetResponse);
    assert.equal(accepted.status, "WARNING");
    const artifact = adaptGeneratedAssessmentToArtifact(v21Grade8WorksheetResponse, lesson01GroundingPack, {
      title: "ورقة عمل علوم: المجاهر",
      instructions: "أجب عن الأسئلة الآتية.",
      lessonId: "lesson-01-01",
    });
    const document = adaptArtifactToAssessmentDocument({ ...reviewedWorksheetArtifact, ...artifact }, { template: "worksheet", blueprint });
    renderAssessmentDocument(document, "STUDENT", demoAssessmentProfile);
    renderAssessmentDocument(document, "TEACHER", demoAssessmentProfile);
    renderAssessmentDocument(v21Grade8WorksheetDocument, "STUDENT", demoAssessmentProfile);
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(calls, 0);
});
