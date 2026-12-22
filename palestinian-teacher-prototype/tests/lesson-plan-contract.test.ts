import assert from "node:assert/strict";
import test from "node:test";
import { buildCachedGenerationSpec, checkedDraft } from "../server/curriculum/cached-openai.ts";
import { defaultConfig } from "../src/lib/generation.ts";
import { GenerationError, sectionTypes, timedSections } from "../src/lib/generation-contract.ts";
import type { LessonGroundingPack } from "../server/curriculum/grounding-pack.ts";
import type { Grounding } from "../server/curriculum/visual-pilot.ts";

const pages = [8, 9, 10, 11, 12, 13, 14];
const pack = {
  key: "fixture-pack", assignmentId: "official-fixture", bookEditionId: "ps-edition-fixture",
  pdfSha256: "fixture-sha", unitId: "unit-01", lessonId: "lesson-01-01", lessonTitle: "المجاهر",
  physicalPages: pages, printedPages: [4, 5, 6, 7, 8, 9, 10],
  schemaVersion: "2", promptVersion: "2", provider: "openai", model: "fixture",
  groundingMode: "REVIEWED_TEXT_PLUS_VISUAL", generatedAt: "2026-01-01T00:00:00.000Z",
  concepts: [
    { id: "microscope-parts", label: "أجزاء المجهر", explanation: "العدسة العينية والعدسة الشيئية.", sourcePages: [8] },
    { id: "magnification", label: "حساب التكبير", explanation: "اضرب تكبير العدستين.", sourcePages: [9] },
    { id: "compound", label: "المجهر المركب", explanation: "يستخدم المجهر المركب عدستين للتكبير.", sourcePages: [9] },
    { id: "pond_sample", label: "ماء راكد", explanation: "تُحضّر شريحة زجاجية من ماء راكد ويُضاف ميثيل سليلوز.", sourcePages: [10] },
    { id: "plant_cells", label: "محلول اليود", explanation: "تُفحص بشرة ساق الصبار بمحلول اليود على شريحة.", sourcePages: [11] },
    { id: "dissecting", label: "مسطرة شفافة", explanation: "تُفحص مسطرة شفافة بالمجهر التشريحي.", sourcePages: [12] },
  ],
  facts: [{ id: "leeuwenhoek", statement: "طوّر ليفينهوك مجهراً بتكبير ٢٥٠ مرة.", sourcePages: [8] }],
  definitions: [], relationships: [],
  scientificNotation: [{ value: "٢٥٠ مرة", context: "تكبير ليفينهوك.", sourcePages: [8] }],
  tables: [], figures: [], learningObjectivesSuggested: ["يحسب التكبير"], questionOpportunities: [],
} as unknown as LessonGroundingPack;

const config = { ...defaultConfig("lesson_plan", "lesson-01-01"), lessonIds: ["lesson-01-01"], approach: "تفاعلي" };
const request = {
  task: "lesson_plan" as const, config,
  selection: { assignmentId: "official-fixture", bookEditionId: "ps-edition-fixture", gradeId: "grade-08",
    subjectId: "science", semesterId: "1", unitId: "unit-01", lessonId: "lesson-01-01" },
};
const scope = {
  context: { task: "lesson_plan", config, input: request,
    anchor: { subject: { id: "science" }, lesson: { id: "lesson-01-01" }, unit: { id: "unit-01" } },
    lessons: [{ id: "lesson-01-01", unitId: "unit-01", title: "المجاهر", pages }], units: [] },
  provenance: { requestId: "fixture-request", assignmentId: "official-fixture", bookEditionId: "ps-edition-fixture",
    pdfSha256: "fixture-sha", unitId: "unit-01", lessonIds: ["lesson-01-01"], physicalPages: pages,
    groundingMode: "REVIEWED_TEXT_PLUS_VISUAL", sourceTextHash: "fixture", rightsStatus: "reviewed",
    pages: pages.map((physicalPage, i) => ({ physicalPage, printedPage: 4 + i, textSource: "HUMAN_REVIEWED" })) },
  pages: pages.map((physicalPage, i) => ({ physicalPage, printedPage: 4 + i, bookEditionId: "ps-edition-fixture",
    pdfSha256: "fixture-sha", textSource: "HUMAN_REVIEWED" })),
  lessons: [{ id: "lesson-01-01", title: "المجاهر", pages }],
} as unknown as Grounding;

const evidence = (id: string, page: number) => ({ sourceEvidence: [id], sourcePages: [page], requiresVisualContext: false });
const validPlan = () => ({
  title: "خطة درس المجاهر",
  instructions: "ابدأ بالتمهيد ثم النشاط العملي، واختم بالتقويم.",
  insufficientSource: false, lowConfidence: false, groundingSuspect: false,
  sections: [
    { type: "objectives", title: "الأهداف", text: "يحدد الطالب أجزاء المجهر ويحسب التكبير.", minutes: null, ...evidence("lesson-01-01:concept:microscope-parts", 8) },
    { type: "materials", title: "المواد والأدوات", text: "مجهر مركب، شرائح زجاجية، ماء راكد، ميثيل سليلوز، محلول اليود، مسطرة شفافة.", minutes: null,
      sourceEvidence: ["lesson-01-01:concept:compound", "lesson-01-01:concept:pond_sample", "lesson-01-01:concept:plant_cells", "lesson-01-01:concept:dissecting"],
      sourcePages: [9, 10, 11, 12], requiresVisualContext: false },
    { type: "introduction", title: "التمهيد", text: "يعرض المعلم تاريخ ليفينهوك ويذكر تكبير مجهره.", minutes: 10, ...evidence("lesson-01-01:fact:leeuwenhoek", 8) },
    { type: "main_activity", title: "النشاط الرئيس", text: "يحسب الطلاب التكبير الكلي بضرب تكبير العدستين.", minutes: 20, ...evidence("lesson-01-01:concept:magnification", 9) },
    { type: "teacher_role", title: "دور المعلم", text: "يوجه المعلم الطلاب أثناء ضبط المجهر وقراءة التكبير.", minutes: null, ...evidence("lesson-01-01:concept:microscope-parts", 8) },
    { type: "student_role", title: "دور الطالب", text: "يحسب الطالب التكبير ويسجل ملاحظاته.", minutes: null, ...evidence("lesson-01-01:concept:magnification", 9) },
    { type: "practice", title: "التدريب", text: "يحل الطالب مسألة تكبير ويشرح خطواته.", minutes: 10, ...evidence("lesson-01-01:concept:magnification", 9) },
    { type: "assessment", title: "التقويم", text: "يجيب الطالب عن سؤال عن تكبير مجهر ليفينهوك.", minutes: 5, ...evidence("lesson-01-01:fact:leeuwenhoek", 8) },
    { type: "homework", title: "الواجب المنزلي", text: "يرسم الطالب أجزاء المجهر ويسمي كل جزء.", minutes: null, ...evidence("lesson-01-01:concept:microscope-parts", 8) },
  ],
});

function errorOf(run: () => unknown): GenerationError {
  try { run(); } catch (error) {
    assert.ok(error instanceof GenerationError, "expected GenerationError");
    return error;
  }
  assert.fail("expected a GenerationError");
}

test("valid Lesson Plan keeps sourceEvidence arrays and 9 unique sections", () => {
  const result = checkedDraft(validPlan(), scope, [pack]);
  assert.deepEqual(result.sections.map(section => section.type).sort(), [...sectionTypes].sort());
  assert.equal(result.sections.length, 9);
  for (const section of result.sections) assert.ok(section.sourceEvidence?.length);
  const total = result.sections.filter(section => timedSections.includes(String(section.type)))
    .reduce((sum, section) => sum + (section.minutes ?? 0), 0);
  assert.equal(total, 45);
});

test("evidence identifiers in prose are rejected, not ignored", () => {
  for (const sample of [
    "يعرض المعلم أجزاء المجهر (lesson-01-01:concept:microscope-parts).",
    "يعرض المعلم أجزاء المجهر (concept:microscope-parts).",
    "1. يذكر الطالب دور ليفينهوك وهوك في المشاهدة المجهرية المبكرة (lesson-01-01:concept:leeuwenhoek, lesson-01-01:concept:hooke_cells).",
    "يستخدم المعلم fact:leeuwenhoek في التمهيد.",
  ]) {
    const plan = validPlan();
    plan.sections[2].text = sample;
    const error = errorOf(() => checkedDraft(plan, scope, [pack]));
    assert.equal(error.code, "invalid_output");
    assert.equal(error.diagnostic?.validator, "lesson_plan_evidence_in_prose");
    assert.equal(error.diagnostic?.path, "sections[2].text");
  }
});

test("evidence identifiers in title and instructions are rejected", () => {
  const title = validPlan();
  title.title = "خطة concept:magnification";
  assert.equal(errorOf(() => checkedDraft(title, scope, [pack])).diagnostic?.validator, "lesson_plan_evidence_in_prose");

  const instructions = validPlan();
  instructions.instructions = "استخدم lesson-01-01:fact:leeuwenhoek أثناء التمهيد.";
  const error = errorOf(() => checkedDraft(instructions, scope, [pack]));
  assert.equal(error.diagnostic?.validator, "lesson_plan_evidence_in_prose");
  assert.equal(error.diagnostic?.path, "instructions");
});

test("non-timed sections reject minutes 0 and accept null", () => {
  const plan = validPlan();
  plan.sections[0].minutes = 0;
  const error = errorOf(() => checkedDraft(plan, scope, [pack]));
  assert.equal(error.diagnostic?.validator, "lesson_plan_minutes");
  assert.equal(error.diagnostic?.path, "sections[0].minutes");
  assert.equal(error.diagnostic?.expected, "null");

  assert.doesNotThrow(() => checkedDraft(validPlan(), scope, [pack]));
});

test("timed sections reject minutes 0 and a wrong timed total", () => {
  const zero = validPlan();
  zero.sections[2].minutes = 0;
  const zeroError = errorOf(() => checkedDraft(zero, scope, [pack]));
  assert.equal(zeroError.diagnostic?.validator, "lesson_plan_minutes");
  assert.equal(zeroError.diagnostic?.path, "sections[2].minutes");

  const short = validPlan();
  short.sections[2].minutes = 5; // 5 + 20 + 10 + 5 = 40
  const shortError = errorOf(() => checkedDraft(short, scope, [pack]));
  assert.equal(shortError.diagnostic?.validator, "lesson_plan_minutes");
  assert.equal(shortError.diagnostic?.path, "sections");
  assert.match(String(shortError.diagnostic?.actual), /40/);
});

test("unsupported evidence identifiers and unsupported pages remain rejected", () => {
  const unknown = validPlan();
  unknown.sections[4].sourceEvidence = ["lesson-01-01:concept:unsupported-microscope"];
  const unknownError = errorOf(() => checkedDraft(unknown, scope, [pack]));
  assert.equal(unknownError.code, "unsupported_evidence");

  const wrongPage = validPlan();
  wrongPage.sections[3].sourcePages = [10]; // magnification evidence is page 9
  const pageError = errorOf(() => checkedDraft(wrongPage, scope, [pack]));
  assert.equal(pageError.code, "unsupported_evidence");
});

test("retained NVIDIA foreign fragments still fail the language gate", () => {
  for (const sample of [
    "ناقش إجابات الطلاب brevemente ثم انتقل إلى النشاط.",
    "اعرض الصورة per ثم اشرح.",
    "اكتب الخلاصة 안전 ثم الوزارة.",
  ]) {
    const plan = validPlan();
    plan.sections[5].text = sample;
    const error = errorOf(() => checkedDraft(plan, scope, [pack]));
    assert.equal(error.diagnostic?.validator, "lesson_plan_language");
  }
});

test("Lesson Plan schema forbids minutes 0 and the prompt states the contract", () => {
  const spec = buildCachedGenerationSpec(scope, [pack], "nvidia/nemotron-3.5-super-vl-120b-a12b");
  const minutes = (spec.schema as { properties: { sections: { items: { properties: { minutes: { enum: unknown[] } } } } } })
    .properties.sections.items.properties.minutes;
  assert.ok(minutes.enum.includes(null));
  assert.ok(minutes.enum.includes(1));
  assert.ok(minutes.enum.includes(45));
  assert.equal(minutes.enum.includes(0), false);
  assert.equal(minutes.enum.includes(46), false);

  assert.match(spec.instructions, /place them ONLY in the sourceEvidence arrays/);
  assert.match(spec.instructions, /never write an evidence ID/);
  assert.match(spec.instructions, /never use 0/);
  assert.match(spec.instructions, /Never emit Korean, Chinese, Italian, Spanish or random English words/);
  assert.match(spec.instructions, /do not ask students to research unsupported concepts/);
  assert.match(spec.instructions, /In the materials section, list only equipment and materials supported by the cited evidence/);
  assert.match(spec.instructions, /every title, teacher instruction, and section in clear Modern Standard Arabic/);
});

test("supported materials pass the material grounding guard", () => {
  const result = checkedDraft(validPlan(), scope, [pack]);
  const materials = result.sections.find((section) => section.type === "materials")!;
  assert.match(materials.text, /محلول اليود/);
  assert.match(materials.text, /ميثيل سليلوز/);
  assert.match(materials.text, /مسطرة شفافة/);
});

test("unsupported specific materials are rejected before persistence", () => {
  for (const [item, fragment] of [
    ["مقص", /مقص/],
    ["ملقط", /ملقط/],
    ["عيدان تنظيف", /عيدان تنظيف/],
    ["مبثب", /مبثب/],
  ] as const) {
    const plan = validPlan();
    plan.sections[1].text = `مجهر مركب، محلول اليود، ${item}.`;
    const error = errorOf(() => checkedDraft(plan, scope, [pack]));
    assert.equal(error.code, "invalid_output");
    assert.equal(error.diagnostic?.validator, "lesson_plan_materials");
    assert.equal(error.diagnostic?.path, "sections[1].text");
    assert.match(String(error.diagnostic?.actual), fragment);
  }
});

test("generic classroom stationery stays valid without pack support", () => {
  const plan = validPlan();
  plan.sections[1].text = "سبورة، أوراق، أقلام، دفاتر، محلول اليود.";
  assert.doesNotThrow(() => checkedDraft(plan, scope, [pack]));
});

test("a source-supported material must still be traceable to the cited evidence", () => {
  const plan = validPlan();
  plan.sections[1].text = "محلول اليود.";
  plan.sections[1].sourceEvidence = ["lesson-01-01:concept:compound"];
  plan.sections[1].sourcePages = [9];
  const error = errorOf(() => checkedDraft(plan, scope, [pack]));
  assert.equal(error.diagnostic?.validator, "lesson_plan_materials");
  assert.match(String(error.diagnostic?.actual), /cited evidence/);
});

test("unknown evidence identifiers in the materials section still fail as unsupported evidence", () => {
  const plan = validPlan();
  plan.sections[1].sourceEvidence = ["lesson-01-01:concept:unsupported-material"];
  const error = errorOf(() => checkedDraft(plan, scope, [pack]));
  assert.equal(error.code, "unsupported_evidence");
});
