import assert from "node:assert/strict";
import test from "node:test";
import { lessonPlanMaterialGuard } from "../server/curriculum/lesson-plan-materials.ts";
import { GenerationError } from "../src/lib/generation-contract.ts";
import type { LessonGroundingPack } from "../server/curriculum/grounding-pack.ts";

const pack = {
  key: "materials-fixture", lessonId: "lesson-01-01", lessonTitle: "المجاهر",
  concepts: [
    { id: "compound", label: "المجهر المركب", explanation: "يستخدم المجهر المركب عدستين للتكبير.", sourcePages: [9] },
    { id: "pond_sample", label: "ماء راكد", explanation: "تُحضّر شريحة زجاجية من ماء راكد ويُضاف ميثيل سليلوز.", sourcePages: [10] },
    { id: "plant_cells", label: "محلول اليود", explanation: "تُفحص بشرة ساق الصبار بمحلول اليود على شريحة.", sourcePages: [11] },
    { id: "dissecting", label: "المجهر التشريحي", explanation: "فحص مسطرة شفافة وديدان وحشرات.", sourcePages: [12] },
    { id: "software", label: "بيئة العمل", explanation: "حزمة Java JDK وبيئة التطوير IntelliJ IDEA.", sourcePages: [12] },
  ],
  facts: [{ id: "leeuwenhoek", statement: "طوّر ليفينهوك مجهراً بتكبير ٢٥٠ مرة.", sourcePages: [8] }],
  definitions: [], relationships: [{ description: "يوضع الغطاء الزجاجي على الشريحة.", sourcePages: [10] }],
  scientificNotation: [], tables: [], figures: [], learningObjectivesSuggested: [], questionOpportunities: [],
} as unknown as LessonGroundingPack;

const cited = ["lesson-01-01:concept:pond_sample", "lesson-01-01:concept:plant_cells", "lesson-01-01:concept:dissecting"];
const guard = lessonPlanMaterialGuard([pack]);

function failure(text: string, evidenceIds: string[] = cited) {
  try { guard(text, "sections[1].text", evidenceIds); }
  catch (error) {
    assert.ok(error instanceof GenerationError);
    return error;
  }
  assert.fail("expected the material guard to reject this section");
}

test("supported specific materials pass", () => {
  assert.doesNotThrow(() => guard("محلول اليود، ميثيل سليلوز، مسطرة شفافة.", "sections[1].text", cited));
});

test("supported morphological variants pass", () => {
  for (const text of ["شرائح زجاجية", "أغطية شريحة", "ديدان", "مجهر مركب"]) {
    assert.doesNotThrow(() => guard(text, "sections[1].text", [...cited, "lesson-01-01:concept:compound"]), text);
  }
});

test("unsupported specific materials are rejected with a precise diagnostic", () => {
  for (const [item, term] of [["مقص", "مقص"], ["ملقط", "ملقط"], ["عيدان تنظيف", "عيد"], ["مبثب", "مبثب"]] as const) {
    const error = failure(`محلول اليود، ${item}.`);
    assert.equal(error.diagnostic?.validator, "lesson_plan_materials");
    assert.equal(error.diagnostic?.path, "sections[1].text");
    assert.match(String(error.diagnostic?.actual), new RegExp(term));
  }
});

test("generic classroom stationery is allowed by policy without pack support", () => {
  assert.doesNotThrow(() => guard("سبورة، أوراق، أقلام، دفاتر.", "sections[1].text", []));
  assert.doesNotThrow(() => guard("أدوات تصميم نموذج.", "sections[1].text", []));
});

test("generic stationery may accompany supported specific materials", () => {
  assert.doesNotThrow(() => guard("سبورة، أوراق، أقلام ملونة، محلول اليود، مسطرة شفافة.", "sections[1].text", cited));
});

test("a neutral modifier cannot rescue an unsupported specific item", () => {
  const error = failure("مقص معدني.");
  assert.equal(error.diagnostic?.validator, "lesson_plan_materials");
  assert.match(String(error.diagnostic?.actual), /مقص/);
});

test("a pack-supported material still requires the section's cited evidence", () => {
  const error = failure("محلول اليود.", ["lesson-01-01:concept:compound"]);
  assert.equal(error.diagnostic?.validator, "lesson_plan_materials");
  assert.match(String(error.diagnostic?.actual), /cited evidence/);
});

test("an inclusion clause listing technical materials requires exact terminology in the cited evidence", () => {
  const path = "sections[1].text";
  const software = ["lesson-01-01:concept:software"];
  const material = "سبورة وأوراق وأقلام، وحاسوب تتوافر عليه بيئة العمل الواردة في الدرس، بما فيها Java JDK وIntelliJ IDEA.";
  assert.doesNotThrow(() => guard(material, path, software));
  assert.match(String(failure(material).diagnostic?.actual), /intellij/);
  assert.match(String(failure(material.replace("IntelliJ IDEA", "PyCharm"), software).diagnostic?.actual), /pycharm/);
});
