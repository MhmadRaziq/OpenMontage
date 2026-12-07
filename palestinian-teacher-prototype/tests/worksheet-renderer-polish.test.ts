import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { assessmentFixtures, demoAssessmentProfile } from "../src/document-engine/fixtures.ts";
import { computeAssessmentMarks, countDocumentQuestions } from "../src/document-engine/marks.ts";
import { persistedV21ArtifactId, persistedV21WorksheetArtifact } from "../src/document-engine/persisted-v21-artifact.ts";
import { persistedV21WorksheetDocument } from "../src/document-engine/persisted-v21-preview.ts";
import { renderAssessmentDocument } from "../src/document-engine/renderer.ts";
import { questionFormatOf, unifiedAnswerSpace } from "../src/document-engine/question-formatting.ts";
import type { AssessmentDocument, AssessmentQuestion } from "../src/document-engine/types.ts";
import { isSafeLocalVisualAssetSrc, resolveAssessmentVisualResource } from "../src/document-engine/visual-resource.ts";

const purposes = [
  "تهيئة المتعلّم وربط الأفكار الأساسية بمعنى واضح بدلاً من التذكّر المنفصل.",
  "توظيف المعرفة في موقف أو مهمة عملية مستندة إلى المادة المصدرية.",
  "ربط الأفكار وتفسيرها أو مقارنتها بلغة الطالب.",
];
const visualPrompt = "اذكر الاحتياط الذي يوضحه الرسم عند وضع الغطاء الزجاجي.";
const visualDescription = "يوضح طريقة وضع الغطاء عند تحضير الشريحة مع مراعاة تجنب فقاعات الهواء.";

function count(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

function documentWithQuestion(question: Partial<AssessmentQuestion>): AssessmentDocument {
  const full: AssessmentQuestion = {
    id: "visual-question",
    kind: "image",
    prompt: "أجب عما يأتي.",
    marks: 1,
    ...question,
  };
  return {
    id: "test-document",
    template: "worksheet",
    metadata: { title: "ورقة عمل", totalMarks: full.marks },
    header: { kind: "worksheet" },
    instructions: [],
    sections: [{ id: "activity-1", title: "نشاط (1)", questions: [full] }],
  };
}

function renderPersisted(mode: "STUDENT" | "TEACHER"): string {
  return renderAssessmentDocument(persistedV21WorksheetDocument, mode, demoAssessmentProfile);
}

test("approved worksheet MCQs use the shared option grid without written-answer lines",()=>{
  const html=renderAssessmentDocument(assessmentFixtures.worksheet,"STUDENT",demoAssessmentProfile);
  const question=assessmentFixtures.worksheet.sections.flatMap(section=>section.questions??[]).find(item=>item.kind==="mcq");
  assert.ok(question);
  const start=html.indexOf(`data-question-id="${question.id}"`),end=html.indexOf("data-question-id=",start+24);
  const block=html.slice(start,end<0?undefined:end);
  assert.match(block,/unified-question-options/u);
  assert.match(block,/unified-option-marker/u);
  assert.doesNotMatch(block,/unified-answer-space/u);
  const styles=readFileSync("src/document-engine/question-formatting.css","utf8");
  assert.match(styles,/\.unified-question-options\s*\{[^}]*grid-template-columns:\s*repeat\(2/u);
  assert.match(styles,/\.unified-question-options--single-column\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/u);
  assert.doesNotMatch(readFileSync("src/document-engine/assessment.css","utf8"),/\.assessment-options\s*\{/u);
});

test("shared question rules cover the six teacher question formats and preserve response space",()=>{
  const cases=[
    [{kind:"mcq"},"mcq",0],
    [{kind:"true_false"},"true_false",0],
    [{kind:"short_answer",prompt:"عرّف المتغير."},"short_answer",1],
    [{kind:"essay",prompt:"اشرح بالتفصيل أثر الحل."},"long_answer",5],
    [{questionType:"practical_scenario"},"practical_scenario",3],
    [{prompt:"اكتب خوارزمية الحل."},"algorithm",5],
    [{prompt:"ارسم مخطط سير العمليات."},"flowchart",0],
  ] as const;
  for(const [input,format,lines] of cases){
    assert.equal(questionFormatOf(input),format);
    assert.equal(unifiedAnswerSpace(input).lines,lines);
    assert.equal(Boolean(unifiedAnswerSpace(input).drawingArea),format==="flowchart");
  }
  const baseline=renderAssessmentDocument(assessmentFixtures.worksheet,"STUDENT",demoAssessmentProfile);
  assert.equal(count(baseline,"unified-question unified-question--"),10);
  assert.equal(count(baseline,"class=\"assessment-option unified-question-option"),16);
});

test("student hides activity-purpose prose while teacher keeps it", () => {
  const student = renderPersisted("STUDENT");
  const teacher = renderPersisted("TEACHER");
  for (const purpose of purposes) {
    assert.equal(count(student, purpose), 0, `student should not print: ${purpose}`);
    assert.ok(teacher.includes(purpose), `teacher should print: ${purpose}`);
  }
  assert.doesNotMatch(student, /الغرض التربوي/u);
  assert.match(teacher, /الغرض التربوي/u);
  assert.equal(count(student, 'class="assessment-section-title"'), 3);
  assert.equal(count(teacher, 'class="assessment-section-title"'), 3);
});

test("visual question renders visual, then instruction, then items without duplicating the prompt", () => {
  const student = renderPersisted("STUDENT");
  const teacher = renderPersisted("TEACHER");
  for (const html of [student, teacher]) {
    assert.equal(count(html, visualPrompt), 1, "parent and only child must print the prompt once");
    const visual = html.indexOf("assessment-figure--grounded");
    const instruction = html.indexOf("assessment-visual-instruction");
    const items = html.indexOf("assessment-visual-items");
    assert.ok(visual >= 0 && visual < instruction && instruction < items);
    assert.match(html, /\(١ علامة\)/u);
  }
});

test("a canonical local image asset renders the actual asset in the student worksheet", () => {
  const document = documentWithQuestion({
    visualResource: {
      status: "asset",
      asset: { src: "/assets/grounding/lesson-01-01/figure-2.webp", alt: "رسم للغطاء الزجاجي" },
      description: "وصف مصدرى",
    },
  });
  const html = renderAssessmentDocument(document, "STUDENT", demoAssessmentProfile);
  assert.match(html, /<img class="assessment-grounded-image" src="\/assets\/grounding\/lesson-01-01\/figure-2\.webp" alt="رسم للغطاء الزجاجي">/u);
  assert.doesNotMatch(html, /role="img"/u);
});

test("description-only visual stays a textual source task, never a fake image", () => {
  const student = renderPersisted("STUDENT");
  assert.match(student, /assessment-figure--source-text/u);
  assert.match(student, /assessment-visual-source-task/u);
  assert.ok(student.includes(visualDescription));
  assert.doesNotMatch(student, /role="img"/u);
  assert.doesNotMatch(student, /assessment-grounded-visual-surface/u);
  assert.doesNotMatch(student, /مادة بصرية من المصدر/u);
  assert.doesNotMatch(student, /<img/u);

  const resource = resolveAssessmentVisualResource({
    visualRef: "lesson-01-01:figure:2",
    visualCaption: visualDescription,
  });
  assert.deepEqual(resource, { status: "description_only", description: visualDescription });
});

test("unsupported visual refs fail safely without an image or a throw", () => {
  assert.equal(isSafeLocalVisualAssetSrc("https://example.com/figure.png"), false);
  assert.equal(isSafeLocalVisualAssetSrc("data:image/png;base64,AAAA"), false);
  assert.equal(isSafeLocalVisualAssetSrc("/assets/figure.png"), true);
  assert.equal(
    resolveAssessmentVisualResource({ visualRef: "https://example.com/figure.png" })?.status,
    "unsupported",
  );
  const html = renderAssessmentDocument(documentWithQuestion({
    prompt: "أجب عن السؤال النصي.",
    visualRef: "https://example.com/figure.png",
  }), "STUDENT", demoAssessmentProfile);
  assert.match(html, /أجب عن السؤال النصي\./u);
  assert.doesNotMatch(html, /<img|role="img"|example\.com/u);
});

test("structured comparison metadata renders two sides with answer rows", () => {
  const student = renderPersisted("STUDENT");
  const teacher = renderPersisted("TEACHER");
  for (const html of [student, teacher]) {
    assert.match(html, /assessment-table--two-sided/u);
    assert.match(html, /<th>وجه المقارنة<\/th><th>خلايا بشرة الصبار<\/th><th>خلايا الفلين<\/th>/u);
    assert.match(html, /<th scope="row">كون الخلية حية<\/th>/u);
    assert.match(html, /<th scope="row">وجود الأنوية<\/th>/u);
  }
  assert.equal(count(student, "...................."), 4);
  assert.ok(teacher.includes("حية"));
  assert.ok(teacher.includes("ميتة"));
  assert.ok(teacher.includes("تحتوي على أنوية"));
  assert.ok(teacher.includes("لا تحتوي على أنوية"));
});

test("legacy comparisons remain safe without structured metadata", () => {
  const html = renderAssessmentDocument(documentWithQuestion({
    kind: "comparison",
    questionType: "comparison",
    prompt: "قارن بين حالتين.",
    marks: 2,
  }), "STUDENT", demoAssessmentProfile);
  assert.match(html, /assessment-table--comparison/u);
  assert.doesNotMatch(html, /assessment-table--two-sided/u);
  assert.match(html, /<th>وجه المقارنة<\/th><th>الوصف<\/th>/u);
});

test("latest persisted artifact keeps its prompts, marks, activities and question count", () => {
  const db = new DatabaseSync("data/teacher-platform.sqlite3.artifacts.sqlite3", { readOnly: true });
  try {
    const row = db.prepare("SELECT original FROM visual_artifacts WHERE id=?").get(persistedV21ArtifactId) as
      | { original: string }
      | undefined;
    assert.ok(row, "latest persisted V2.1 artifact must exist");
    assert.deepEqual(JSON.parse(row!.original), persistedV21WorksheetArtifact);
  } finally {
    db.close();
  }
  assert.equal(persistedV21WorksheetArtifact.questions.length, 10);
  assert.equal(persistedV21WorksheetArtifact.target, 13);
  assert.equal(persistedV21WorksheetArtifact.sections.length, 3);
  assert.equal(computeAssessmentMarks(persistedV21WorksheetDocument), 13);
  assert.equal(countDocumentQuestions(persistedV21WorksheetDocument), 10);
  assert.equal(persistedV21WorksheetDocument.sections.length, 3);
});

test("offline preview rendering makes no provider calls and prints no technical metadata", () => {
  let calls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => {
    calls += 1;
    throw new Error("provider call attempted during offline preview");
  }) as typeof fetch;
  try {
    renderPersisted("STUDENT");
    renderPersisted("TEACHER");
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(calls, 0);
  for (const mode of ["STUDENT", "TEACHER"] as const) {
    const html = renderPersisted(mode);
    assert.doesNotMatch(html, /lesson-01-01:|provider|openai|ollama|GroundingPack|localhost|127\.0\.0\.1/iu);
  }
});

test("browser print guidance stays explicit without CSS header hacks", () => {
  const readme = readFileSync("README.md", "utf8");
  assert.match(readme, /Disable "Headers and footers" in the browser print dialog\./u);
  const preview = readFileSync("src/features/AssessmentPreview.tsx", "utf8");
  assert.match(preview, /window\.print\(\)/u);
  assert.match(preview, /الترويسة والتذييل/u);
});
