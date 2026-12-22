import assert from "node:assert/strict";
import test from "node:test";
import { buildCachedGenerationSpec } from "../server/curriculum/cached-openai.ts";
import type { Grounding } from "../server/curriculum/visual-pilot.ts";
import { lessonPlanLanguageGuard } from "../server/curriculum/lesson-plan-language.ts";
import type { LessonGroundingPack } from "../server/curriculum/grounding-pack.ts";
import { GenerationError } from "../src/lib/generation-contract.ts";

const pack = {
  lessonId: "lesson-01-01",
  lessonTitle: "المجاهر",
  physicalPages: [8],
  concepts: [{ id: "microscope", sourcePages: [8], label: "المجهر", explanation: "تكبير العينات الصغيرة." }],
  facts: [{ id: "dna", sourcePages: [8], statement: "يكتب الرمز DNA للدلالة على الحمض النووي." }],
  scientificNotation: [{ value: "25 mm", sourcePages: [8] }],
  questionOpportunities: [],
} as unknown as LessonGroundingPack;
const check = lessonPlanLanguageGuard([pack]);

test("Lesson Plan prose rejects the untranslated words and mixed scripts seen in the live response", () => {
  for (const text of [
    "يقارن الطالب بين الخلايا كما compare",
    "يفحصون العينة afterwards",
    "يستخدمون ة透明مسطرة",
    "يجيبون على أسئلة التقويم ة설계",
    "يعرض المعلم микроскоп قبل النشاط.",
    "أشر إلى الشكل DNAمجهر.",
  ]) {
    assert.throws(() => check(text, "sections[0].text"), error =>
      error instanceof GenerationError && error.diagnostic?.validator === "lesson_plan_language");
  }
});

test("Lesson Plan prose preserves Arabic diacritics, numeric notation and technical terms present in the source", () => {
  assert.doesNotThrow(() => check("يَضربُ الطالبُ ١٠ × ٤ ويكتب الرمز DNA. يقيس 25 mm؛ ثم يقارن 10× و40×.", "sections[0].text"));
});

test("Lesson Plan accepts an attached Arabic conjunction only with a source-backed technical term", () => {
  const checkTechnicalTerms = lessonPlanLanguageGuard([{
    ...pack,
    facts: [{
      ...pack.facts[0],
      statement: "بيئة العمل تشمل Java JDK وبيئة التطوير IntelliJ IDEA، ومن دوال التحويل toInt() وtoDouble().",
    }],
  }]);
  const path = "sections[1].text";
  assert.doesNotThrow(() => checkTechnicalTerms("حاسوب مزود بحزمة Java JDK وIntelliJ IDEA. يعرض المعلم toDouble().", path));
  for (const token of ["وJavaScript", "IntelliJمجهر", "ووبIntelliJ", "و모델", "orria这么说", "مثالhti"]) {
    assert.throws(() => checkTechnicalTerms(`يعرض المعلم ${token}.`, path), error =>
      error instanceof GenerationError &&
      error.diagnostic?.validator === "lesson_plan_language" &&
      error.diagnostic.path === path &&
      error.diagnostic.actual?.includes(token) === true);
  }
});


test("Lesson Plan provider prompt requests Arabic prose and excludes worksheet settings", () => {
  const scope = {
    context: { task: "lesson_plan", config: { duration: 45, objectives: "يحسب التكبير", rows: [], target: 10 } },
    pages: [{ physicalPage: 8 }],
  } as unknown as Grounding;
  const spec = buildCachedGenerationSpec(scope, [pack], "fixture-model");
  assert.match(spec.instructions, /every title, teacher instruction, and section in clear Modern Standard Arabic/);
  assert.match(spec.instructions, /technical term or unit only if needed and written in the source/);
  assert.match(spec.instructions, /No untranslated fragments, language switching, code mixing, mixed-script words or transliterated filler/);
  assert.doesNotMatch(spec.instructions, /MCQ|question types, counts and marks/);
  const input = spec.input as { content: { text: string }[] }[];
  assert.deepEqual(JSON.parse(input[0].content[1].text).configuration, {
    duration: 45, objectives: "يحسب التكبير", language: "ar",
  });
});
