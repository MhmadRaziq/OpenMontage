import {test,expect} from '@playwright/test';import {readFileSync} from 'node:fs';import {execFileSync} from 'node:child_process';
import {adaptGeneratedAssessmentToArtifact} from '../../src/document-engine/structured-adapter.ts';import {compilerPackFromLessonPack} from '../../server/curriculum/assessment-route.ts';
import {reviewedWorksheetArtifact} from '../../src/document-engine/fixtures.ts';
const fixture=JSON.parse(readFileSync('tests/fixtures/practical-four-scenarios.json','utf8'));
const practical={...reviewedWorksheetArtifact,...adaptGeneratedAssessmentToArtifact(fixture.response,fixture.packs.map(compilerPackFromLessonPack),{title:'اختبار التدريب العملي',instructions:'أجب عن الأسئلة',lessonId:fixture.packs[0].lessonId}),type:'exam',target:40,createdAt:'2026-12-05',updatedAt:'2026-12-05',saved:false,difficulty:'متوازن',approach:'تدريبي',scope:{...reviewedWorksheetArtifact.scope,gradeLabel:'الصف الحادي عشر',subjectId:'subject-practical-training',subjectLabel:'التدريب العملي'},generationMeta:{mode:'real',provider:'offline-fixture',model:'none',generatedAt:'2026-12-05',sourceLessonIds:fixture.packs.map((p:any)=>p.lessonId),sourceEditionIds:[],schoolAssessment:{label:'شهري',documentType:'monthly_exam'}}};
async function start(page:any){
 await page.route('**/*',(r:any)=>{const u=new URL(r.request().url());if(!['localhost','127.0.0.1'].includes(u.hostname)||/\/api\/(generate|grounding\/generate)/.test(u.pathname))return r.abort();return r.continue();});
 await page.request.post('/api/local/session',{headers:{Origin:'http://127.0.0.1:5261'},data:{}});await page.goto('/app');await expect(page.locator('.tp-home')).toBeVisible();
}
test('worksheet MCQ layout stays readable in A4 preview and PDF',async({page},info)=>{
 await start(page);
 await page.evaluate(async artifact=>{
  document.getElementById('root')!.style.display='none';const host=document.createElement('main');host.id='worksheet-format-check';document.body.append(host);
  const previewPath='/src/features/A4DocumentPreview.tsx',componentPath='/src/components.tsx',reactPath='/node_modules/.vite/deps/react.js',domPath='/node_modules/.vite/deps/react-dom_client.js';
  const [{A4DocumentPreview},{PrintDocument},r,d]=await Promise.all([import(previewPath),import(componentPath),import(reactPath),import(domPath)]);const React=r.default??r;
  (d.createRoot??d.default.createRoot)(host).render(React.createElement(React.Fragment,null,React.createElement('div',{className:'screen-only'},React.createElement(A4DocumentPreview,{artifact,view:0})),React.createElement('div',{className:'print-only'},React.createElement(PrintDocument,{artifact,view:0}))));
 },reviewedWorksheetArtifact);
 const preview=page.locator('#worksheet-format-check .a4-preview-source'),questions=preview.locator('.unified-question');
 await expect(questions).toHaveCount(10);
 const first=questions.nth(0),shortChoiceQuestion=questions.nth(1);
 await expect(first.locator('.unified-question-heading')).toContainText('١');await expect(first.locator('.unified-question-marks')).toContainText('علامة');
 await expect(first.locator('.unified-option-label')).toHaveText(['أ','ب','ج','د']);await expect(first.locator('.unified-answer-space')).toHaveCount(0);
 await expect(questions.nth(4).locator('.unified-question-options')).toContainText('صحيح');
 await expect(questions.nth(4).locator('.unified-question-options')).toContainText('خطأ');
 await expect(questions.nth(7).locator('.unified-answer-space .unified-answer-line')).toHaveCount(2);
 await expect(first).toHaveCSS('break-inside','avoid');
 const noCollision=await first.locator('.unified-question-option').evaluateAll(rows=>rows.every(row=>{const circle=row.querySelector('.unified-option-marker')!.getBoundingClientRect(),text=row.querySelector('.unified-option-text')!.getBoundingClientRect();return !(circle.left<text.right&&circle.right>text.left&&circle.top<text.bottom&&circle.bottom>text.top);}));
 expect(noCollision).toBe(true);
 const columnCount=async()=>shortChoiceQuestion.locator('.unified-question-options').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
 if(info.project.name==='mobile')expect(await columnCount()).toBe(1);else expect(await columnCount()).toBe(2);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 if(info.project.name==='desktop'){
  await page.emulateMedia({media:'print'});const pdf=await page.pdf({path:info.outputPath('worksheet-format.pdf'),format:'A4',printBackground:true});expect(pdf.subarray(0,4).toString()).toBe('%PDF');
  const text=execFileSync('pdftotext',['-layout',info.outputPath('worksheet-format.pdf'),'-'],{encoding:'utf8'});expect(text).toContain('أ');expect(text).toContain('ب');expect(text).toContain('ج');expect(text).toContain('د');expect(text).not.toMatch(/\.{8,}/u);
 }
 await page.screenshot({path:info.outputPath('worksheet-format.png'),fullPage:true});
});
test('practical WYSIWYG preserves print hierarchy and allows text edits on desktop/mobile',async({page},info)=>{
 await start(page);const before=JSON.stringify(practical);
 await page.evaluate(async artifact=>{
  document.getElementById('root')!.style.display='none';const host=document.createElement('main');host.className='workspace';host.id='presentation-editor';document.body.append(host);
  const editorPath='/src/features/Editor.tsx',reactPath='/node_modules/.vite/deps/react.js',domPath='/node_modules/.vite/deps/react-dom_client.js';
  const [{Editor},r,d]=await Promise.all([import(editorPath),import(reactPath),import(domPath)]);const React=r.default??r;
  function Harness(){const [a,setA]=React.useState(artifact);return React.createElement(Editor,{artifact:a,update:setA,back:()=>{}});}
  (d.createRoot??d.default.createRoot)(host).render(React.createElement(Harness));
 },practical);
 const paper=page.locator('#presentation-editor .a4-preview-source');await expect(paper.locator('.assessment-problem-statement')).toHaveCount(4);
 await expect(paper.locator('.assessment-part')).toHaveCount(12);await expect(paper.locator('[data-edit-field="problemStatement"]').first()).toHaveAttribute('contenteditable','plaintext-only');
 const problem=paper.locator('[data-edit-field="problemStatement"]').first();await problem.fill('المسألة المعدلة من المعلم مع حفظ مراجع المصدر.');await page.getByRole('heading',{name:'المستند — مساحة التحرير والطباعة'}).click();await expect(problem).toHaveText('المسألة المعدلة من المعلم مع حفظ مراجع المصدر.');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await expect(page.getByLabel('علامة السؤال المحدد')).toBeDisabled();await expect(page.getByRole('button',{name:'إضافة سؤال يدوي'})).toBeVisible();
 await page.screenshot({path:info.outputPath('practical-editor.png'),fullPage:true});expect(JSON.stringify(practical)).toBe(before);
});
test('worksheet, practical exam and lesson plan document fonts and A4 PDFs remain readable',async({page},info)=>{
 await start(page);const docs=await (await page.request.get('/api/grounding/artifacts')).json();
 for(const type of ['worksheet','exam','lesson_plan']){
  const artifact=type==='exam'?practical:docs.find((a:any)=>a.type===type);expect(artifact).toBeTruthy();
  await page.emulateMedia({media:'screen'});
  await page.evaluate(async a=>{
   document.getElementById('presentation-print')?.remove();document.getElementById('root')!.style.display='none';const host=document.createElement('div');host.id='presentation-print';host.className='preview-sheet';document.body.append(host);
   const componentPath='/src/components.tsx',reactPath='/node_modules/.vite/deps/react.js',domPath='/node_modules/.vite/deps/react-dom_client.js';const [{PrintDocument},r,d]=await Promise.all([import(componentPath),import(reactPath),import(domPath)]);
   (d.createRoot??d.default.createRoot)(host).render((r.default??r).createElement(PrintDocument,{artifact:a,view:0}));
  },artifact);
  const paper=page.locator('#presentation-print .print-document');await expect(paper).toBeVisible();
  for(const media of ['screen','print'] as const){await page.emulateMedia({media});expect(await paper.evaluate(e=>getComputedStyle(e).fontFamily)).toMatch(/^Tahoma/);if(type==='exam'){
   await expect(paper.locator('.assessment-problem-statement')).toHaveCount(4);await expect(paper.locator('.assessment-question-header')).toHaveCount(0);await expect(paper.locator('.assessment-part-header')).toHaveCount(12);
   expect(await paper.locator('.assessment-root').evaluate(e=>getComputedStyle(e).fontFamily)).not.toMatch(/BeIN/i);
  }}
  if(info.project.name==='desktop'){const pdf=await page.pdf({path:info.outputPath(type+'.pdf'),format:'A4',printBackground:true});expect(pdf.subarray(0,4).toString()).toBe('%PDF');expect(pdf.length).toBeGreaterThan(1000);}
 }
});
