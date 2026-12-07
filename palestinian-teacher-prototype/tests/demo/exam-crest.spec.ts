import {test,expect} from '@playwright/test';
test('exam emblem stays compact under the application image rules in screen and print media',async({page})=>{
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(!['localhost','127.0.0.1'].includes(url.hostname)||/\/api\/(generate|grounding\/generate)/.test(url.pathname))return route.abort();
  return route.continue();
 });
 await page.request.post('/api/local/session',{headers:{Origin:'http://127.0.0.1:5261'},data:{}});
 await page.goto('/app');await expect(page.locator('.tp-home')).toBeVisible();
 await page.evaluate(async()=>{
  const path='/src/document-engine/exam-header.ts';const {renderFormalExamHeaderHtml}=await import(path);
  const preview=document.createElement('div');preview.className='preview-sheet';preview.id='crest-regression';
  preview.innerHTML='<article class="print-document assessment-print-document">'+renderFormalExamHeaderHtml({
   header:{subject:'تطبيقات الهواتف الذكية',grade:'الصف الحادي عشر',examTypeLabel:'اختبار شهري',semester:'سنوي',academicYear:'2026/27',duration:'45 دقيقة'},
   profile:{schoolName:'مدرسة الاختبار'},total:20,template:'monthly_exam'})+'</article>';
  document.body.append(preview);
 });
 const crest=page.locator('#crest-regression .assessment-exam-crest');await expect(crest).toBeVisible();
 for(const media of ['screen','print'] as const){
  await page.emulateMedia({media});
  const size=await crest.boundingBox();expect(size).not.toBeNull();expect(size!.height).toBeCloseTo(76,0);expect(size!.width).toBeLessThanOrEqual(92);
  expect(await crest.evaluate(e=>getComputedStyle(e).objectFit)).toBe('contain');
 }
});

test('complete worksheet, monthly exam and lesson plan retain their own headers in desktop and A4 PDF',async({page},info)=>{
 test.skip(info.project.name!=='desktop','PDF geometry is checked in desktop Chromium');
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(!['localhost','127.0.0.1'].includes(url.hostname)||/\/api\/(generate|grounding\/generate)/.test(url.pathname))return route.abort();
  return route.continue();
 });
 await page.request.post('/api/local/session',{headers:{Origin:'http://127.0.0.1:5261'},data:{}});
 await page.goto('/app');await expect(page.locator('.tp-home')).toBeVisible();
 const docs=await (await page.request.get('/api/grounding/artifacts')).json();
 for(const type of ['worksheet','exam','lesson_plan']){
  const a=docs.find((d:any)=>d.type===type);expect(a).toBeTruthy();
  if(type!=='lesson_plan')a.generationMeta={...a.generationMeta,assessmentEngine:{...a.generationMeta?.assessmentEngine,documentType:type==='exam'?'monthly_exam':'worksheet'}};
  await page.emulateMedia({media:'screen'});
  await page.evaluate(async artifact=>{
   document.getElementById('full-document-regression')?.remove();
   document.getElementById('root')!.style.display='none';
   const preview=document.createElement('div');preview.className='preview-sheet';preview.id='full-document-regression';document.body.append(preview);
   const componentPath='/src/components.tsx',reactPath='/node_modules/.vite/deps/react.js',domPath='/node_modules/.vite/deps/react-dom_client.js';
   const [{PrintDocument},reactModule,domModule]=await Promise.all([import(componentPath),import(reactPath),import(domPath)]);
   const React=reactModule.default??reactModule,createRoot=domModule.createRoot??domModule.default.createRoot;
   createRoot(preview).render(React.createElement(PrintDocument,{artifact,view:0}));
  },a);
  const paper=page.locator('#full-document-regression');await expect(paper.locator('.print-document')).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);
  const crest=paper.locator('.assessment-exam-crest');await expect(crest).toHaveCount(type==='exam'?1:0);
  if(type==='exam'){
   const screen=await crest.boundingBox();expect(screen!.height).toBeCloseTo(76,0);
   expect(await paper.locator('.assessment-exam-grid').evaluate(e=>e.getBoundingClientRect().height)).toBeLessThan(320);
  }
  await page.emulateMedia({media:'print'});
  if(type==='exam'){const print=await crest.boundingBox();expect(print!.height).toBeCloseTo(76,0);expect(print!.width).toBeLessThanOrEqual(92);}
  await page.screenshot({path:info.outputPath(`${type}-print.png`),fullPage:true});
  const pdf=await page.pdf({path:info.outputPath(`${type}.pdf`),format:'A4',printBackground:true});
  expect(pdf.subarray(0,4).toString()).toBe('%PDF');expect(pdf.length).toBeGreaterThan(1000);
 }
});
