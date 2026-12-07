import {readFileSync} from 'node:fs';import {adaptGeneratedAssessmentToArtifact} from '../../src/document-engine/structured-adapter.ts';import {compilerPackFromLessonPack} from '../../server/curriculum/assessment-route.ts';import {test,expect} from '@playwright/test';import {execFileSync} from 'node:child_process';
test('header preview matches A4 geometry, updates live, versions and survives refresh',async({page},info)=>{
 let providers=0;await page.route('**/*',r=>{const u=new URL(r.request().url());if(/\/api\/(generate|grounding\/generate)/.test(u.pathname)){providers++;return r.abort();}if(!['127.0.0.1','localhost'].includes(u.hostname))return r.abort();return r.continue();});
 await page.request.post('/api/local/session',{headers:{Origin:'http://127.0.0.1:5261'},data:{}});
 const docs=await (await page.request.get('/api/grounding/artifacts')).json(),a=docs.find((a:any)=>a.type==='exam');
 await page.goto('/app?review='+a.id);await page.getByRole('button',{name:'طباعة / حفظ PDF',exact:true}).click();
 const dialog=page.getByRole('dialog');await expect(dialog.getByRole('region',{name:'معاينة صفحات A4'})).toBeVisible();
 const open=async()=>{await dialog.locator('.document-header-editor summary').click();};await open();
 await dialog.getByLabel('اسم المدرسة',{exact:true}).fill('مدرسة معاينة A4');await dialog.getByLabel('المديرية',{exact:true}).fill('مديرية رام الله');await dialog.getByLabel('عنوان الاختبار',{exact:true}).fill('اختبار عملي تجريبي');
 await dialog.getByLabel('اليوم',{exact:true}).fill('الأحد');await dialog.getByLabel('التاريخ',{exact:true}).fill('2026-12-06');await dialog.getByLabel('الشعبة',{exact:true}).fill('ب');await dialog.getByLabel('تعليمات الطباعة',{exact:true}).fill('اقرأ المسألة بعناية.');
 const source=dialog.locator('.a4-preview-source');await expect(source).toContainText('مدرسة معاينة A4');await expect(source).toContainText('اختبار عملي تجريبي');await expect(source).toContainText('2026-12-06');await expect(source).toContainText('اقرأ المسألة بعناية.');
 await expect(dialog.getByLabel('مبحث الطباعة')).toHaveAttribute('readonly','');await expect(dialog.getByLabel('علامة الطباعة')).toHaveAttribute('readonly','');
 const crest=source.locator('.assessment-exam-crest');await expect(crest).toBeVisible();expect((await crest.boundingBox())!.height).toBeCloseTo(76,0);
 expect(await source.locator('.assessment-document').evaluate(e=>e.getBoundingClientRect().width)).toBeCloseTo(182*96/25.4,0);
 await dialog.getByRole('checkbox',{name:'إظهار الشعار الفلسطيني'}).uncheck();await expect(crest).toHaveCount(0);await dialog.getByRole('checkbox',{name:'إظهار الشعار الفلسطيني'}).check();
 const saved=page.waitForResponse(r=>r.url().includes('/history')&&r.request().method()==='POST');await dialog.getByRole('button',{name:'حفظ بيانات الرأس في السجل'}).click();expect((await saved).ok()).toBe(true);
 const history=await (await page.request.get(`/api/grounding/artifacts/${a.id}/history`)).json();expect(history.versions.length).toBeGreaterThan(1);expect(history.versions.at(-1).snapshot.documentHeader.schoolName).toBe('مدرسة معاينة A4');expect(history.versions.at(-1).snapshot.scope).toEqual(a.scope);
 await page.reload();await page.getByRole('button',{name:'طباعة / حفظ PDF',exact:true}).click();await expect(page.getByRole('dialog').locator('.a4-preview-source')).toContainText('مدرسة معاينة A4');
 await page.getByRole('dialog').getByRole('button',{name:'معاينة بدون أدوات تعديل'}).click();await expect(page.getByRole('dialog').locator('.document-header-editor')).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:info.outputPath('a4-preview.png'),fullPage:true});
 const screenHeader=await page.getByRole('dialog').locator('.a4-preview-source .assessment-header').evaluate(e=>{const s=getComputedStyle(e);return {width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height,font:s.fontFamily};});
 await page.getByRole('dialog').getByRole('button',{name:'العودة إلى المستند',exact:true}).click();
 await page.getByRole('button',{name:'اعتماد نهائي',exact:true}).click();const approval=page.getByRole('dialog');for(const check of await approval.getByRole('checkbox').all())await check.check();await approval.getByRole('button',{name:'تحقق واعتمد نسخة نهائية للطباعة'}).click();await expect(approval).toHaveCount(0);
 await page.emulateMedia({media:'print'});
 const printHeader=await page.locator('.print-only .assessment-header').evaluate(e=>{const s=getComputedStyle(e);return {font:s.fontFamily,fontSize:getComputedStyle(e.querySelector('h1')!).fontSize};});
 expect(printHeader.font).toBe(screenHeader.font);expect(printHeader.fontSize).toBe('22.6667px');
 await page.emulateMedia({media:'screen'});
 if(info.project.name==='desktop'){
  await page.emulateMedia({media:'print'});const pdfPath=info.outputPath('edited-header.pdf');await page.pdf({path:pdfPath,format:'A4',preferCSSPageSize:true,printBackground:true});const text=execFileSync('pdftotext',['-layout',pdfPath,'-'],{encoding:'utf8'});
  expect(text).toMatch(/2026-12-06|06-12-2026/);expect(text).not.toContain('تعديل رأس المستند');expect(text).not.toContain('حفظ بيانات الرأس');expect(text).not.toContain('DEV ONLY');expect(text).not.toContain('تم الحفظ');
 }
 expect(providers).toBe(0);
});

test('worksheet, practical exam and lesson-plan A4 previews share canonical print content',async({page},info)=>{
 await page.route('**/*',r=>{const u=new URL(r.request().url());return !['localhost','127.0.0.1'].includes(u.hostname)||/\/api\/(generate|grounding\/generate)/.test(u.pathname)?r.abort():r.continue();});
 await page.request.post('/api/local/session',{headers:{Origin:'http://127.0.0.1:5261'},data:{}});await page.goto('/app');
 const docs=await (await page.request.get('/api/grounding/artifacts')).json();
 for(const type of ['worksheet','exam','lesson_plan']){
  const base=docs.find((a:any)=>a.type===type),fixture=JSON.parse(readFileSync('tests/fixtures/practical-four-scenarios.json','utf8'));const a=type==='exam'?{...base,...adaptGeneratedAssessmentToArtifact(fixture.response,fixture.packs.map(compilerPackFromLessonPack),{title:'اختبار التدريب العملي',instructions:'أجب عن المسائل',lessonId:fixture.packs[0].lessonId}),generationMeta:{...base.generationMeta,schoolAssessment:{label:'شهري',documentType:'monthly_exam'}},target:40}:base;await page.emulateMedia({media:'screen'});
  await page.evaluate(async a=>{
   document.getElementById('preview-parity')?.remove();document.getElementById('root')!.style.display='none';
   const host=document.createElement('div');host.id='preview-parity';host.dir='rtl';document.body.append(host);
   const previewPath='/src/features/A4DocumentPreview.tsx',cssPath='/src/features/document-header-preview.css',componentPath='/src/components.tsx',reactPath='/node_modules/.vite/deps/react.js',domPath='/node_modules/.vite/deps/react-dom_client.js';
   const [{A4DocumentPreview},{PrintDocument},r,d]=await Promise.all([import(previewPath),import(componentPath),import(reactPath),import(domPath),import(cssPath)]);const React=r.default??r;
   (d.createRoot??d.default.createRoot)(host).render(React.createElement(React.Fragment,null,React.createElement('div',{className:'screen-only'},React.createElement(A4DocumentPreview,{artifact:a,view:0})),React.createElement('div',{className:'print-only'},React.createElement(PrintDocument,{artifact:a,view:0}))));
  },a);
  const source=page.locator('#preview-parity .a4-preview-source');await expect(source).toContainText(a.scope.subjectLabel);
  expect(await source.textContent()).toBe(await page.locator('#preview-parity .print-only').textContent());
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:info.outputPath(`${type}-a4.png`),fullPage:true});const previewPages=await page.locator('#preview-parity .a4-page-boundary').count();
  if(info.project.name==='desktop'){
   await page.emulateMedia({media:'print'});const pdf=info.outputPath(`${type}-a4.pdf`);await page.pdf({path:pdf,format:'A4',preferCSSPageSize:true});
   const pdfInfo=execFileSync('pdfinfo',[pdf],{encoding:'utf8'});expect(Number(pdfInfo.match(/Pages:\s+(\d+)/)![1])).toBe(previewPages);const fonts=execFileSync('pdffonts',[pdf],{encoding:'utf8'});expect(fonts).toContain('Tahoma');expect(fonts).not.toContain('BEIN');
  }
 }
});
