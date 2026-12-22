import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { assessmentFixtures, demoAssessmentProfile, reviewedWorksheetArtifact } from "../src/document-engine/fixtures.ts";
import { computeAssessmentMarks, validateAssessmentDocument } from "../src/document-engine/marks.ts";
import { renderAssessmentDocument } from "../src/document-engine/renderer.ts";
import type { AssessmentDocument, QuestionKind } from "../src/document-engine/types.ts";

const requiredKinds: QuestionKind[] = [
  "mcq", "true_false", "short_answer", "fill_blank", "matching",
  "comparison", "explanation", "calculation", "image", "table",
];

test("worksheet document renders from the reviewed worksheet artifact", () => {
  const html = renderAssessmentDocument(assessmentFixtures.worksheet, "STUDENT", demoAssessmentProfile);
  assert.equal(assessmentFixtures.worksheet.metadata.generatedFromArtifactId, reviewedWorksheetArtifact.id);
  assert.match(html, /assessment-document--worksheet/);
  assert.match(html, /ورقة عمل/);
  assert.match(html, /المجاهر/);
  assert.match(html, /ما المقصود بالمجهر المركب\؟/);
});

test("worksheet and exam MCQs share the same RTL option and spacing contract", () => {
  for (const document of [assessmentFixtures.worksheet, assessmentFixtures.monthly_exam]) {
    const html = renderAssessmentDocument(document, "STUDENT", demoAssessmentProfile);
    assert.match(html, /unified-question-options/u);
    assert.match(html, /unified-option-label">أ<\/span>/u);
    assert.match(html, /unified-option-marker/u);
    assert.match(html, /unified-question-marks/u);
    assert.match(html, /unified-question-prompt/u);
  }
});

test("monthly exam renders as a formal school exam document", () => {
  const html = renderAssessmentDocument(assessmentFixtures.monthly_exam, "STUDENT", demoAssessmentProfile);
  assert.match(html, /اختبار شهري/);
  assert.match(html, /السؤال الأول/);
  assert.match(html, /السؤال الثاني/);
  assert.match(html, /السؤال الثالث/);
  assert.match(html, /اختر رمز الإجابة الصحيحة/);
});

test("formal exam renders a Palestinian-style header and student information", () => {
  const html = renderAssessmentDocument(assessmentFixtures.formal_exam, "STUDENT", demoAssessmentProfile);
  assert.match(html, /دولـــــــــة فلســــــــــــطين/);
  assert.match(html, /وزارة التربية و التعليم العالي/);
  assert.match(html, /مديرية التربية والتعليم/);
  assert.match(html, /مدرسة:/);
  assert.match(html, /الفصل الدراسي/);
  assert.match(html, /العام الدراسي/);
  assert.match(html, /اليوم/);
  assert.match(html, /المدة الزمنية/);
  assert.match(html, /العلامة الكلية/);
  assert.match(html, /اسم الطالب: ______________________/);
  assert.ok(html.includes(`<strong>الشعبة:</strong> ${assessmentFixtures.formal_exam.header.section || "________"}`));
  assert.match(html, /ملاحظة:/);
  assert.match(html, /يتكون الامتحان من/);
  assert.match(html, /يتبع\.\.\./);
});

test("exam letterhead uses the supplied 2026 header without national-center attribution", () => {
  for (const document of Object.values(assessmentFixtures)) {
    const html = renderAssessmentDocument(document, "TEACHER", demoAssessmentProfile);
    assert.doesNotMatch(html, /المركز الوطني للقياس والتقويم/);
    if (document.template === "worksheet") {
      assert.doesNotMatch(html, /دولـــــــــة فلســــــــــــطين|وزارة التربية و التعليم العالي|assessment-exam-crest/);
    } else {
      assert.match(html, /دولـــــــــة فلســــــــــــطين/);
      assert.match(html, /وزارة التربية و التعليم العالي/);
      assert.match(html, /data-exam-letterhead="2026"/);
    }
  }
});

test("student version hides expected answers and rubric", () => {
  const html = renderAssessmentDocument(assessmentFixtures.worksheet, "STUDENT", demoAssessmentProfile);
  assert.doesNotMatch(html, /فحص ليفينهوك ماء بركة/);
  assert.doesNotMatch(html, /درجة لكل إسهام/);
  assert.doesNotMatch(html, /سلم التصحيح/);
  assert.match(html, /unified-answer-space/);
});

test("teacher version shows expected answers, rubric, marks and friendly sources", () => {
  const html = renderAssessmentDocument(assessmentFixtures.worksheet, "TEACHER", demoAssessmentProfile);
  assert.match(html, /فحص ليفينهوك ماء بركة/);
  assert.match(html, /درجة لكل إسهام/);
  assert.match(html, /سلم التصحيح/);
  assert.match(html, /الكتاب المدرسي، ص ٤، ص ٥/);
  assert.match(html, /\(٢ علامتان\)/);
});

test("technical evidence IDs are hidden from every rendered mode", () => {
  for (const document of Object.values(assessmentFixtures)) {
    for (const mode of ["STUDENT", "TEACHER"] as const) {
      const html = renderAssessmentDocument(document, mode, demoAssessmentProfile);
      assert.doesNotMatch(html, /lesson-01-01:concept:/);
      assert.doesNotMatch(html, /lesson-01-01:fact:/);
      assert.doesNotMatch(html, /sourceEvidence|answerEvidence|evidenceIds/);
    }
  }
});

test("total marks are computed from nested children and reject declared mismatches", () => {
  assert.equal(computeAssessmentMarks(assessmentFixtures.worksheet), 13);
  assert.equal(computeAssessmentMarks(assessmentFixtures.monthly_exam), 13);
  assert.equal(computeAssessmentMarks(assessmentFixtures.formal_exam), 20);
  const mismatched: AssessmentDocument = {
    ...assessmentFixtures.formal_exam,
    metadata: { ...assessmentFixtures.formal_exam.metadata, totalMarks: 99 },
  };
  assert.throws(() => validateAssessmentDocument(mismatched), /totalMarks mismatch/);
});

test("nested sections, questions, parts and items are supported", () => {
  const nested = assessmentFixtures.formal_exam.sections[1]?.sections?.[0]?.questions?.[0]?.parts?.[0]?.items;
  assert.equal(nested?.length, 2);
  const html = renderAssessmentDocument(assessmentFixtures.formal_exam, "TEACHER", demoAssessmentProfile);
  assert.match(html, /أكمل العبارات ثم أجب\./);
  assert.match(html, /class="assessment-item"/);
  assert.match(html, /عدسة شيئية/);
});

test("missing school logo does not break the exam header", () => {
  const html = renderAssessmentDocument(assessmentFixtures.formal_exam, "STUDENT", {});
  const examImages = html.match(/<img[^>]*>/gu) ?? [];
  assert.equal(examImages.length, 1, "only the static exam crest may be an image");
  assert.match(examImages[0]!, /class="assessment-exam-crest"/u);
  assert.match(html, /مدرسة:/);
  assert.match(html, /العلامة الكلية/);
});

test("missing optional teacher and school fields render cleanly", () => {
  const html = renderAssessmentDocument(assessmentFixtures.monthly_exam, "STUDENT", {});
  assert.doesNotMatch(html, /undefined|null/);
  assert.match(html, /______________/);
});

test("rendered markup declares RTL Arabic", () => {
  const html = renderAssessmentDocument(assessmentFixtures.worksheet, "STUDENT", demoAssessmentProfile);
  assert.ok(html.startsWith(`<div class="assessment-root" dir="rtl" lang="ar">`));
});

test("A4 print stylesheet is present and wired into the preview route", () => {
  const css = readFileSync("src/document-engine/assessment.css", "utf8");
  assert.match(css, /@page\s*\{[\s\S]*?size:\s*A4/);
  assert.match(css, /@media\s+print/);
  assert.match(css, /direction:\s*rtl/);
  assert.match(css, /break-inside:\s*avoid/);
  assert.match(css, /@bottom-center[\s\S]*?counter\(page\)[\s\S]*?counter\(pages\)/);
  const preview = readFileSync("src/features/AssessmentPreview.tsx", "utf8");
  assert.match(preview, /assessment\.css/);
});

test("renderer supports every required question kind", () => {
  const html = renderAssessmentDocument(assessmentFixtures.formal_exam, "TEACHER", demoAssessmentProfile);
  const renderedKinds = new Set([...html.matchAll(/data-kind="([a-z_]+)"/g)].map((match) => match[1]));
  for (const kind of requiredKinds) assert.ok(renderedKinds.has(kind), `missing renderer support for ${kind}`);
});
