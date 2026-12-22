import {execFileSync} from 'node:child_process';
import {test,expect} from '@playwright/test';import {grade11CatalogFixture} from '../fixtures/grade11-catalog';
test.use({baseURL:'http://127.0.0.1:5271',storageState:{cookies:[],origins:[]}});
const d=grade11CatalogFixture(),algorithm=d.outline.flatMap(u=>u.lessons).find(l=>l.pageStart===37)!,flowchart=d.outline.flatMap(u=>u.lessons).find(l=>l.pageStart===50)!;
test('fresh Grade 11 Industrial teacher: both subjects, cached worksheet, on-demand multi-lesson monthly exam, history and PDF',async({page},info)=>{
 await page.request.post('/__test/reset');const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const captureDesktop=async(name:string)=>{if(info.project.name==='desktop')await page.screenshot({path:info.outputPath(name),fullPage:true});};
 const assertViewportFits=async()=>expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(info.project.use.viewport!.width);

 page.on('response',async r=>{if(r.url().includes('/api/grounding/generate')&&!r.ok())console.log('GENERATION FAILURE',await r.text());});
 const readiness:any[]=[];page.on('response',r=>{if(r.url().includes('/api/grounding/readiness')&&r.ok())void r.json().then(value=>readiness.push(value)).catch(()=>{});});
 let external=0;await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname==='ywqjzsupauknkitpdgda.supabase.co'&&u.pathname.startsWith('/storage/v1/object/public/teachpad-public-media/books/'))return r.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'});if(!['localhost','127.0.0.1'].includes(u.hostname)){external++;return r.abort();}return r.continue();});
 await page.goto('/app');await page.getByRole('button',{name:'المتابعة بالحساب المحلي'}).click();await expect(page).toHaveURL(/onboarding/);
 await page.getByRole('button',{name:'الصف الحادي عشر',exact:true}).click();await page.getByRole('button',{name:'متابعة',exact:true}).click();
 await page.getByRole('button',{name:'صناعي',exact:true}).click();await page.getByRole('button',{name:'تطبيقات الهواتف الذكية',exact:true}).click();await page.getByRole('button',{name:'متابعة',exact:true}).click();
 await page.getByRole('group',{name:'المواد',exact:true}).getByRole('button',{name:'تطبيقات الهواتف الذكية',exact:true}).click();await page.getByRole('group',{name:'المواد',exact:true}).getByRole('button',{name:'التدريب العملي',exact:true}).click();await page.getByRole('button',{name:'متابعة',exact:true}).click();
 await page.getByRole('button',{name:'ابدأ الآن',exact:true}).click();await expect(page).toHaveURL(/\/app$/);
 expect(await (await page.request.get('/api/grounding/artifacts')).json()).toEqual([]);expect(await (await page.request.get('/api/curriculum/preferences')).json()).toEqual([]);
 await expect(page.getByText('لا توجد أعمال بعد')).toBeVisible();
 const session=await (await page.request.get('/api/local/session')).json();expect(session.account.setup.teachingPairs).toHaveLength(2);
 await page.request.post('/__test/clear-algorithm-cache');
 await page.goto('/app/create/worksheet');const worksheetFlow=page.locator('[data-source-section="tool-worksheet"]');await expect(worksheetFlow).toBeVisible();
 await worksheetFlow.getByRole('group',{name:'المادة',exact:true}).getByRole('button',{name:'تطبيقات الهواتف الذكية',exact:true}).click();
 await worksheetFlow.getByRole('group',{name:'الكتاب',exact:true}).getByRole('button').first().click();
 const algorithmChoice=worksheetFlow.getByRole('button',{name:algorithm.title,exact:true});await expect(algorithmChoice).toBeEnabled();await algorithmChoice.click();await expect(algorithmChoice).toHaveAttribute('aria-pressed','true');
 await captureDesktop('worksheet-selection.png');await assertViewportFits();
 if(info.project.name==='desktop')expect(await worksheetFlow.evaluate(element=>element.getBoundingClientRect().width)).toBeGreaterThan(1100);
 await worksheetFlow.locator('[data-tool-action="step_next"]').click();const generateWorksheet=worksheetFlow.locator('[data-tool-action="generate"]');await expect(worksheetFlow.getByRole('status')).toContainText('سنجهز محتوى الدروس المحددة تلقائيًا عند الإنشاء.');
 await expect(generateWorksheet).toBeEnabled();
 await assertViewportFits();await page.screenshot({path:info.outputPath('worksheet-settings.png'),fullPage:true});
 const usageBeforeFailure=await (await page.request.get('/api/local/usage')).json();await page.request.post('/__test/fail-preparation');
 await generateWorksheet.click();await expect(worksheetFlow.getByRole('status')).toContainText('احتفظنا باختيارك ولم يُخصم من رصيدك.');
 const usageAfterFailure=await (await page.request.get('/api/local/usage')).json();expect(usageAfterFailure.remaining).toBe(usageBeforeFailure.remaining);
 let stats=await (await page.request.get('/__test/stats')).json();expect(stats.terra).toHaveLength(0);expect(stats.luna).toHaveLength(0);
 await generateWorksheet.evaluate((button:HTMLButtonElement)=>{button.click();button.click();});await expect(page.locator('.source-document-workspace .context-title')).toBeVisible();
 await captureDesktop('worksheet-output-student.png');await assertViewportFits();
 const worksheetVersions=page.getByRole('group',{name:'نسخة الطباعة',exact:true});
 await worksheetVersions.getByRole('button',{name:'نموذج الإجابة',exact:true}).click();
 const worksheetPreview=page.locator('.worksheet-inline-source .print-document');
 await expect(worksheetPreview).toHaveClass(/print-document--answer-key/);
 await expect(worksheetPreview.locator('.print-teacher-answer').first()).toBeVisible();
 const worksheetAnswer=await worksheetPreview.locator('.print-teacher-answer').allInnerTexts();
 await captureDesktop('worksheet-answer-key.png');await assertViewportFits();
 await worksheetVersions.getByRole('button',{name:'سلم التصحيح',exact:true}).click();
 await expect(worksheetPreview).toHaveClass(/print-document--marking-scheme/);
 await expect(worksheetPreview.locator('.print-teacher-answer').first()).toBeVisible();
 expect(await worksheetPreview.locator('.print-teacher-answer').allInnerTexts()).not.toEqual(worksheetAnswer);
 await captureDesktop('worksheet-marking-scheme.png');await assertViewportFits();
 await worksheetVersions.getByRole('button',{name:'نسخة الطالب',exact:true}).click();
 expect(readiness.some(r=>!r.ready&&r.canPrepare===true&&r.lessons.some((l:any)=>l.lessonId===algorithm.id&&l.status==='MISSING_GROUNDING_PACK'))).toBe(true);
 stats=await (await page.request.get('/__test/stats')).json();expect(stats.terra).toEqual([algorithm.title]);expect(stats.luna).toHaveLength(1);
 let docs=await (await page.request.get('/api/grounding/artifacts')).json();expect(docs).toHaveLength(1);const worksheet=docs[0];expect(worksheet.scope.subjectId).toBe(d.row.subjectId);expect(worksheet.scope.bookEdition).toBe(d.row.bookEditionId);
 await page.goto('/app/create/exam');await expect(page.getByTestId('document-type-indicator')).toBeVisible();await page.getByLabel('المادة',{exact:true}).selectOption(d.row.subjectId);const lessonSearch=page.getByRole('searchbox',{name:'البحث في الدروس'});await lessonSearch.fill('توظيف');await page.getByRole('checkbox',{name:new RegExp(algorithm.title)}).check();await page.getByRole('checkbox',{name:new RegExp(flowchart.title)}).check();
 await expect(page.getByRole('group',{name:'اختر الأداة',exact:true})).toHaveCount(0);await expect(page.getByRole('checkbox',{name:new RegExp(algorithm.title)})).toBeChecked();await expect(page.getByRole('checkbox',{name:new RegExp(flowchart.title)})).toBeChecked();
 await page.getByRole('button',{name:'مسح الاختيار',exact:true}).click();await expect(page.getByRole('button',{name:'إنشاء',exact:true})).toBeDisabled();await page.getByRole('checkbox',{name:new RegExp(algorithm.title)}).check();await page.getByRole('checkbox',{name:new RegExp(flowchart.title)}).check();await lessonSearch.fill('');
 for(const [name,marks] of [['يومي 1','10'],['يومي 2','10'],['اختبار نهائي','40']] as const){await page.getByRole('radio',{name,exact:true}).check();await page.locator('.creation-options > summary').click();await expect(page.getByRole('spinbutton',{name:'العلامة الكلية',exact:true})).toHaveValue(marks);await page.locator('.creation-options > summary').click();}
 await page.getByRole('radio',{name:'اختبار شهري',exact:true}).check();await page.locator('.creation-options > summary').click();await expect(page.getByRole('spinbutton',{name:'العلامة الكلية',exact:true})).toHaveValue('20');await page.locator('.creation-options > summary').click();
 await expect(page.getByRole('button',{name:'إنشاء',exact:true})).toBeEnabled();await expect(page.locator('.content-summary')).toContainText('26 صفحة');await assertViewportFits();
 await page.screenshot({path:info.outputPath('exam-settings.png'),fullPage:true});await page.getByRole('button',{name:/^إنشاء/}).last().click();await expect(page.locator('.source-document-workspace .context-title')).toBeVisible();await captureDesktop('exam-output-student.png');await assertViewportFits();
 const examResult=page.locator('[data-exam-result]');
 await expect(examResult.locator('.document-result-context')).toContainText(algorithm.title);
 await expect(examResult.locator('.document-result-context')).toContainText(flowchart.title);
 const examVersions=examResult.getByRole('group',{name:'نسخة الطباعة',exact:true});
 await examVersions.getByRole('button',{name:'نموذج الإجابة',exact:true}).click();
 const examPreview=examResult.locator('.worksheet-inline-source .print-document');
 await expect(examPreview).toHaveClass(/print-document--answer-key/);
 await expect(examPreview.locator('.assessment-teacher-answer').first()).toBeVisible();
 await expect(examPreview.locator('.assessment-teacher-rubric').first()).toBeHidden();
 await captureDesktop('exam-answer-key.png');await assertViewportFits();
 await examVersions.getByRole('button',{name:'سلم التصحيح',exact:true}).click();
 await expect(examPreview).toHaveClass(/print-document--marking-scheme/);
 await expect(examPreview.locator('.assessment-teacher-answer').first()).toBeHidden();
 await expect(examPreview.locator('.assessment-teacher-rubric').first()).toBeVisible();
 await captureDesktop('exam-marking-scheme.png');await assertViewportFits();
 await examVersions.getByRole('button',{name:'نسخة الطالب',exact:true}).click();
 expect(readiness.some(r=>!r.ready&&r.canPrepare===true&&r.lessons.some((l:any)=>l.lessonId===flowchart.id&&l.status==='MISSING_GROUNDING_PACK'))).toBe(true);stats=await (await page.request.get('/__test/stats')).json();expect(stats.terra).toEqual([algorithm.title,flowchart.title]);expect(stats.luna).toHaveLength(2);expect(stats.lunaLessonIds[1]).toEqual([algorithm.id,flowchart.id]);expect(stats.external).toBe(0);
 docs=await (await page.request.get('/api/grounding/artifacts')).json();const exam=docs.find((a:any)=>a.type==='exam');expect(exam.target).toBe(20);expect(exam.questions.length).toBeGreaterThan(0);expect(exam.questions.every((q:any)=>q.sourceLessonId&&q.sourceEvidence?.length)).toBe(true);expect(exam.questions.reduce((total:number,q:any)=>total+q.marks,0)).toBe(exam.target);expect(exam.scope.subjectId).toBe(d.row.subjectId);expect(exam.scope.lessonIds).toEqual([algorithm.id,flowchart.id]);
 const problem=page.locator('.a4-editable [data-edit-field="prompt"]').first();const updated=exam.questions[0].prompt+' اكتب إجابتك بوضوح.';await problem.fill(updated);await page.locator('.source-document-workspace .context-title').click();await page.locator('.question-properties > summary').click();await page.getByRole('checkbox',{name:/راجعت إجابة السؤال/}).check();
 const saved=page.waitForResponse(r=>r.url().includes('/history')&&r.request().method()==='POST'); await page.getByRole('button',{name:'حفظ كمسودة',exact:true}).click();expect((await saved).ok()).toBe(true);await captureDesktop('exam-saved-draft.png');await assertViewportFits();
 const h=await (await page.request.get(`/api/grounding/artifacts/${exam.id}/history`)).json();expect(h.versions.length).toBeGreaterThan(1);expect(h.versions.at(-1).snapshot.questions[0].prompt).toBe(updated);expect(h.versions.at(-1).snapshot.generationMeta.quality.status).not.toBe('BLOCKED');
 await page.getByRole('button',{name:'اعتماد نهائي',exact:true}).click();const dialog=page.getByRole('dialog');for(const c of await dialog.getByRole('checkbox').all())await c.check();await dialog.getByRole('button',{name:'تحقق واعتمد نسخة نهائية للطباعة'}).click();await expect(dialog).toHaveCount(0);await captureDesktop('exam-finalized.png');await assertViewportFits();
 await expect(page.getByRole('button',{name:'تنزيل PDF',exact:true})).toBeEnabled();
 const examDownloadEvent=page.waitForEvent('download');
 await page.getByRole('button',{name:'تنزيل PDF',exact:true}).click();
 const examDownload=await examDownloadEvent;
 expect(examDownload.suggestedFilename()).toMatch(/\.pdf$/u);
 const examStudentPdf=info.outputPath('grade11-monthly-exam-student.pdf');
 await examDownload.saveAs(examStudentPdf);
 const examPdfInfo=execFileSync('pdfinfo',[examStudentPdf],{encoding:'utf8'});
 expect(examPdfInfo).toMatch(/^Page size:.*\(A4\)$/m);
 const examPdfText=execFileSync('pdftotext',['-raw',examStudentPdf,'-'],{encoding:'utf8'}).normalize('NFKC').replace(/\p{Cf}/gu,'');
 const examWords=examPdfText.split(/[^\p{L}\p{M}]+/u);
 for(const word of ['تطبيقات','الهواتف','الذكية','بوضوح'])expect(examWords).toContain(word);
 expect(examPdfText).not.toMatch(/نموذج الإجابة|سلم التصحيح|الإجابة المتوقعة|DRAFT|fingerprint/u);
 await expect(page.getByRole('dialog',{name:'معاينة الطباعة'})).toHaveCount(0);
 await expect(page.getByText('تم تجهيز ملف PDF',{exact:true})).toBeVisible();
 await page.emulateMedia({media:'print'});const pdf=await page.pdf({path:info.outputPath('grade11-monthly-exam.pdf'),format:'A4',preferCSSPageSize:true});expect(pdf.subarray(0,5).toString()).toBe('%PDF-');await expect(page.getByRole('button',{name:'حفظ كمسودة',exact:true})).toBeHidden();await page.emulateMedia({media:'screen'});
 await page.reload();const refreshed=await (await page.request.get('/api/grounding/artifacts')).json();expect(refreshed.find((a:any)=>a.id===exam.id).questions[0].prompt).toBe(updated);await page.goto('/app?review='+exam.id);await expect(page.locator('.a4-editable [data-edit-field="prompt"]').first()).toHaveText(updated);
 await page.request.post('/api/local/logout',{headers:{Origin:'http://127.0.0.1:5271'},data:{}});await page.goto('/app');await page.getByRole('button',{name:'المتابعة بالحساب المحلي'}).click();await expect(page).toHaveURL(/\/app$/);expect((await (await page.request.get('/api/grounding/artifacts')).json()).length).toBe(2);expect((await (await page.request.get('/api/local/session')).json()).account.setup.teachingPairs).toEqual(session.account.setup.teachingPairs);
 await page.goto('/app/create/lesson-plan');const lessonPlanFlow=page.locator('[data-source-section="tool-lesson_plan"]');await expect(lessonPlanFlow).toBeVisible();const lessonPlanChoice=lessonPlanFlow.getByRole('button',{name:algorithm.title,exact:true});await expect(lessonPlanChoice).toBeEnabled();await lessonPlanChoice.click();await expect(lessonPlanChoice).toHaveAttribute('aria-pressed','true');await captureDesktop('lesson-plan-selection.png');await assertViewportFits();await lessonPlanFlow.locator('[data-tool-action="step_next"]').click();const generateLessonPlan=lessonPlanFlow.locator('[data-tool-action="generate"]');await expect(lessonPlanFlow.getByRole('status')).toContainText('المحتوى المحدد جاهز للإنشاء.');await expect(generateLessonPlan).toBeEnabled();await assertViewportFits();await captureDesktop('lesson-plan-settings.png');await generateLessonPlan.click();await expect(page.locator('.source-document-workspace .context-title')).toBeVisible();await captureDesktop('lesson-plan-output.png');await assertViewportFits();
 const finalDocs=await (await page.request.get('/api/grounding/artifacts')).json();expect(finalDocs).toHaveLength(3);expect(finalDocs.find((a:any)=>a.type==='lesson_plan').sections).toHaveLength(9);stats=await (await page.request.get('/__test/stats')).json();expect(stats.terra).toHaveLength(2);expect(stats.luna).toHaveLength(3);expect(stats.external).toBe(0);
 await page.screenshot({path:info.outputPath('fresh-teacher-complete.png'),fullPage:true});expect(external).toBe(0);expect(errors).toEqual([]);
});

test('worksheet result views, draft edits, history and approved PDF',async({page},info)=>{
 await page.request.post('/__test/reset');
 const headers={Origin:'http://127.0.0.1:5271'};
 await page.request.post('/api/local/session',{headers,data:{}});
 expect((await page.request.post('/api/local/profile',{headers,data:{
  role:'school_teacher',school:'مدرسة الاختبار',step:4,completed:true,resource:null,teachingPairs:[d.pair,d.practical.pair],
 }})).ok()).toBe(true);
 await page.addInitScript(()=>{
  window.print=()=>{document.documentElement.dataset.worksheetPrint='called';};
 });
 await page.goto('/app/create/worksheet');
 const flow=page.locator('[data-source-section="tool-worksheet"]');
 const subjects=flow.getByRole('group',{name:'المادة',exact:true});
 await expect(subjects.getByRole('button',{pressed:true})).toHaveCount(0);
 await expect(flow.getByRole('group',{name:'الصف / المسار',exact:true})).toHaveCount(0);
 await subjects.getByRole('button',{name:'تطبيقات الهواتف الذكية',exact:true}).click();
 const books=flow.getByRole('group',{name:'الكتاب',exact:true});
 await books.getByRole('button').first().click();
 const unitFilter=flow.getByRole('combobox',{name:'الوحدة',exact:true});
 const unit=d.outline.find(item=>item.lessons.some(lesson=>lesson.id===algorithm.id))!;
 const otherUnit=d.outline.find(item=>item.id!==unit.id)!;
 await unitFilter.selectOption(unit.id);
 const lesson=flow.getByRole('button',{name:algorithm.title,exact:true});
 await lesson.click();
 await unitFilter.selectOption(otherUnit.id);
 await expect(lesson).toHaveCount(0);
 await unitFilter.selectOption(unit.id);
 await expect(lesson).toHaveAttribute('aria-pressed','true');
 await flow.locator('[data-tool-action="step_next"]').click();
 await flow.locator('[data-tool-action="generate"]').click();

 const result=page.locator('[data-worksheet-result]');
 const title=page.locator('.source-document-workspace .context-title');
 const canvas=result.getByRole('region',{name:'محتوى المستند',exact:true});
 const views=canvas.getByRole('group',{name:'نسخة الطباعة',exact:true});
 const draftPrint=result.getByRole('button',{name:'طباعة',exact:true});
 const pdfButton=result.getByRole('button',{name:'تنزيل PDF',exact:true});
 await expect(pdfButton).toBeDisabled();
 const sheet=canvas.getByRole('region',{name:'عرض ورقة العمل'});
 await expect(sheet).toBeVisible();
 await expect(canvas.getByRole('region',{name:'معاينة صفحات A4'})).toHaveCount(0);
 const tabHeights=await views.getByRole('button').evaluateAll(buttons=>buttons.map(button=>button.getBoundingClientRect().height));
 expect(tabHeights).toEqual([40,40,40]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
 await expect(result.locator('.document-result-context')).toContainText(algorithm.title);
 await expect(result.locator('.document-result-state')).toHaveText('مسودة');
 await expect(draftPrint).toBeDisabled();

 const capture=async(name:string)=>{await canvas.screenshot({path:info.outputPath(name+'.png'),animations:'disabled'});};
 await capture('worksheet-result');
 for(const [label,selector,image] of [
  ['نموذج الإجابة','.print-document--answer-key','worksheet-answer-key'],
  ['سلم التصحيح','.print-document--marking-scheme','worksheet-marking-scheme'],
 ] as const){
  const tab=views.getByRole('button',{name:label,exact:true});
  await tab.click();
  await expect(tab).toHaveAttribute('aria-pressed','true');
  await expect(canvas.locator(selector)).toBeVisible();
  await capture(image);
 }
 await views.getByRole('button',{name:'نسخة الطالب',exact:true}).click();
 await expect(canvas.locator('.print-teacher-answer,.assessment-teacher-answer')).toHaveCount(0);
 const prompt=canvas.locator('[data-edit-field="prompt"]').first();
 const edited=(await prompt.innerText())+' ثم اشرح إجابتك.';
 await prompt.fill(edited);
 await title.click();
 await expect(prompt).toHaveText(edited);

 const [artifact]=await (await page.request.get('/api/grounding/artifacts')).json();
 const pdfPath=`/api/grounding/artifacts/${artifact.id}/worksheet-pdf`;
 const draftPdf=await page.request.post(pdfPath,{headers,data:{view:0,version:1,fingerprint:'draft'}});
 expect(draftPdf.status()).toBe(409);
 const saved=page.waitForResponse(response=>response.url().includes('/history')&&response.request().method()==='POST');
 await page.getByRole('button',{name:'حفظ كمسودة',exact:true}).click();
 expect((await saved).ok()).toBe(true);
 const historyPath=`/api/grounding/artifacts/${artifact.id}/history`;
 const draftHistory=await (await page.request.get(historyPath)).json();
 expect(draftHistory.versions.at(-1).snapshot.questions[0].prompt).toBe(edited);
 await result.getByRole('button',{name:'سجل المستند',exact:true}).click();
 const history=page.getByRole('dialog',{name:'سجل المستند'});
 await expect(history).toBeVisible();
 await page.keyboard.press('Escape');

 await result.getByRole('button',{name:'اعتماد نهائي',exact:true}).click();
 const approval=page.getByRole('dialog',{name:'اعتماد النسخة النهائية'});
 const approve=approval.getByRole('button',{name:'تحقق واعتمد نسخة نهائية للطباعة'});
 await expect(approve).toBeDisabled();
 for(const checkbox of await approval.getByRole('checkbox').all())await checkbox.check();
 const approvalResponse=()=>page.waitForResponse(response=>response.url().includes('/history')&&response.request().method()==='POST');
 const blocked=approvalResponse();
 await approve.click();
 expect(await (await blocked).json()).toMatchObject({reason:'answer_key_incomplete'});
 await page.keyboard.press('Escape');
 await result.locator('.worksheet-question-details > summary').click();
 await result.locator('.question-properties > summary').click();
 await result.getByRole('checkbox',{name:/راجعت إجابة السؤال/}).check();

 await result.getByRole('button',{name:'اعتماد نهائي',exact:true}).click();
 for(const checkbox of await approval.getByRole('checkbox').all())await checkbox.check();
 const finalized=approvalResponse();
 await approve.click();
 const accepted=await finalized;
 expect(accepted.ok(),await accepted.text()).toBe(true);
 await expect(approval).toHaveCount(0);
 const finalHistory=await (await page.request.get(historyPath)).json();
 expect(finalHistory.versions).toHaveLength(draftHistory.versions.length+1);
 expect(finalHistory.versions.at(-1).snapshot.generationMeta.artifactState).toBe('FINAL');

 const approved=finalHistory.versions.at(-1).snapshot;
 const pdfInput={view:0,version:approved.generationMeta.finalApproval.version,fingerprint:approved.printReadiness.fingerprint};
 const stale=await page.request.post(pdfPath,{headers,data:{...pdfInput,version:pdfInput.version-1}});
 expect(stale.status()).toBe(409);

 const downloaded=page.waitForEvent('download');
 await pdfButton.click();
 await expect(page.getByText('جارٍ تجهيز ملف PDF…',{exact:true})).toBeVisible();
 const download=await downloaded;
 expect(download.suggestedFilename()).toMatch(/^ورقة-عمل.*\.pdf$/u);
 const downloadedPdf=info.outputPath('worksheet-direct.pdf');
 await download.saveAs(downloadedPdf);
 const pdfInfo=execFileSync('pdfinfo',[downloadedPdf],{encoding:'utf8'});
 expect(pdfInfo).toMatch(/^Pages:\s+3$/m);
 expect(pdfInfo).toMatch(/^Page size:.*\(A4\)$/m);
 const pdfText=execFileSync('pdftotext',['-raw',downloadedPdf,'-'],{encoding:'utf8'});
 const words=pdfText.replace(/\p{Cf}/gu,'').split(/[^\p{L}\p{M}]+/u);
 for(const word of ['الموظف','اشرح','إجابتك'])expect(words).toContain(word);
 expect(words.filter(word=>word==='السؤال')).toHaveLength(approved.questions.length);
 expect(pdfText).not.toMatch(/تفاصيل فحوص الجودة|grounding|DRAFT|fingerprint/u);
 await expect(page.getByRole('dialog',{name:'معاينة الطباعة'})).toHaveCount(0);
 await expect(page.locator('html')).not.toHaveAttribute('data-worksheet-print','called');
 const notice=page.getByRole('complementary',{name:'تنزيل ملف PDF'});
 await expect(notice.getByRole('status')).toContainText('أُرسل الملف إلى المتصفح للتنزيل.');
 await notice.getByRole('button',{name:'إغلاق إشعار التنزيل'}).click();
 await expect(notice).toHaveCount(0);

 await result.getByRole('button',{name:'مشاركة',exact:true}).click();
 const share=page.getByRole('dialog',{name:'مشاركة ورقة العمل'});
 await expect(share.getByRole('button',{name:'رابط عام (غير متاح)'})).toBeDisabled();
 await share.getByRole('button',{name:'معاينة PDF'}).click();
 const preview=page.getByRole('dialog',{name:'معاينة الطباعة'});
 await expect(preview.getByRole('region',{name:'معاينة صفحات A4'})).toBeVisible();
 await expect(preview.getByRole('status')).toContainText('النسخة المعتمدة جاهزة');
 await preview.screenshot({path:info.outputPath('worksheet-print-dialog.png'),animations:'disabled'});
 await preview.getByRole('button',{name:'طباعة النسخة المحددة',exact:true}).click();
 await expect(page.locator('html')).toHaveAttribute('data-worksheet-print','called');
 await expect(preview.getByRole('status')).toContainText('يتحكم المتصفح في حفظ ملف PDF');
 await preview.getByRole('button',{name:'العودة إلى المستند',exact:true}).click();
 await expect(page.getByRole('status',{name:/أُرسلت النسخة إلى أمر الطباعة/})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
 if(info.project.name==='desktop'){
  await page.emulateMedia({media:'print'});
  await expect(page.locator('.print-only .print-document')).toContainText(edited);
  await page.pdf({path:info.outputPath('worksheet-approved.pdf'),format:'A4',preferCSSPageSize:true});
  await page.emulateMedia({media:'screen'});
 }
 const afterFinal=page.waitForResponse(response=>response.url().endsWith(`/artifacts/${artifact.id}`)&&response.request().method()==='POST');
 const revised=edited+' اذكر السبب.';
 await prompt.fill(revised);
 await title.click();
 expect((await afterFinal).ok()).toBe(true);
 await expect(result.locator('.document-result-state')).toHaveText('مسودة');
 await expect(draftPrint).toBeDisabled();
 await expect(pdfButton).toBeDisabled();
 expect((await page.request.post(pdfPath,{headers,data:pdfInput})).status()).toBe(409);
 await page.goto(`/app?review=${encodeURIComponent(artifact.id)}`);
 await expect(result.locator('.document-result-state')).toHaveText('مسودة');
 await expect(prompt).toHaveText(revised);
 const revisedHistory=await (await page.request.get(historyPath)).json();
 const revisedMeta=revisedHistory.versions.at(-1).snapshot.generationMeta;
 expect(revisedMeta).toMatchObject({artifactState:'DRAFT',reviewStatus:'HUMAN_REVIEW_REQUIRED'});
 expect(revisedMeta.finalApproval).toBeUndefined();
});

test('lesson plan generating, viewer, draft history and approved PDF',async({page},info)=>{
 await page.request.post('/__test/reset');
 const headers={Origin:'http://127.0.0.1:5271'};
 await page.request.post('/api/local/session',{headers,data:{}});
 expect((await page.request.post('/api/local/profile',{headers,data:{
  role:'school_teacher',school:'مدرسة الاختبار',step:4,completed:true,resource:null,teachingPairs:[d.pair],
 }})).ok()).toBe(true);
 await page.addInitScript(()=>{
  window.print=()=>{document.documentElement.dataset.lessonPlanPrint='called';};
 });
 let releaseGeneration:()=>void=()=>{};
 const pendingGeneration=new Promise<void>(resolve=>{releaseGeneration=resolve;});
 await page.route('**/api/grounding/generate',async route=>{
  await pendingGeneration;
  await route.continue();
 });
 const capture=async(name:string)=>{
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
  await page.screenshot({path:info.outputPath(name+'.png'),animations:'disabled'});
 };
 await page.goto('/app/create/lesson-plan');
 const flow=page.locator('[data-source-section="tool-lesson_plan"]');
 await flow.getByRole('button',{name:algorithm.title,exact:true}).click();
 await flow.locator('[data-tool-action="step_next"]').click();
 await flow.locator('[data-tool-action="generate"]').click();
 const loader=page.locator('.tool-generation-state');
 try{
  await expect(loader.getByRole('status')).toContainText('جارٍ إعداد خطة الدرس…');
  await expect(loader).toHaveAttribute('dir','rtl');
  await expect(loader.locator('.tool-generation-pulse > span')).toHaveCount(3);
  await capture('08-generating');
 }finally{
  releaseGeneration();
 }

 const result=page.locator('[data-lesson-plan-result]');
 const title=page.locator('.source-document-workspace .context-title');
 const canvas=result.getByRole('region',{name:'محتوى المستند',exact:true});
 const plan=canvas.locator('.print-document--lesson-plan');
 const section=plan.locator('[data-plan-section-id]').first();
 const body=section.locator('[data-edit-field="text"]');
 await expect(loader).toHaveCount(0);
 await expect(result.locator('.document-result-context')).toContainText(algorithm.title);
 await expect(result.locator('.document-result-state')).toHaveText('مسودة');
 await expect(result.getByRole('button',{name:'تنزيل PDF',exact:true})).toBeDisabled();
 await expect(plan).toContainText(/نسخة المعلم · \d+ دقيقة/);
 await expect(plan.locator('[contenteditable]')).toHaveCount(0);
 await expect(canvas.getByRole('region',{name:'عرض خطة الدرس'})).toBeVisible();
 expect(await plan.evaluate(element=>element.scrollWidth)).toBe(await plan.evaluate(element=>element.clientWidth));
 await expect(section.locator('.print-plan-section-number')).toHaveText('1.');
 await capture('09-result');
 await plan.screenshot({path:info.outputPath('09-document.png'),animations:'disabled'});

 await result.getByRole('button',{name:'إظهار أدوات التحرير',exact:true}).click();
 await expect(body).toBeEditable();
 const edited=(await body.innerText())+' ناقش خطوات الحل مع الطلاب.';
 await body.fill(edited);
 await title.click();
 await expect(body).toHaveText(edited);
 await capture('11-editor');

 const [artifact]=await (await page.request.get('/api/grounding/artifacts')).json();
 const nextVersion=()=>page.waitForResponse(response=>response.url().includes('/history')&&response.request().method()==='POST');
 const saved=nextVersion();
 await page.getByRole('button',{name:'حفظ كمسودة',exact:true}).click();
 const draftResponse=await saved;
 expect(draftResponse.ok(),await draftResponse.text()).toBe(true);
 const historyPath=`/api/grounding/artifacts/${artifact.id}/history`;
 const draftHistory=await (await page.request.get(historyPath)).json();
 expect(draftHistory.versions.at(-1).snapshot.sections[0].text).toBe(edited);
 await result.getByRole('button',{name:'سجل المستند',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'سجل المستند'})).toBeVisible();
 await capture('history');
 await page.keyboard.press('Escape');

 await result.getByRole('button',{name:'اعتماد نهائي',exact:true}).click();
 const approval=page.getByRole('dialog',{name:'اعتماد النسخة النهائية'});
 const approve=approval.getByRole('button',{name:'تحقق واعتمد نسخة نهائية للطباعة'});
 await expect(approve).toBeDisabled();
 await expect(approval.getByRole('checkbox',{name:'راجعت أهداف الخطة وأنشطتها وتقويمها'})).toBeVisible();
 for(const checkbox of await approval.getByRole('checkbox').all())await checkbox.check();
 await capture('approval');
 const finalized=nextVersion();
 await approve.click();
 const finalResponse=await finalized;
 expect(finalResponse.ok(),await finalResponse.text()).toBe(true);
 await expect(approval).toHaveCount(0);
 const finalHistory=await (await page.request.get(historyPath)).json();
 expect(finalHistory.versions).toHaveLength(draftHistory.versions.length+1);
 expect(finalHistory.versions.at(-1).snapshot.generationMeta.artifactState).toBe('FINAL');

 const pdfButton=result.getByRole('button',{name:'تنزيل PDF',exact:true});
 await page.goto(`/app?review=${artifact.id}`);
 await expect(result.locator('.document-result-state')).toHaveText('معتمد');
 await expect(body).toHaveText(edited);
 const savePdf=page.waitForEvent('download');
 await pdfButton.click();
 const file=await savePdf;
 const output=info.outputPath('lesson-plan-approved.pdf');
 await file.saveAs(output);
 expect(execFileSync('pdfinfo',[output],{encoding:'utf8'})).toMatch(/^Page size:.*\(A4\)$/m);
 expect(execFileSync('pdftotext',['-raw',output,'-'],{encoding:'utf8'})).toContain('ناقش');
 await expect(page.getByRole('dialog',{name:'معاينة الطباعة'})).toHaveCount(0);
 await expect(page.locator('html')).not.toHaveAttribute('data-lesson-plan-print','called');
 await expect(page.getByText('تم تجهيز ملف PDF',{exact:true})).toBeVisible();
 await capture('13-pdf-downloaded');
 await page.getByRole('button',{name:'إغلاق إشعار التنزيل'}).click();
 const invalidated=page.waitForResponse(r=>r.url().endsWith(`/artifacts/${artifact.id}`)&&r.request().method()==='POST');
 await result.getByRole('button',{name:'إظهار أدوات التحرير',exact:true}).click();
 await body.fill(edited+' اطلب أمثلة أخرى.');
 await title.click();
 expect((await invalidated).ok()).toBe(true);
 await expect(pdfButton).toBeDisabled();
 await expect(result.getByRole('button',{name:'اعتماد نهائي',exact:true})).toBeVisible();
});

test('lesson plan provider retry and replay charge only one successful generation',async({page})=>{
 test.skip(process.env.LESSON_PLAN_RETRY_TEST!=='1','Enable the isolated fixture quota boundary for this test.');
 const headers={Origin:'http://127.0.0.1:5271'};
 await page.request.post('/__test/reset');
 await page.request.post('/api/local/session',{headers,data:{}});
 expect((await page.request.post('/api/local/profile',{headers,data:{
  role:'school_teacher',school:'مدرسة الاختبار',step:4,completed:true,resource:null,teachingPairs:[d.pair],
 }})).ok()).toBe(true);
 const usage=async()=>(await (await page.request.get('/api/local/usage')).json()).used;
 const initial=await usage();
 await page.goto('/app/create/lesson-plan');
 const flow=page.locator('[data-source-section="tool-lesson_plan"]');
 await flow.getByRole('button',{name:algorithm.title,exact:true}).click();
 await flow.locator('[data-tool-action="step_next"]').click();
 const next=()=>page.waitForResponse(r=>r.url().endsWith('/api/grounding/generate'));
 await page.request.post('/__test/fail-lesson-plan-provider');
 const failedEvent=next();
 await flow.locator('[data-tool-action="generate"]').click();
 const failed=await failedEvent;
 expect(failed.status()).toBe(502);
 expect(await usage()).toBe(initial);
 const recoveredEvent=next();
 await flow.getByRole('button',{name:/إعادة المحاولة/}).click();
 const recovered=await recoveredEvent;
 expect(recovered.ok(),await recovered.text()).toBe(true);
 const token=recovered.request().headers()['x-generation-request-id'];
 expect(token).not.toBe(failed.request().headers()['x-generation-request-id']);
 const artifact=await recovered.json();
 const repeated=await page.request.post('/api/grounding/generate',{
  headers:{...headers,'X-Generation-Request-Id':token},data:recovered.request().postDataJSON(),
 });
 expect(repeated.ok(),await repeated.text()).toBe(true);
 expect((await repeated.json()).id).toBe(artifact.id);
 expect(await usage()).toBe(initial+1);
 const stats=await (await page.request.get('/__test/stats')).json();
 expect(stats.luna).toHaveLength(2);
 expect(await (await page.request.get('/api/grounding/artifacts')).json()).toHaveLength(1);
});

const responsiveTools = ['worksheet', 'lesson-plan', 'exam', 'presentation', 'notes', 'activity', 'writing'] as const;

test('responsive tool matrix', async ({ page }) => {
 const width = page.viewportSize()!.width;
 const desktopRail = width >= 1024;
 const rail = page.locator('[data-extracted-rail]');
 const bottomNav = page.getByRole('navigation', { name: 'التنقل على الجوال' });
 const action = (name: string) => page.locator(`main [data-tool-action="${name}"]`);
 const overflow = () => page.evaluate(() => document.documentElement.scrollWidth);

 await page.emulateMedia({ reducedMotion: 'reduce' });
 await page.addInitScript(() => localStorage.removeItem('musanid-sidebar-style'));
 await page.request.post('/__test/reset');
 const headers = { Origin: 'http://127.0.0.1:5271' };
 expect((await page.request.post('/api/local/session', { headers, data: {} })).ok()).toBe(true);
 expect((await page.request.post('/api/local/profile', { headers, data: {
  role: 'school_teacher', school: 'مدرسة الاختبار', step: 4, completed: true, resource: null, teachingPairs: [d.pair],
 } })).ok()).toBe(true);

 // Preview tools require source-backed lessons. Mark a real lesson as available in
 // the browser fixture, since these routes cannot use development-only grounding.
 await page.route('**/api/curriculum/my-books', async route => {
  if (!/\/create\/(presentation|notes|activity)$/.test(page.url())) return route.continue();
  const response = await route.fetch();
  const shelf = await response.json();
  const book = shelf.tree.books[d.row.bookEditionId];
  const lesson = book.units.flatMap((unit: (typeof d.outline)[number]) => unit.lessons)
   .find((item: typeof algorithm) => item.id === algorithm.id);
  lesson.hasSource = true;
  await route.fulfill({ response, json: shelf });
 });

 for (const tool of responsiveTools) {
  await test.step(tool, async () => {
   await page.goto(`/app/create/${tool}`);
   await page.mouse.move(0, 0);
   const flow = page.locator(`[data-source-section="tool-${tool.replace('-', '_')}"]`);
   const steps = flow.locator('[data-tool-step]');
   const checkLayout = async (state: string, step?: number) => {
    await expect(flow).toHaveCSS('direction', 'rtl');
    expect.soft(await overflow(), `${tool} ${state} document width`).toBe(width);
    const bounds = await flow.boundingBox();
    const rightEdge = desktopRail ? (await rail.boundingBox())!.x : width;
    expect.soft(bounds!.x, `${tool} ${state} left edge`).toBeGreaterThanOrEqual(0);
    expect.soft(bounds!.x + bounds!.width, `${tool} ${state} right edge`).toBeLessThanOrEqual(rightEdge);
    if (step === undefined) {
     await expect(steps).toHaveCount(0);
    } else {
     await expect(flow.locator('[aria-current="step"]')).toHaveAttribute('data-tool-step', String(step));
     expect.soft(await steps.evaluateAll(elements => elements.every((element, index) => {
      const rect = element.getBoundingClientRect();
      const container = element.closest('[data-tool-stepper]')!.getBoundingClientRect();
      const previous = elements[index - 1]?.getBoundingClientRect();
      return rect.width > 0 && rect.left >= container.left && rect.right <= container.right
        && (!previous || rect.right < previous.left);
     })), `${tool} ${state} stepper fits in RTL order`).toBe(true);
    }
    const layoutIssues = await flow.evaluate(root => {
     const bounds = root.getBoundingClientRect();
     const controls = [...root.querySelectorAll('button, select, textarea, input:not([type="hidden"]), [role="switch"], [role="textbox"]')];
     const outside = controls.filter(control => {
      const rect = control.getBoundingClientRect();
      return rect.width > 1 && rect.height > 1 && (rect.left < bounds.left - 1 || rect.right > bounds.right + 1);
     });
     const collisions = [...root.querySelectorAll('[data-source-choices]')].flatMap(group => {
      const choices = [...group.querySelectorAll('button[data-tool-action]')].filter(button => button.getBoundingClientRect().width > 1);
      return choices.filter((choice, index) => {
       const rect = choice.getBoundingClientRect();
       return choices.slice(0, index).some(other => {
        const previous = other.getBoundingClientRect();
        return Math.min(previous.right, rect.right) - Math.max(previous.left, rect.left) > 1
          && Math.min(previous.bottom, rect.bottom) - Math.max(previous.top, rect.top) > 1;
       });
      });
     });
     return [...outside, ...collisions].map(control => control.getAttribute('aria-label') || control.textContent?.trim() || control.tagName);
    });
    expect.soft(layoutIssues, `${tool} ${state} controls fit and source choices do not overlap`).toEqual([]);
   };
   const checkAction = async (control: ReturnType<typeof action>) => {
    await expect(control).toBeVisible();
    await control.evaluate(element => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
    await expect.poll(() => control.evaluate(element => {
     const box = element.getBoundingClientRect();
     const nav = document.querySelector('.mobile-bottom-nav')?.getBoundingClientRect();
     const rail = document.querySelector('[data-extracted-rail]')?.getBoundingClientRect();
     const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
     return box.top >= 0 && box.left >= 0 && box.right <= (rail?.width ? rail.left : innerWidth)
       && box.bottom <= (nav?.height ? nav.top : innerHeight) && element.contains(hit);
    }), { message: `${tool} action is reachable and clear of navigation` }).toBe(true);
   };

   if (desktopRail) {
    await expect(rail).toBeVisible();
    await expect(bottomNav).toBeHidden();
    await expect.poll(async () => (await rail.boundingBox())!.width).toBe(72);
    await rail.hover();
    await expect.poll(async () => (await rail.boundingBox())!.width).toBe(280);
    await checkLayout('expanded rail', tool === 'writing' ? undefined : 1);
    await page.mouse.move(0, 0);
    await expect.poll(async () => (await rail.boundingBox())!.width).toBe(72);
   } else {
    await expect(rail).toBeHidden();
    await expect(bottomNav).toBeVisible();
   }
   await checkLayout('entry', tool === 'writing' ? undefined : 1);

   if (tool === 'writing') {
    await action('workflow_select').first().click();
    const language = flow.getByRole('combobox', { name: 'اللغة', exact: true });
    await language.selectOption('en');
    await expect(language).toHaveValue('en');
    await flow.getByRole('textbox', { name: 'الغرض', exact: true }).fill('دعوة إلى لقاء مع الأهالي');
    await checkLayout('writing form');
    await expect(action('generate')).toBeDisabled();
    await checkAction(action('generate'));
    await flow.getByRole('button', { name: 'فتح المحرر اليدوي' }).click();
    await checkLayout('manual editor');
   } else if (tool === 'exam') {
    const search = flow.getByRole('searchbox', { name: 'البحث في الدروس' });
    await search.fill('توظيف');
    for (const lesson of [algorithm, flowchart]) {
     const choice = flow.getByRole('checkbox', { name: new RegExp(lesson.title) });
     await choice.check();
     await expect(choice).toBeChecked();
    }
    await flow.getByRole('radio', { name: 'اختبار شهري', exact: true }).check();
    await flow.locator('.creation-options > summary').click();
    await expect(flow.getByRole('spinbutton', { name: 'العلامة الكلية', exact: true })).toHaveValue('20');
    await checkLayout('exam settings', 2);
    await expect(flow.getByRole('button', { name: 'إنشاء', exact: true })).toBeEnabled();
    await checkAction(flow.getByRole('button', { name: 'إنشاء', exact: true }));
   } else {
    const supported = tool === 'worksheet' || tool === 'lesson-plan';
    if (supported) {
     const lesson = flow.getByRole('button', { name: algorithm.title, exact: true });
     await lesson.click();
     await expect(lesson).toHaveAttribute('aria-pressed', 'true');
    } else {
     for (const name of ['class_select', 'subject_select', 'book_select']) {
      const choice = action(name).first();
      if (await choice.getAttribute('aria-pressed') !== 'true') await choice.click();
      await expect(choice).toHaveAttribute('aria-pressed', 'true');
     }
     await flow.getByRole('button', { name: algorithm.title, exact: true }).click();
     await action('topic_suggestion').first().click();
    }
    await checkLayout('selected source', 1);
    await checkAction(action('step_next'));
    await action('step_next').click();
    const option = {
     worksheet: 'difficulty_preset', 'lesson-plan': 'component_toggle',
     notes: 'note_style_change', activity: 'activity_type_change', presentation: 'slide_count_change',
    }[tool];
    await action(option).last().click();
    await checkLayout('configuration', 2);
    if (tool === 'presentation') {
     await checkAction(action('step_next'));
     await action('step_next').click();
     const theme = action('theme_change').last();
     await theme.click();
     await expect(theme).toHaveAttribute('aria-pressed', 'true');
     await checkLayout('presentation themes', 3);
    }
    if (!supported) await expect(action('generate')).toBeDisabled();
    await checkAction(action('generate'));
   }

   if (!desktopRail) {
    const home = bottomNav.getByRole('link', { name: 'الرئيسية', exact: true });
    await home.click();
    await expect(home).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('main[data-workspace-page="home"]')).toBeVisible();
   }
  });
 }
});
