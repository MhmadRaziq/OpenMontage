import {test,expect,type Page} from '@playwright/test';
import {mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {grade11CatalogFixture} from '../fixtures/grade11-catalog';
const d=grade11CatalogFixture();
const OUT=process.env.MUSANED_FIDELITY_OUTPUT??'reference/production/fresh-account-comparisons/states';
const HEADERS={Origin:'http://127.0.0.1:5271'};
test.use({baseURL:'http://127.0.0.1:5271',storageState:{cookies:[],origins:[]}});

type Meta={tool:string;step:string;route:string;title:string;dir:string;lang:string;bodyDirection:string;scrollWidth:number;scrollHeight:number;viewport:{width:number;height:number;dpr:number};overflow:boolean;palestinianCurriculum:boolean;bodyExcerpt:string;capturedAt:string;note?:string};

async function profile(page:Page,pairs:string[]=[d.pair]){
 await page.request.post('/__test/reset');
 await page.request.post('/api/local/session',{headers:HEADERS,data:{}});
 const response=await page.request.post('/api/local/profile',{headers:HEADERS,data:{role:'school_teacher',school:'مدرسة الاختبار',step:4,completed:true,resource:null,teachingPairs:pairs}});
 expect(response.ok()).toBe(true);
}

async function capture(page:Page,tool:string,step:string,note?:string){
 const dir=`${OUT}/${tool}/${step}`;mkdirSync(dir,{recursive:true});
 if(tool==='worksheet'){
  const offset=step==='10-result'?162:/^(11-answer-key|12-marking-scheme|14-marking-scheme|16-pdf-preparing|16-pdf-downloaded)$/.test(step)?89:null;
  if(offset!==null) await page.evaluate(y=>window.scrollTo({top:y,behavior:'instant'}),offset);
 }
 const flags=await page.evaluate(()=>{const b=document.body;const text=b.innerText;
  return {scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,innerWidth:window.innerWidth,
   dir:document.documentElement.dir||'',lang:document.documentElement.lang||'',
   bodyDirection:getComputedStyle(b).direction,palestinianCurriculum:/فهرس المنهاج الفلسطيني|المنهاج الفلسطيني/.test(text),
   bodyExcerpt:text.replace(/\s+/g,' ').slice(0,260)};});
 await page.evaluate(()=>document.fonts.ready);
 await page.waitForTimeout(250);
 await page.screenshot({path:`${dir}/viewport.png`,animations:'disabled'});
 await page.screenshot({path:`${dir}/full-page.png`,fullPage:true,animations:'disabled'});
 const meta:Meta={tool,step,route:page.url(),title:await page.title(),dir:flags.dir,lang:flags.lang,bodyDirection:flags.bodyDirection,
  scrollWidth:flags.scrollWidth,scrollHeight:flags.scrollHeight,viewport:{width:893,height:648,dpr:2},overflow:flags.scrollWidth>flags.innerWidth,
  palestinianCurriculum:flags.palestinianCurriculum,bodyExcerpt:flags.bodyExcerpt,capturedAt:new Date().toISOString(),...(note?{note}:{})};
 writeFileSync(`${dir}/meta.json`,JSON.stringify(meta,null,2)+'\n');
 if(tool==='worksheet'||tool==='lesson-plan'){
  const measurements=await page.evaluate(()=>{
   const selectors=['.worksheet-output-heading h1','.worksheet-secondary-row','.worksheet-back','.tool-generation-state','.tool-generation-art','.worksheet-generating-art','.tool-generation-state h2','.tool-generation-state p','.tool-generation-pulse','.worksheet-output','.worksheet-output-head','.worksheet-output-actions button','.worksheet-output-sub','.worksheet-result-tabs .document-view-picker > button','.worksheet-document-sheet','.worksheet-inline-source .assessment-header','dialog[open]','.worksheet-pdf-notice','.lesson-plan-output-head h1','.lesson-plan-output-actions button','.lesson-plan-output-secondary','.lesson-plan-output .document-result-canvas','.lesson-plan-output .print-document--lesson-plan h1'];
   return {scrollY:window.scrollY,theme:document.documentElement.dataset.theme,elements:selectors.flatMap(selector=>Array.from(document.querySelectorAll(selector)).map(element=>{
    const {x,y,width,height}=element.getBoundingClientRect();
    const {backgroundColor,borderRadius,boxShadow,color,fontSize,gap,lineHeight,padding}=getComputedStyle(element);
    return {selector,rect:{x,y,width,height},style:{backgroundColor,borderRadius,boxShadow,color,fontSize,gap,lineHeight,padding}};
   }))};
  });
  writeFileSync(`${dir}/geometry.json`,JSON.stringify(measurements,null,2)+'\n');
 }
 console.log('CAPTURE',tool,step,JSON.stringify({route:meta.route,overflow:meta.overflow,dir:meta.dir,lang:meta.lang,height:meta.scrollHeight}));
 return meta;
}

const flowOf=(page:Page,tool:string)=>page.locator(`[data-source-section="tool-${tool}"]`);
const action=(page:Page,name:string)=>page.locator(`main [data-tool-action="${name}"]`);

test.afterAll(()=>{rmSync('test-results/fresh-fidelity',{recursive:true,force:true});});

test('worksheet states',async({page})=>{
 await profile(page,[d.pair]);
 await page.goto('/app/create/worksheet');
 if(process.env.MUSANED_FIDELITY_DARK==='1'){
  await page.locator('header [data-theme-toggle]:visible').first().click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 }
 const flow=flowOf(page,'worksheet');await expect(flow).toBeVisible();
 await capture(page,'worksheet','01-input','Musaned content picker at /app/create/worksheet; grade and subject are preset from the teacher profile, so TeachPad\'s fresh-selection input state maps to an already-scoped picker.');

 await flow.getByRole('button',{name:/توظيف الخوارزميات لإيجاد حلول برمجية/}).first().click();
 await headroom(page);
 await capture(page,'worksheet','04-lesson-selected','The selected book and unit filter are visible; lesson selection is retained across unit filters.');

 await flow.locator('[data-tool-action="step_next"]').click();
 await expect(action(page,'generate')).toBeVisible();
 await capture(page,'worksheet','06-customize','Step 2 worksheet configuration: question-type rows, marks, duration and difficulty.');

 const rows=page.locator('[data-tool-action="question_type_toggle"]');const count=await rows.count();
 for(let index=1;index<count;index++){const row=rows.nth(index);if(await row.getAttribute('aria-pressed')==='true')await row.click();}
 await capture(page,'worksheet','07-minimal-config','All optional question types switched off, leaving the minimum worksheet configuration.');

 let releaseReadiness:()=>void=()=>{};
 const readinessGate=new Promise<void>(resolve=>{releaseReadiness=resolve;});
 await page.route('**/api/grounding/readiness',async route=>{await readinessGate;await route.continue();});
 let release:()=>void=()=>{};const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/api/grounding/generate',async route=>{await gate;await route.continue();});
 const generate=action(page,'generate');await generate.click();
 const loader=page.locator('.tool-generation-state');
 await expect(loader.getByRole('status')).toBeVisible();
 await expect(loader.getByRole('heading')).toContainText('جارٍ التحقق من الدروس المحددة');
 await capture(page,'worksheet','08-generating','Source readiness pending.');
 releaseReadiness();
 await expect(loader.getByRole('heading')).toContainText('جارٍ إعداد نموذج الإجابة');
 await capture(page,'worksheet','09-writing-questions','Document and answer key are generated in the same pending request.');
 release();
 await expect(page.locator('.source-document-workspace .context-title')).toBeVisible();
 await page.unroute('**/api/grounding/generate');
 await expect(page.locator('.worksheet-output-actions')).toBeFocused();
 await expect(page.locator('#worksheet-answer-ready')).toContainText('نموذج الإجابة جاهز');
 const primaryActions=page.locator('.worksheet-output-actions button');
 await expect(primaryActions).toHaveText(['نسخ','PDF','مشاركة','حفظ']);
 await capture(page,'worksheet','10-result-entry','Natural result landing, with focus on the first visible action group.');
 await capture(page,'worksheet','10-result','Document workspace, student copy, draft state.');

 const result=page.locator('[data-worksheet-result]');
 const canvas=result.getByRole('region',{name:'محتوى المستند',exact:true});
 const views=canvas.getByRole('group',{name:'نسخة الطباعة',exact:true});
 await views.getByRole('button',{name:'نموذج الإجابة',exact:true}).click();
 await expect(canvas.locator('.print-document--answer-key')).toBeVisible();
 await capture(page,'worksheet','11-answer-key');
 await views.getByRole('button',{name:'سلم التصحيح',exact:true}).click();
 await expect(canvas.locator('.print-document--marking-scheme')).toBeVisible();
 await capture(page,'worksheet','12-marking-scheme');
 await capture(page,'worksheet','14-marking-scheme','TeachPad capture 14 repeats the marking-scheme state; the same Musaned state is recorded twice here for parity.');
 await views.getByRole('button',{name:'نسخة الطالب',exact:true}).click();

 const [artifact]=await (await page.request.get('/api/grounding/artifacts')).json();
 const prompt=canvas.locator('[data-edit-field="prompt"]').first();
 await prompt.fill((await prompt.innerText())+' ثم اشرح إجابتك.');
 await page.locator('.source-document-workspace .context-title').click();
 const saved=page.waitForResponse(r=>r.url().includes('/history')&&r.request().method()==='POST');
 await page.getByRole('button',{name:'حفظ كمسودة',exact:true}).click();
 expect((await saved).ok()).toBe(true);
 await capture(page,'worksheet','11-editor','Inline WYSIWYG edit of a generated question persisted as a draft version.');

 await result.locator('.worksheet-question-details > summary').click();
 await result.locator('.question-properties > summary').click();
 await result.getByRole('checkbox',{name:/راجعت إجابة السؤال/}).check();
 await result.getByRole('button',{name:'اعتماد نهائي',exact:true}).click();
 const approval=page.getByRole('dialog',{name:'اعتماد النسخة النهائية'});
 for(const checkbox of await approval.getByRole('checkbox').all())await checkbox.check();
 const finalized=page.waitForResponse(r=>r.url().includes('/history')&&r.request().method()==='POST');
 await capture(page,'worksheet','approval');
 await approval.getByRole('button',{name:'تحقق واعتمد نسخة نهائية للطباعة'}).click();
 expect((await finalized).ok()).toBe(true);
 await expect(approval).toHaveCount(0);
 await result.locator('.worksheet-question-details > summary').click();
 await views.getByRole('button',{name:'سلم التصحيح',exact:true}).click();
 await result.getByRole('button',{name:'ملاحظات عن ورقة العمل'}).click();
 const feedback=page.getByRole('dialog',{name:'ملاحظات عن ورقة العمل'});
 await feedback.getByRole('radio').nth(3).check();
 await feedback.getByRole('textbox',{name:'ملاحظات إضافية'}).fill('أراجع صياغة الأسئلة قبل توزيعها.');
 await feedback.getByRole('button',{name:'حفظ الملاحظات'}).click();
 await expect(feedback.getByRole('status')).toHaveText('حُفظت الملاحظات على هذا الجهاز.');
 await capture(page,'worksheet','13-feedback-modal','Feedback is stored on the current device.');
 await feedback.getByRole('button',{name:'إغلاق'}).click();
 await result.getByRole('button',{name:'ملاحظات عن ورقة العمل'}).click();
 await expect(feedback.getByRole('radio').nth(3)).toBeChecked();
 await feedback.getByRole('button',{name:'إغلاق'}).click();
 await result.getByRole('button',{name:'مشاركة',exact:true}).click();
 const sharing=page.getByRole('dialog',{name:'مشاركة ورقة العمل'});
 await expect(sharing.getByRole('button',{name:'رابط عام (غير متاح)'})).toBeDisabled();
 await capture(page,'worksheet','15-share-dialog','Local copy and PDF export. Public links are disabled.');
 await sharing.getByRole('button',{name:'إغلاق'}).click();

 await views.getByRole('button',{name:'سلم التصحيح',exact:true}).click();
 await page.getByRole('switch',{name:'الوضع الداكن'}).click();
 await expect(page.locator('html')).toHaveClass(/(?:^|\s)dark(?:\s|$)/);
 let releasePdf!:()=>void;
 const pdfGate=new Promise<void>(resolve=>{releasePdf=resolve;});
 await page.route('**/worksheet-pdf',async route=>{await pdfGate;await route.continue();});
 const downloadEvent=page.waitForEvent('download');
 await result.getByRole('button',{name:'تنزيل PDF',exact:true}).click();
 try{
  await expect(page.getByText('جارٍ تجهيز ملف PDF…',{exact:true})).toBeVisible();
  await capture(page,'worksheet','16-pdf-preparing','The approved A4 worksheet is being rendered to PDF.');
 }finally{releasePdf();}
 const download=await downloadEvent;
 await expect(page.getByRole('dialog',{name:'معاينة الطباعة'})).toHaveCount(0);
 await expect(page.getByText('تم تجهيز ملف PDF',{exact:true})).toBeVisible();
 expect(await page.locator('.worksheet-pdf-notice').boundingBox()).toEqual({x:557,y:554,width:320,height:78});
 await capture(page,'worksheet','16-pdf-downloaded','The approved PDF was handed to the browser as a text PDF download.');
 await download.saveAs(`${OUT}/worksheet/16-pdf-downloaded/worksheet-approved.pdf`);
 void artifact;
});

test('lesson plan states',async({page})=>{
 await profile(page,[d.pair,d.practical.pair]);
 await page.goto('/app/create/lesson-plan');
 const flow=flowOf(page,'lesson_plan');await expect(flow).toBeVisible();
 await page.getByRole('switch',{name:'الوضع الداكن'}).click();
 await expect(page.locator('html')).toHaveClass(/(?:^|\s)dark(?:\s|$)/);
 await capture(page,'lesson-plan','01-input','Lesson-plan content picker at /app/create/lesson-plan.');

 await capture(page,'lesson-plan','02-grade-selected','The Grade 11 Industrial profile already determines the grade and stream.');
 await flow.getByRole('group',{name:'المادة',exact:true}).getByRole('button',{name:'تطبيقات الهواتف الذكية',exact:true}).click();
 await capture(page,'lesson-plan','03-subject-selected','The selected subject enables its textbook.');
 await flow.getByRole('group',{name:'الكتاب',exact:true}).getByRole('button').first().click();
 const algorithmUnit=d.outline.find(unit=>unit.lessons.some(lesson=>lesson.pageStart===37))!;
 await flow.getByRole('combobox',{name:'الوحدة',exact:true}).selectOption(algorithmUnit.id);
 await capture(page,'lesson-plan','04-chapter-selected','Unit filtering reveals the lessons in the selected textbook.');
 await flow.getByRole('button',{name:/توظيف الخوارزميات لإيجاد حلول برمجية/}).first().click();
 await expect(flow.locator('[data-source-choices="lesson"] [aria-pressed="true"]')).toHaveCount(1);
 await capture(page,'lesson-plan','05-configured','One lesson selected; lesson-plan mode keeps a single lesson.');

 await flow.locator('[data-tool-action="step_next"]').click();
 await expect(action(page,'generate')).toBeVisible();
 await capture(page,'lesson-plan','06-customize','Step 2 lesson-plan configuration: objectives, components and duration.');

 const duration=page.locator('[data-tool-action="duration_change"][data-tool-position="45"]');
 if(await duration.count())await duration.first().click();
 await expect(page.locator('[data-lesson-plan-readiness]')).toHaveAttribute('data-lesson-plan-readiness','ready');
 await capture(page,'lesson-plan','07-ready-to-generate','Readiness panel reports the plan is ready and the generate action is enabled.');

 let release:()=>void=()=>{};const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/api/grounding/generate',async route=>{await gate;await route.continue();});
 await action(page,'generate').click();
 const loader=page.locator('.tool-generation-state');
 await expect(loader.getByRole('status')).toContainText('جارٍ إعداد خطة الدرس…');
 await capture(page,'lesson-plan','08-generating','Arabic RTL generation card with illustration, status and three pulsing dots.');
 release();
 await expect(page.locator('.source-document-workspace .context-title')).toBeVisible();
 await page.unroute('**/api/grounding/generate');
 await capture(page,'lesson-plan','09-result','Continuous teacher lesson-plan document and compact result actions.');

 const result=page.locator('[data-lesson-plan-result]');
 const canvas=result.getByRole('region',{name:'محتوى المستند',exact:true});
 const plan=canvas.locator('.print-document--lesson-plan');
 const body=plan.locator('[data-plan-section-id]').first().locator('[data-edit-field="text"]');
 await result.getByRole('button',{name:'ملاحظات عن خطة الدرس'}).click();
 const feedback=page.getByRole('dialog',{name:'ملاحظات عن خطة الدرس'});
 await feedback.getByRole('radio').nth(3).check();
 await feedback.getByRole('button',{name:'حفظ الملاحظات'}).click();
 await expect(feedback.getByRole('status')).toContainText('حُفظت الملاحظات');
 await capture(page,'lesson-plan','10-feedback-modal','The teacher can dismiss or store local feedback.');
 await feedback.getByRole('button',{name:'إغلاق'}).click();
 await result.getByRole('button',{name:'إظهار أدوات التحرير',exact:true}).click();
 await expect(body).toBeEditable();
 await body.fill((await body.innerText())+' ناقش خطوات الحل مع الطلاب.');
 await page.locator('.source-document-workspace .context-title').click();
 await capture(page,'lesson-plan','11-editor','Section text made editable in place; the edit is persisted on save.');

 const nextVersion=()=>page.waitForResponse(r=>r.url().includes('/history')&&r.request().method()==='POST');
 const saved=nextVersion();
 await page.getByRole('button',{name:'حفظ كمسودة',exact:true}).click();
 expect((await saved).ok()).toBe(true);
 await result.getByRole('button',{name:'اعتماد نهائي',exact:true}).click();
 const approval=page.getByRole('dialog',{name:'اعتماد النسخة النهائية'});
 for(const checkbox of await approval.getByRole('checkbox').all())await checkbox.check();
 const finalized=nextVersion();
 await approval.getByRole('button',{name:'تحقق واعتمد نسخة نهائية للطباعة'}).click();
 expect((await finalized).ok()).toBe(true);
 await expect(approval).toHaveCount(0);

 await result.getByRole('button',{name:'مشاركة',exact:true}).click();
 const share=page.getByRole('dialog',{name:'مشاركة خطة الدرس'});
 await expect(share.getByRole('button',{name:'رابط عام (غير متاح)'})).toBeDisabled();
 await capture(page,'lesson-plan','12-share-dialog','The teacher can copy the plan or export the approved copy; public publication is unsupported.');
 await share.getByRole('button',{name:'إغلاق'}).click();
 const pendingPdf=page.waitForEvent('download');
 await result.getByRole('button',{name:'تنزيل PDF',exact:true}).click();
 const file=await pendingPdf;
 await expect(page.getByText('تم تجهيز ملف PDF',{exact:true})).toBeVisible();
 await capture(page,'lesson-plan','13-pdf-downloaded','The approved A4 PDF was handed off to the browser.');
 await file.saveAs(`${OUT}/lesson-plan/13-pdf-downloaded/lesson-plan-approved.pdf`);
});

test('presentation preview states',async({page})=>{
 await profile(page);
 await page.goto('/app/create/presentation');
 const flow=flowOf(page,'presentation');await expect(flow).toBeVisible();
 await expect(flow.getByRole('status').first()).toContainText('معاينة خطوات الأداة');
 await capture(page,'presentation','01-input','Preview-only presentation flow; the unavailable banner is visible and generation is gated.');

 await flow.locator('[data-source-choices="grade"] [data-choice-id]').first().click();
 await expect(flow.locator('[data-source-choices="subject"] [data-choice-id]')).toHaveCount(1);
 await capture(page,'presentation','02-grade-selected','Grade/path chosen inside the preview picker; the subject and book slots become available.');

 await flow.locator('[data-source-choices="subject"] [data-choice-id]').first().click();
 await expect(flow.locator('[data-source-choices="book"] [data-choice-id]')).toHaveCount(1);
 await capture(page,'presentation','03-subject-selected','Subject chosen; the book card appears for the subject.');

 await flow.locator('[data-source-choices="book"] [data-choice-id]').first().click();
 await expect(flow.locator('[data-source-choices="lesson"] [data-choice-id]')).toHaveCount(20);
 await capture(page,'presentation','04-book-selected','Book chosen; every unit heading and lesson tile is listed at once, so there is no separate chapter-selected state.');

 const disabled=await flow.locator('[data-source-choices="lesson"] [data-choice-id][disabled]').count();
 expect(disabled).toBe(20);
 const topic=page.locator('[data-tool-action="topic_change"]').first();
 await topic.fill('مقارنة الكسور بأمثلة من صندوق الزيتون');
 await capture(page,'presentation','05-topic','Topic field accepts text, but no lesson tile can be selected, so the step cannot advance.');

 await page.getByRole('button',{name:'معاينة عرض تجريبي',exact:true}).click();
 await expect(page.locator('#presentation-preview-title')).toBeVisible();
 await capture(page,'presentation','12-result','Sample deck preview (fixed data). Output is a demonstration, not generated content.');

 await page.getByRole('button',{name:'الشريحة التالية',exact:true}).click();
 await expect(page.getByRole('status').filter({hasText:'2 من 6'})).toBeVisible();
 await capture(page,'presentation','13-slide-2','Second sample slide selected in the preview.');

 await page.getByRole('button',{name:'تعديل الشريحة',exact:true}).click();
 await capture(page,'presentation','15-editor','Slide editing mode with title, body and speaker-note fields.');
 const slideTitle=page.getByLabel('عنوان الشريحة');
 await slideTitle.fill('مقارنة الكسور — نشاط صفي');
 await capture(page,'presentation','16-edit-slide-content','Slide title edited locally; changes are temporary.');
 await page.getByRole('button',{name:'إنهاء التحرير',exact:true}).click();

 await page.getByRole('button',{name:'مشاركة ونشر',exact:true}).click();
 const share=page.getByRole('dialog');
 await expect(share).toContainText('النشر وإنشاء رابط مشاركة غير متاحَين في المعاينة');
 await capture(page,'presentation','17-share-dialog','Share dialog opens but publishing is unavailable and the primary action is disabled.');
 await share.getByRole('button',{name:'إغلاق',exact:true}).click();

 const pdf=page.getByRole('button',{name:'PDF',exact:true});
 await expect(pdf).toBeDisabled();
 await capture(page,'presentation','18-pdf-export-attempt','PDF export control is present but disabled; no export occurs.');
});

async function walkPreviewPicker(page:Page,tool:string,dir:string){
 const section=page.locator(`[data-source-section="tool-${tool}"]`);
 await section.locator('[data-source-choices="grade"] [data-choice-id]').first().click();
 await expect(section.locator('[data-source-choices="subject"] [data-choice-id]')).toHaveCount(1);
 await capture(page,dir,'02-grade-selected','Grade/path chosen inside the preview picker; the subject slot becomes available.');
 await section.locator('[data-source-choices="subject"] [data-choice-id]').first().click();
 await expect(section.locator('[data-source-choices="book"] [data-choice-id]')).toHaveCount(1);
 await capture(page,dir,'03-subject-selected','Subject chosen; the book card appears for the subject.');
 await section.locator('[data-source-choices="book"] [data-choice-id]').first().click();
 await expect(section.locator('[data-source-choices="lesson"] [data-choice-id]')).toHaveCount(20);
 await capture(page,dir,'04-book-selected','Book chosen; every unit heading and lesson tile is listed at once, so there is no separate chapter-selected state.');
 await expect(section.locator('[data-source-choices="lesson"] [data-choice-id][disabled]')).toHaveCount(20);
}

test('notes preview states',async({page})=>{
 await profile(page);
 await page.goto('/app/create/notes');
 const flow=flowOf(page,'notes');await expect(flow).toBeVisible();
 await capture(page,'notes','01-input','Preview-only notes flow with the unavailable status banner.');

 await walkPreviewPicker(page,'notes','notes');

 const topic=page.locator('[data-tool-action="topic_change"]').first();
 await topic.fill('ملخص درس توظيف الخوارزميات');
 await capture(page,'notes','05-topic','Topic field filled in the notes preview; no lesson tile can be selected, so the step cannot advance.');
 await expect(page.locator('[data-tool-action="step_next"]').first()).toBeDisabled();
});

test('classroom activity preview states',async({page})=>{
 await profile(page);
 await page.goto('/app/create/activity');
 const flow=flowOf(page,'activity');await expect(flow).toBeVisible();
 await capture(page,'classroom-activity','01-input','Preview-only classroom-activity flow with the unavailable status banner.');

 await walkPreviewPicker(page,'activity','classroom-activity');

 const topic=page.locator('[data-tool-action="topic_change"]').first();
 await topic.fill('نشاط صفي: خطوات حل المشكلة');
 await capture(page,'classroom-activity','05-topic','Topic field filled in the activity preview; no lesson tile can be selected, so the step cannot advance.');
 await expect(page.locator('[data-tool-action="step_next"]').first()).toBeDisabled();
});

test('writing assistant states',async({page})=>{
 await profile(page);
 await page.goto('/app/create/writing');
 const flow=flowOf(page,'writing');await expect(flow).toBeVisible();
 await capture(page,'writing-assistant','01-input','Writing preview home with workflow cards and the unavailable status banner.');

 await flow.getByRole('button',{name:/التواصل مع الأهالي/}).first().click();
 await capture(page,'writing-assistant','02-parent-communication','Parent-communication workflow form.');

 const details=page.locator('[data-tool-choice="provided_details"]').first();
 await details.fill('نشاط رصد الظل في ساحة المدرسة يوم الأحد. يُرجى إحضار دفتر وقلم.');
 await capture(page,'writing-assistant','03-message-input','Required teacher-provided details entered.');

 const generate=page.locator('[data-tool-action="generate"]').first();
 await expect(generate).toBeDisabled();
 await capture(page,'writing-assistant','04-generating','The Generate Output action is disabled; no generating state exists.');

 await page.getByRole('button',{name:'فتح المحرر اليدوي',exact:true}).click();
 await capture(page,'writing-assistant','05-editor','Manual document editor with local draft fields; AI refinement is unavailable.');

 await page.getByLabel('عنوان المستند').fill('إشعار بخصوص نشاط رصد الظل');
 await page.getByLabel('نص المستند').fill('الأهالي الكرام، يُرجى إحضار دفتر وقلم لنشاط رصد الظل يوم الأحد.');
 await capture(page,'writing-assistant','06-pdf-download','Manual document populated; print/PDF acts on teacher-authored text only.');
 await page.emulateMedia({media:'print'});
 await page.screenshot({path:`${OUT}/writing-assistant/06-pdf-download/print-media.png`,fullPage:true,animations:'disabled'});
 await page.pdf({path:`${OUT}/writing-assistant/06-pdf-download/writing-manual.pdf`,format:'A4',preferCSSPageSize:true});
 await page.emulateMedia({media:'screen'});
});

test('shared catalog and more menu',async({page})=>{
 await profile(page);
 await page.goto('/app?view=tools');
 await expect(page.locator('main')).toBeVisible();
 await capture(page,'shared','00-tools','Musaned tool catalogue.');

 const more=page.getByRole('navigation',{name:'التنقل على الجوال'}).getByRole('button',{name:'المزيد'});
 if(await more.count()){await more.click();await expect(page.getByRole('dialog')).toBeVisible();
  await capture(page,'shared','01-more-menu','Mobile More dialog with secondary destinations.');}
});

async function headroom(page:Page){
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.waitForTimeout(150);
}
