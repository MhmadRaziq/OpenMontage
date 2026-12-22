import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { inflateSync } from "node:zlib";
import { grade8ScienceMonthlyExamDryRun, grade8ScienceMonthlyExamResponse, lesson01GroundingPack } from "../src/assessment-generation/index.ts";
import { adaptArtifactToAssessmentDocument } from "../src/document-engine/adapter.ts";
import { PALESTINIAN_EMBLEM_SRC, renderFormalExamHeaderHtml } from "../src/document-engine/exam-header.ts";
import { demoAssessmentProfile, reviewedWorksheetArtifact } from "../src/document-engine/fixtures.ts";
import { buildMonthlyExamDocument } from "../src/document-engine/monthly-exam-document.ts";
import { renderAssessmentDocument } from "../src/document-engine/renderer.ts";
import { examTypeOptions, isSupportedExamDocumentType, supportedExamDocumentType } from "../src/lib/exam-types.ts";
import { visibleDocumentTypeCards } from "../src/lib/document-types.ts";

const mainSource = readFileSync("src/main.tsx", "utf8");
const builderCss = readFileSync("src/exam-builder.css", "utf8");
const documentCss = readFileSync("src/document-engine/assessment.css", "utf8");
const examHeaderSource = readFileSync("src/document-engine/exam-header.ts", "utf8");
const rendererSource = readFileSync("src/document-engine/renderer.ts", "utf8");
const indexHtml = readFileSync("index.html", "utf8");
const emblemBytes = readFileSync("public/assets/exam/palestinian-emblem.png");

function pngInfo(bytes: Buffer): { width: number; height: number; colorType: number; cornerAlpha: number[] } {
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], "emblem must be a PNG");
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  const colorType = bytes[25]!;
  const chunks: Buffer[] = [];
  for (let offset = 8; offset < bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString("ascii", offset + 4, offset + 8);
    if (type === "IDAT") chunks.push(bytes.subarray(offset + 8, offset + 8 + length));
    offset += length + 12;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  assert.equal(colorType, 6, "emblem PNG must retain an alpha channel");
  assert.equal(raw.length, (stride + 1) * height, "unexpected PNG scanline size");
  const rowStart = (row: number) => row * (stride + 1) + 1;
  const corners = [rowStart(0), rowStart(0) + (width - 1) * 4, rowStart(height - 1), rowStart(height - 1) + (width - 1) * 4];
  return { width, height, colorType, cornerAlpha: corners.map((index) => raw[index + 3]!) };
}

const monthlyDocument = buildMonthlyExamDocument({
  response: grade8ScienceMonthlyExamResponse,
  groundingPack: lesson01GroundingPack,
  profile: demoAssessmentProfile,
});
const monthlyHtml = renderAssessmentDocument(monthlyDocument, "STUDENT", demoAssessmentProfile);
const worksheetHtml = renderAssessmentDocument(
  adaptArtifactToAssessmentDocument(reviewedWorksheetArtifact),
  "STUDENT",
  demoAssessmentProfile,
);

function configPageSource(): string {
  const start = mainSource.indexOf('{page === "config" && (');
  const end = mainSource.indexOf('{page === "editor" && artifact && (', start);
  assert.ok(start >= 0 && end > start, "config page source was not found");
  return mainSource.slice(start, end);
}

test("exam type selector renders the school assessment choices", () => {
  assert.deepEqual(examTypeOptions.map((option) => option.value), [
    "daily_exam", "monthly_exam", "daily_exam_2", "final_exam", "midterm_exam",
  ]);
  assert.deepEqual(examTypeOptions.map((option) => option.labelAr), [
    "يومي 1", "اختبار شهري", "يومي 2", "اختبار نهائي", "اختبار نصفي",
  ]);
  assert.deepEqual(examTypeOptions.map((option) => option.enabled), [true, true, true, true, false]);

  for (const text of [
    "اختر نوع الاختبار المطلوب إنشاؤه.",
    "اختبار دوري قصير لقياس تقدم الطلبة",
    "سيكون متاحًا قريبًا",
    "قريبًا",
    "exam-type-options",
    "data-exam-type={option.value}",
    "type=\"radio\"",
    "aria-label={option.labelAr}",
    "disabled={!option.enabled || busy}",
    "onChange={() => selectExamType(option.value)}",
    "checked={documentType === option.value}",
    "icon: \"calendar\"",
    "icon: \"book\"",
    "icon: \"brand\"",
  ]) assert.ok(mainSource.includes(text), `missing selector UI text: ${text}`);

  assert.doesNotMatch(mainSource, /value=\{option\.value\}/u);
  assert.doesNotMatch(mainSource, /[\u{1F300}-\u{1FAFF}]/u);
  assert.match(indexHtml, /<html lang="ar" dir="rtl">/u);
  assert.ok(examHeaderSource.includes('dir="rtl" lang="ar"'));
});

test("visible document types contain each assessment subtype exactly once", () => {
  const ids = visibleDocumentTypeCards().map((card) => card.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("school assessment subtypes are selectable; unsupported midterm stays blocked", () => {
  assert.equal(supportedExamDocumentType, "monthly_exam");
  assert.equal(isSupportedExamDocumentType("monthly_exam"), true);
  assert.equal(isSupportedExamDocumentType("midterm_exam"), false);
  assert.equal(isSupportedExamDocumentType("final_exam"), true);
  assert.ok(mainSource.includes('if (task !== "exam" || !isSupportedExamDocumentType(nextDocumentType)) return;'));
  assert.ok(mainSource.includes('(!curriculumFixtureMode && !developmentAllowed && task === "exam" && !documentType)'));
  assert.ok(mainSource.includes('(task === "exam" && total !== config.target)'));
});

test("builder summary is document-type aware and never exposes internals", () => {
  const configPage = configPageSource();
  for (const text of [
    "ملخص الاختبار",
    "ملخص الورقة",
    'task === "exam"',
    "exam-summary-grid",
    "نوع الاختبار:",
    "العلامة:",
    "المدة:",
    "عدد الفقرات:",
    "المستوى:",
    "الدروس:",
    "examTypeLabel(documentType)?.replace(/^اختبار\\s+/u, \"\")",
    "معاينة رأس الاختبار",
    'data-testid="exam-header-preview"',
  ]) assert.ok(configPage.includes(text), `missing builder summary text: ${text}`);

  assert.doesNotMatch(configPage, /\{documentType\}/u);
  assert.doesNotMatch(configPage, /GroundingPack|provider|model|OpenAI/iu);
  assert.ok(configPage.includes('!curriculumFixtureMode && task !== "exam" && <p className="muted">'));
});

test("local authentic emblem asset is transparent, emblem-only and print-safe", () => {
  assert.equal(PALESTINIAN_EMBLEM_SRC, "/assets/exam/palestinian-emblem.png");
  assert.equal(existsSync("public/assets/exam/palestinian-eagle.svg"), false, "the old decorative eagle asset must be removed");
  const info = pngInfo(emblemBytes);
  assert.equal(info.width, 453);
  assert.equal(info.height, 615);
  assert.equal(info.colorType, 6);
  assert.deepEqual(info.cornerAlpha, [0, 0, 0, 0], "corners must be transparent, not a white canvas");
  assert.equal((monthlyHtml.match(/class="assessment-exam-crest"/gu) ?? []).length, 1);
  assert.ok(monthlyHtml.includes(`src="${PALESTINIAN_EMBLEM_SRC}"`));
  assert.doesNotMatch(monthlyHtml, /https?:\/\//u);
  assert.match(monthlyHtml, /دولـــــــــة فلســــــــــــطين/u);
  assert.match(monthlyHtml, /وزارة التربية و التعليم العالي/u);
  assert.doesNotMatch(monthlyHtml, /المركز الوطني للقياس والتقويم/u);
});

test("worksheet stays lighter and never renders the emblem", () => {
  assert.match(worksheetHtml, /assessment-header--worksheet/u);
  assert.doesNotMatch(worksheetHtml, /assessment-exam-crest|palestinian-emblem|palestinian-eagle/iu);
  assert.doesNotMatch(worksheetHtml, /ملخص الاختبار/u);
});

test("builder preview and final exam header share the same formal data", () => {
  const previewHeader = {
    kind: "exam" as const,
    examTypeLabel: "اختبار شهري",
    subject: "العلوم والحياة",
    grade: "الصف الثامن الأساسي",
    semester: "الفصل الدراسي الأول",
    academicYear: demoAssessmentProfile.academicYear,
    section: demoAssessmentProfile.defaultClassSection,
    duration: "٣٥ دقيقة",
  };
  const preview = renderFormalExamHeaderHtml({
    header: previewHeader,
    profile: demoAssessmentProfile,
    total: 20,
    template: "monthly_exam",
  });

  for (const text of [
    PALESTINIAN_EMBLEM_SRC,
    "دولـــــــــة فلســــــــــــطين",
    "وزارة التربية و التعليم العالي",
    "مديرية التربية والتعليم",
    "مدرسة",
    "اختبار شهري",
    "العلوم والحياة",
    "الثامن الأساسي",
    "الفصل الدراسي الأول",
    "٢٠٢٦/٢٠٢٧",
    "مدرسة النور الأساسية",
    "التاريخ:</strong> ____ / ____ / ٢٠٢٦",
    "المدة الزمنية:</strong> ٣٥ دقيقة",
    "العلامة الكلية:</strong> ٢٠",
    "اسم الطالب",
    'dir="rtl" lang="ar"',
    'data-exam-origin="school-generated"',
  ]) {
    assert.ok(preview.includes(text), `preview missing ${text}`);
    assert.ok(monthlyHtml.includes(text), `final exam missing ${text}`);
  }
});

test("formal header hierarchy preserves RTL and never repeats the unit/lesson scope", () => {
  const crest = monthlyHtml.indexOf("assessment-exam-crest");
  const right = monthlyHtml.indexOf("assessment-exam-cell--right");
  const center = monthlyHtml.indexOf("assessment-exam-cell--center");
  const left = monthlyHtml.indexOf("assessment-exam-cell--left");
  const title = monthlyHtml.indexOf("<h1>اختبار شهري</h1>");
  const student = monthlyHtml.indexOf("اسم الطالب");
  const instructions = monthlyHtml.indexOf("assessment-instructions");

  assert.ok(right >= 0 && right < center && center < crest && crest < left && left < title);
  assert.ok(title < student && student < instructions);
  assert.match(monthlyHtml, /assessment-exam-cell--right[\s\S]*دولـــــــــة فلســــــــــــطين[\s\S]*وزارة التربية و التعليم العالي[\s\S]*مديرية التربية والتعليم:[\s\S]*مدرسة:/u);
  assert.match(monthlyHtml, /assessment-exam-cell--center[\s\S]*assessment-exam-crest/u);
  assert.match(monthlyHtml, /assessment-exam-cell--left[\s\S]*المبحث:[\s\S]*الصف:[\s\S]*التاريخ:[\s\S]*المدة الزمنية:/u);
  assert.match(monthlyHtml, /assessment-exam-title-row[\s\S]*اختبار شهري[\s\S]*العلامة الكلية:/u);
  assert.match(monthlyHtml, /لواء المركزية/u);
  assert.doesNotMatch(monthlyHtml, /مديرية التربية والتعليم: مديرية التربية والتعليم/u);
  // The unit/lesson scope row was removed from the formal exam header for good.
  assert.doesNotMatch(monthlyHtml, /assessment-exam-scope|الوحدة:|الدرس:/u);
  assert.doesNotMatch(documentCss, /assessment-exam-scope/u);
  assert.match(documentCss, /\.assessment-exam-crest\s*\{[^}]*width:\s*auto[^}]*height:\s*76px[^}]*object-fit:\s*contain/su);
  assert.match(documentCss, /@media print\s*\{[\s\S]*\.assessment-exam-crest\s*\{[^}]*height:\s*76px/su);
});

test("builder spacing and accessibility rules cover desktop widths and focus", () => {
  for (const rule of [
    "@media (min-width: 1280px)",
    "@media (min-width: 1600px)",
    "@media (max-width: 820px)",
    "grid-template-columns: repeat(3, minmax(0, 1fr))",
    "grid-template-columns: auto auto minmax(0, 1fr)",
    "min-block-size: 78px",
    ":has(input:focus-visible)",
    ":has(input:checked)",
    "accent-color: var(--action)",
    "exam-type-title",
    "exam-header-preview-sheet",
    "mix-total-cell",
  ]) assert.ok(builderCss.includes(rule), `missing builder CSS rule: ${rule}`);
  assert.doesNotMatch(builderCss, /exam-type-option--soon[\s\S]*gold-wash/su);
});

test("preview and final monthly renderer use the one canonical formal header component", () => {
  assert.equal((mainSource.match(/renderFormalExamHeaderHtml\(/gu) ?? []).length, 1);
  assert.equal((rendererSource.match(/renderFormalExamHeaderHtml\(/gu) ?? []).length, 1);
  assert.ok(mainSource.includes('dangerouslySetInnerHTML={{ __html: examHeaderPreviewHtml }}'));
  assert.ok(rendererSource.includes("renderFormalExamHeaderHtml({"));
  assert.ok(examHeaderSource.includes('headerAuthorityMode = "school"'));
  assert.ok(examHeaderSource.includes('if (headerAuthorityMode !== "school")'));
  assert.throws(() => renderFormalExamHeaderHtml({
    header: { kind: "exam", examTypeLabel: "اختبار شهري" },
    profile: demoAssessmentProfile,
    total: 20,
    template: "monthly_exam",
    headerAuthorityMode: "authorized_official",
  }), /Only school-generated exam headers/);
});

test("offline exam preview keeps provider, Luna and Terra calls at zero", () => {
  assert.equal(grade8ScienceMonthlyExamDryRun.providerCalls, 0);
  assert.equal(grade8ScienceMonthlyExamDryRun.lunaCalls, 0);
  assert.equal(grade8ScienceMonthlyExamDryRun.terraCalls, 0);
  assert.equal(grade8ScienceMonthlyExamDryRun.status, "READY");
});
