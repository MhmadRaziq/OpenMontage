/**
 * Programmatic PDF generation for exam documents using Playwright.
 * Uses displayHeaderFooter: false to remove browser artifacts (date/time, headers/footers, page numbering).
 * Keeps Palestinian emblem and official exam header.
 * Emblem is embedded as base64 data URL for reliable PDF export.
 * For Practical Training: injects proper problemStatement from textbook exercises (not leaked answers).
 */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {adaptArtifactToAssessmentDocument} from '../src/document-engine/adapter.ts';
import {renderAssessmentDocument} from '../src/document-engine/renderer.ts';
import type {Artifact} from '../src/types.ts';
import type {AssessmentDocument, AssessmentQuestion, AssessmentSection} from '../src/document-engine/types.ts';
import {defaultProfileDb} from '../server/local/profile-db.ts';
import {openAIPilotStore} from '../server/local/openai-ledger.ts';
import {visualDbPath} from '../server/local/visual-artifacts.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname,'..');
const EMBLEM_PATH = resolve(PROJECT_ROOT,'public/assets/exam/palestinian-emblem.png');

// Cache emblem base64 for reuse
let cachedEmblemBase64: string | null = null;
async function getEmblemBase64(): Promise<string> {
  if (cachedEmblemBase64) return cachedEmblemBase64;
  const buffer = await readFile(EMBLEM_PATH);
  cachedEmblemBase64 = `data:image/png;base64,${buffer.toString('base64')}`;
  return cachedEmblemBase64;
}

interface GeneratePdfOptions {
  artifact: Artifact;
  outputPath: string;
  view?: 0|1|2|3; // 0=student, 1=teacher answer, 2=teacher rubric, 3=both
  template?: 'monthly_exam'|'formal_exam'|'worksheet';
}

// Map concept ID -> clean problem statement (scenario only, no leaked solution)
const PROBLEM_STATEMENTS: Record<string, string> = {
  // Lesson: توظيف الخوارزميات لإيجاد حلول برمجية
  'salary': 'أدخل بيانات موظف (الراتب الأساسي، العلاوات، الخصومات)، ثم احسب صافي الراتب واعرضه.',
  'bridge': 'أدخل أوقات عبور خمسة أشخاص، ثم حدّد الترتيب الأمثل لعبورهم جميعاً وأعرض الناتج.',
  'sequential': 'أدخل طول مستطيل وعرضه، ثم احسب مساحته واعرض الناتج.',
  'branching': 'أدخل ثلاثة أعداد، ثم حدّد أكبرها واعرضه.',
  'sum_loop': 'احسب مجموع الأعداد من 1 إلى 10.',
  'loop': 'أدخل عدداً، ثم احسب مجموع الأعداد من 1 إلى ذلك العدد واعرضه.',
  
  // Lesson: توظيف مخطط سير العمليات لإيجاد حلول برمجية
  'product_loop': 'احسب حاصل ضرب الأعداد من 1 إلى 10 (المضروب).',
  'shapes': 'اختر شكلاً هندسياً (مثلث/مستطيل/دائرة)، أدخل أبعاده، ثم احسب مساحته واعرضها.',
  'applications': 'أدخل البيانات المطلوبة للتطبيق، ثم نفّذ المعالجة المناسبة واعرض النتيجة.',
  
  // Fallback
  'default': 'حلّل المسألة، وحدّد مدخلاتها ومخرجاتها ومعالجتها، ثم اكتب الخوارزمية وارسم مخطط سير العمليات.',
};

/**
 * Extract the primary concept ID from evidenceRefs (e.g., "lesson:concept:sequential" -> "sequential")
 */
function extractConceptId(evidenceRefs: string[] | undefined): string | null {
  if (!evidenceRefs?.length) return null;
  for (const ref of evidenceRefs) {
    const match = ref.match(/concept:([^:]+)$/);
    if (match) return match[1];
  }
  return null;
}

/**
 * Build a map from sourceReferenceId -> evidenceIds by looking at document.sourceReferences
 */
function buildSourceRefMap(document: AssessmentDocument): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const src of document.sourceReferences ?? []) {
    map.set(src.id, src.evidenceIds ?? []);
  }
  return map;
}

/**
 * Get the best problem statement for a section based on its questions' evidenceRefs
 * (resolved via document.sourceReferences)
 */
function getProblemStatementForSection(section: AssessmentSection, document: AssessmentDocument): string {
  const sourceRefMap = buildSourceRefMap(document);
  
  // Check all questions in section for concept refs via sourceReferences
  for (const q of section.questions) {
    for (const srcId of q.sourceReferenceIds ?? []) {
      const evidenceIds = sourceRefMap.get(srcId) ?? [];
      const conceptId = extractConceptId(evidenceIds);
      if (conceptId && PROBLEM_STATEMENTS[conceptId]) {
        return PROBLEM_STATEMENTS[conceptId];
      }
    }
  }
  return PROBLEM_STATEMENTS['default'];
}

/**
 * Transform Practical Training Grade 11 monthly exam document:
 * Merge 3 flat questions per section (أ، ب، ج) into one parent question
 * with PROPER problemStatement (from textbook, not leaked answer) and 3 parts.
 */
function restructurePracticalExamDocument(document: AssessmentDocument): AssessmentDocument {
  const isPracticalMonthly = 
    document.template === 'monthly_exam' &&
    document.sections.every(s => s.questions.length === 3 &&
      s.questions.every((q, i) => q.label === ['أ)','ب)','ج)'][i]));

  if (!isPracticalMonthly) return document;

  const newSections: AssessmentSection[] = document.sections.map((section, sectionIndex) => {
    const [qA, qB, qC] = section.questions;
    
    // Get PROPER problem statement from textbook exercise (not from answer!)
    const problemStatement = getProblemStatementForSection(section, document);
    
    // Create parent question with 3 parts
    const parentQuestion: AssessmentQuestion = {
      id: section.id,
      kind: 'short_answer',
      label: `${['أ','ب','ج'][sectionIndex]})`, // section ordinal
      prompt: '',
      problemStatement,
      marks: section.marks,
      questionType: 'practical_scenario',
      cognitiveLevel: 'analysis',
      parts: [
        {
          id: qA.id,
          label: 'أ',
          prompt: qA.prompt,
          marks: qA.marks,
          answer: qA.answer,
          rubric: qA.rubric,
          items: [],
        },
        {
          id: qB.id,
          label: 'ب',
          prompt: qB.prompt,
          marks: qB.marks,
          answer: qB.answer,
          rubric: qB.rubric,
          items: [],
        },
        {
          id: qC.id,
          label: 'ج',
          prompt: qC.prompt,
          marks: qC.marks,
          answer: qC.answer,
          rubric: qC.rubric,
          items: [],
        },
      ],
      items: [],
      sourceReferenceIds: qA.sourceReferenceIds,
      visualResource: qA.visualResource,
    };

    return {
      ...section,
      questions: [parentQuestion],
    };
  });

  return {
    ...document,
    sections: newSections,
  };
}

async function generateExamPdf(options: GeneratePdfOptions): Promise<void> {
  const {artifact,outputPath,view=0,template='monthly_exam'} = options;

  // Fix duration for Practical Training Grade 11 monthly exam (should be 60 min, not 45)
  const isPracticalGrade11Monthly = 
    artifact.scope?.subjectId === 'subject-practical-training' &&
    artifact.scope?.gradeId === 'grade-11' &&
    template === 'monthly_exam' &&
    artifact.generationMeta?.assessmentEngine?.documentType === 'monthly_exam';
  
  const artifactForRender = isPracticalGrade11Monthly
    ? {...artifact, duration: 60}
    : artifact;

  // Adapt artifact to assessment document
  let document = adaptArtifactToAssessmentDocument(artifactForRender,{template});
  
  // Restructure for Practical Training: merge parts into parent question with PROPER problemStatement
  document = restructurePracticalExamDocument(document);
  
  const mode = view === 0 ? 'STUDENT' : 'TEACHER';
  const html = renderAssessmentDocument(document,mode,{schoolName:artifact.documentHeader?.schoolName??artifact.schoolName,directorateName:artifact.documentHeader?.directorate});

  // Get emblem as base64 data URL for self-contained PDF
  const emblemDataUrl = await getEmblemBase64();

  // Replace emblem src in HTML with data URL
  const htmlWithEmblem = html.replace(
    /src="\/assets\/exam\/palestinian-emblem\.png"/g,
    `src="${emblemDataUrl}"`
  );

  // Create a complete HTML page with the assessment CSS
  const fullHtml = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(artifact.title??'امتحان')}</title>
  <style>
${await readFile(resolve(PROJECT_ROOT,'src/document-engine/assessment.css'),'utf8')}
  </style>
</head>
<body>
  <div class="assessment-preview-screen">
    <article class="assessment-document assessment-document--${template}">${htmlWithEmblem}</article>
  </div>
</body>
</html>`;

  // Write HTML to temp file for debugging
  const tempHtmlPath = outputPath.replace('.pdf','.html');
  await mkdir(dirname(outputPath),{recursive:true});
  await writeFile(tempHtmlPath,fullHtml,'utf8');

  // Launch Playwright and generate PDF
  const browser = await chromium.launch({headless:true});
  try {
    const page = await browser.newPage();
    await page.setContent(fullHtml,{waitUntil:'networkidle'});
    await page.emulateMedia({media:'print'});
    
    // Generate PDF with displayHeaderFooter: false to remove browser artifacts
    await page.pdf({
      path: outputPath,
      format: 'A4',
      printBackground: true,
      displayHeaderFooter: false, // Remove browser date/time, headers/footers, page numbering
      margin: {
        top: '12mm',
        right: '10mm',
        bottom: '12mm',
        left: '10mm',
      },
      preferCSSPageSize: true,
    });
    console.log(`PDF generated: ${outputPath}`);
  } finally {
    await browser.close();
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g,(c)=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]!));
}

// CLI usage
async function main() {
  const args = process.argv.slice(2);
  if (args.length < 2 || args.includes('--help')) {
    console.log(`
Usage: npx tsx scripts/generate-exam-pdf.ts <artifact-json-path> <output-pdf-path> [options]

Options:
  --view <0|1|2|3>    View mode: 0=student (default), 1=teacher answer, 2=teacher rubric, 3=both
  --template <type>   Template: monthly_exam (default), formal_exam, worksheet

Example:
  npx tsx scripts/generate-exam-pdf.ts artifacts/exam-123.json output/exam.pdf --view 0
`);
    process.exit(1);
  }

  const artifactPath = args[0];
  const outputPath = args[1];
  const viewArg = args.indexOf('--view');
  const templateArg = args.indexOf('--template');
  const view = viewArg >= 0 ? parseInt(args[viewArg+1]) as 0|1|2|3 : 0;
  const template = templateArg >= 0 ? args[templateArg+1] as 'monthly_exam'|'formal_exam'|'worksheet' : 'monthly_exam';

  const artifactJson = await readFile(resolve(artifactPath),'utf8');
  const artifact = JSON.parse(artifactJson) as Artifact;

  await generateExamPdf({artifact,outputPath:resolve(outputPath),view,template});
}

main().catch(e=>{console.error(e);process.exit(1);});