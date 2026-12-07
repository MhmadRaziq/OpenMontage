import assert from "node:assert/strict";
import test from "node:test";
import { assertSingleWorksheetQuality, checkedDraft, minimumWorksheetPageCoverage } from "../server/curriculum/cached-openai.ts";
import { packVersion, type LessonGroundingPack } from "../server/curriculum/grounding-pack.ts";
import { defaultOpenAIModels } from "../server/openai-responses.ts";
import { GenerationError } from "../src/lib/generation-contract.ts";
import { defaultConfig } from "../src/lib/generation.ts";
import { syntheticGrounding } from "./fixtures/synthetic-success.ts";

const allPages = [8, 9, 10, 11, 12, 13, 14];
const types = ["mcq", "mcq", "mcq", "mcq", "true_false", "true_false", "true_false", "short", "short", "short"] as const;
const prompts = ["الخلية", "المجهر", "العدسة", "الماء الراكد", "النبات", "الحشرات", "الإلكترونات", "الصبار", "الفلاين", "الكائنات الدقيقة"];

function scopeForTest() {
  const scope = syntheticGrounding();
  const config = defaultConfig("worksheet", "synthetic-lesson");
  config.target = 13;
  scope.context.config = config;
  scope.context.input.config = config;
  return scope;
}

function documentForTest(pageLists: number[][]) {
  const questions = pageLists.map((pages, index) => {
    const type = types[index % types.length]!;
    const concept = ["concept", "concept-2", "concept-3"][index % 3]!;
    const evidence = `synthetic-lesson:concept:${concept}`;
    return { type, marks: type === "short" ? 2 : 1, prompt: `ما المقصود بـ ${prompts[index % prompts.length]!} في هذا الدرس؟`,
      sources: pages.map((page) => ({ page })), sourceEvidence: [evidence], answerEvidence: [evidence] };
  });
  return { questions } as unknown as ReturnType<typeof checkedDraft>;
}

function pagesForTest(represented: number[], count = 10) {
  return Array.from({ length: count }, (_, index) => [represented[index % represented.length]!]);
}

function packForTest(lessonId = "synthetic-lesson", key = "coverage-test-pack"): LessonGroundingPack {
  const scope = syntheticGrounding();
  return {
    key, assignmentId: scope.provenance.assignmentId, bookEditionId: scope.provenance.bookEditionId,
    pdfSha256: scope.provenance.pdfSha256, unitId: "synthetic-unit", lessonId, physicalPages: allPages,
    printedPages: allPages.map((page) => page - 4), lessonTitle: "درس تجريبي",
    schemaVersion: packVersion.schema, promptVersion: packVersion.prompt, provider: "openai",
    model: defaultOpenAIModels.grounding, groundingMode: "VISUAL_ONLY", generatedAt: new Date(0).toISOString(),
    concepts: [0, 1, 2].map((index) => ({ id: `c${index}`, label: "مفهوم تجريبي", explanation: "وصف تجريبي", sourcePages: [8 + index] })),
    facts: [], definitions: [], relationships: [], scientificNotation: [], tables: [], figures: [],
    learningObjectivesSuggested: [], questionOpportunities: [],
  } as LessonGroundingPack;
}

function wireForTest() {
  return { title: "ورقة عمل تجريبية", instructions: "أجب عن الأسئلة الآتية.", insufficientSource: false,
    lowConfidence: false, groundingSuspect: false, questions: types.map((type, index) => {
      const concept = index % 3;
      const evidence = `synthetic-lesson:concept:c${concept}`;
      const options = type === "mcq" ? ["المفهوم التجريبي", "الخيار الثاني", "الخيار الثالث", "الخيار الرابع"] : [];
      return { type, lessonId: "synthetic-lesson", prompt: `سؤال تجريبي رقم ${index + 1} حول المفهوم ${concept}`,
        expression: null, options, answer: type === "mcq" ? options[0] : type === "true_false" ? "صحيح" : "المفهوم التجريبي",
        marks: type === "short" ? 2 : 1, rubric: "إجابة صحيحة وفق المادة التجريبية.",
        sourcePages: [8 + concept], requiresVisualContext: false, sourceEvidence: [evidence], answerEvidence: [evidence] };
    }) };
}

const codeIs = (code: string) => (error: unknown) => error instanceof GenerationError && error.code === code;

test("generic minimum page coverage is derived from lesson length", () => {
  assert.equal(minimumWorksheetPageCoverage(7), 4);
  assert.equal(minimumWorksheetPageCoverage(1), 1);
  assert.equal(minimumWorksheetPageCoverage(12), 6);
});

test("all seven represented pages pass with no diagnostic", () => {
  assert.equal(assertSingleWorksheetQuality(documentForTest(pagesForTest(allPages)), scopeForTest()), undefined);
});

test("six of seven represented pages pass with a non-blocking diagnostic", () => {
  const diagnostic = assertSingleWorksheetQuality(documentForTest(pagesForTest(allPages.slice(0, 6))), scopeForTest());
  assert.deepEqual(diagnostic, { represented: [8, 9, 10, 11, 12, 13], missing: [14], coverageRatio: "6/7" });
});

test("four of seven represented pages pass at the generic minimum", () => {
  const diagnostic = assertSingleWorksheetQuality(documentForTest(pagesForTest([8, 9, 10, 11])), scopeForTest());
  assert.deepEqual(diagnostic, { represented: [8, 9, 10, 11], missing: [12, 13, 14], coverageRatio: "4/7" });
});

test("three of seven represented pages fail", () => {
  assert.throws(() => assertSingleWorksheetQuality(documentForTest(pagesForTest([8, 9, 10])), scopeForTest()), codeIs("invalid_worksheet_quality"));
});

test("all questions concentrated on one page fail", () => {
  assert.throws(() => assertSingleWorksheetQuality(documentForTest(pagesForTest([8])), scopeForTest()), codeIs("invalid_worksheet_quality"));
});

test("near-total concentration on one page fails even with four represented pages", () => {
  const concentrated = [[8], [8], [8], [8], [8], [8], [8], [8], [9], [10], [11]].slice(0, 10);
  assert.throws(() => assertSingleWorksheetQuality(documentForTest(concentrated), scopeForTest()), codeIs("invalid_worksheet_quality"));
});

test("valid evidence document passes unchanged evidence validation", () => {
  const scope = scopeForTest();
  assert.doesNotThrow(() => checkedDraft(wireForTest(), scope, [packForTest()]));
});

test("unsupported page citation still fails evidence validation", () => {
  const scope = scopeForTest();
  const raw = wireForTest();
  raw.questions[0]!.sourcePages = [14];
  assert.throws(() => checkedDraft(raw, scope, [packForTest()]), codeIs("unsupported_evidence"));
});

test("unknown evidence reference still fails evidence validation", () => {
  const scope = scopeForTest();
  const raw = wireForTest();
  raw.questions[0]!.sourceEvidence = ["synthetic-lesson:concept:unknown"];
  assert.throws(() => checkedDraft(raw, scope, [packForTest()]), codeIs("unsupported_evidence"));
});

test("evidence from another lesson still fails evidence validation", () => {
  const scope = scopeForTest();
  const raw = wireForTest();
  raw.questions[0]!.sourceEvidence = ["other-lesson:concept:c0"];
  const packs = [packForTest(), packForTest("other-lesson", "other-test-pack")];
  assert.throws(() => checkedDraft(raw, scope, packs), codeIs("unsupported_evidence"));
});
