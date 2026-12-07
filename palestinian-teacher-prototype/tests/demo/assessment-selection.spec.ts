import {test,expect} from '@playwright/test';
const selection={gradeId:'grade-11',branchId:'path-d2327ce34bb3ce50',specializationId:'specialization-mobile-applications',semester:0,subjectId:'subject-specialization-mobile-applications',assignmentId:'official-cef204244380dea6d2',unitId:'final-unit-322932ae863fe9dcf24d',lessonId:'final-lesson-8bb347487e4920085671'};
const query=new URLSearchParams({grade:selection.gradeId,branch:selection.branchId,specialization:selection.specializationId,semester:'0',subject:selection.subjectId,assignment:selection.assignmentId,unit:selection.unitId,lesson:selection.lessonId});
async function login(page:any){
 await page.route('**/*',(r:any)=>{const u=new URL(r.request().url());if(!['127.0.0.1','localhost'].includes(u.hostname))return r.abort();return r.continue();});
 await page.route('**/api/grounding/readiness',async (r:any)=>{
  const body=r.request().postDataJSON();
  await r.fulfill({json:{ready:true,lessons:body.config.lessonIds.map((lessonId:string)=>({lessonId,lessonTitle:lessonId,unitTitle:'وحدة اختبار',pages:[67],status:'READY'}))}});
 });
 await page.request.post('/api/local/session',{headers:{Origin:'http://127.0.0.1:5261'},data:{}});
}
test('content picker supports cross-unit/whole-unit/search/clear/deselection and keeps choices when going back',async({page})=>{
 await login(page);await page.goto('/app/create/worksheet?'+query);
 const picker=page.getByRole('region',{name:'اختر المحتوى',exact:true});await expect(picker).toBeVisible();
 await picker.getByRole('button',{name:'مسح الاختيار',exact:true}).click();await expect(page.getByRole('button',{name:'التالي',exact:true})).toBeDisabled();
 await picker.getByRole('checkbox',{name:'أساسيات البرمجة في بناء برنامج 1',exact:true}).check();
 await picker.getByRole('checkbox',{name:'أساسيات البرمجة في بناء برنامج 2',exact:true}).check();
 await picker.getByRole('checkbox',{name:'التطور التاريخي لوسائل الاتصال والتواصل',exact:true}).check();
 await expect(picker.locator('.content-summary')).toContainText('وحدتين');await expect(picker.locator('.content-summary')).toContainText('59 صفحة');
 await picker.getByRole('checkbox',{name:'اختيار الوحدة كاملة: أساسيات البرمجة',exact:true}).check();
 await expect(picker.locator('.content-lessons input:checked')).toHaveCount(5);
 await picker.getByRole('checkbox',{name:'أساسيات البرمجة في بناء برنامج 2',exact:true}).uncheck();
 await expect(picker.locator('.content-lessons input:checked')).toHaveCount(4);
 await picker.getByRole('button',{name:'اختيار الكل',exact:true}).click();await expect(picker.locator('.content-lessons input:checked')).toHaveCount(20);
 await picker.getByRole('button',{name:'مسح الاختيار',exact:true}).click();
 await picker.getByRole('checkbox',{name:'اختيار الوحدة كاملة: أساسيات البرمجة',exact:true}).check();
 await expect(picker.locator('.content-summary')).toContainText('81 صفحة');
 await picker.getByRole('searchbox').fill('أساسيات البرمجة');await expect(picker.locator('.content-lessons input')).toHaveCount(4);
 await page.getByRole('button',{name:'التالي',exact:true}).click();await expect(page.locator('main')).toContainText('تخصيص ورقة العمل');
 await expect(page.locator('.content-lessons input:checked')).toHaveCount(4);
 await page.getByRole('button',{name:'تغيير الكتاب أو المحتوى',exact:true}).click();await expect(picker.locator('.content-lessons input:checked')).toHaveCount(4);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('Smartphone Applications daily/monthly/daily2/final have exact marks and send explicit multi-lesson IDs without a provider',async({page})=>{
 await login(page);const sent:any[]=[];
 await page.route('**/api/grounding/generate',async route=>{sent.push(route.request().postDataJSON());await route.fulfill({status:422,contentType:'application/json',body:JSON.stringify({error:'cached_grounding_pack_missing'})});});
 await page.goto('/app/create/exam?'+query+'&documentType=monthly_exam');
 const picker=page.getByRole('region',{name:'اختر المحتوى',exact:true});await expect(picker).toBeVisible();
 await picker.getByRole('checkbox',{name:'أساسيات البرمجة في بناء برنامج 2',exact:true}).check();
 await page.getByRole('button',{name:'التالي',exact:true}).click();
 await expect(page.getByRole('radio',{name:'تقييم عملي',exact:true})).toHaveCount(0);
 await expect(page.locator('input[name=exam-document-type]')).toHaveCount(4);
 await expect(page.getByTestId('subject-assessment-scheme')).toContainText('100');
 await expect(page.locator('main')).toContainText('تقويم نوعي: 20');
 await expect(page.getByRole('radio',{name:/تقويم نوعي/})).toHaveCount(0);
 for(const [label,type,marks] of [['يومي 1','daily_exam',10],['اختبار شهري','monthly_exam',20],['يومي 2','daily_exam_2',10],['اختبار نهائي','final_exam',40]] as const){
  await page.getByRole('radio',{name:label,exact:true}).check();
  await expect(page.getByLabel('العلامة الكلية',{exact:true})).toHaveValue(String(marks));
  const submit=page.locator('.sticky-action .primary');await expect(submit).toBeEnabled();await submit.click();
  await expect.poll(()=>sent.at(-1)?.documentType).toBe(type);
  expect(sent.at(-1).config.lessonIds).toEqual([selection.lessonId,'final-lesson-61ecc7a377dfb0d2a4c3']);
  expect(sent.at(-1).config.target).toBe(marks);
  expect(sent.at(-1).config.rows.reduce((sum:number,r:any)=>sum+(r.enabled?r.count*r.marks:0),0)).toBe(marks);
  await expect(submit).toBeEnabled();
 }
 expect(sent).toHaveLength(4);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('Practical Training is a distinct subject sharing the book, with only its own 200-mark scheme',async({page})=>{
 await login(page);
 const practical='subject-grade11-industrial-smartphone-practical',subject='subject-practical-training';
 const practicalQuery=new URLSearchParams(query);practicalQuery.set('subject',subject);practicalQuery.set('assignment',practical);practicalQuery.set('documentType','monthly_exam');
 const sent:any[]=[];
 await page.route('**/api/grounding/generate',async r=>{sent.push(r.request().postDataJSON());await r.fulfill({status:422,contentType:'application/json',body:JSON.stringify({error:'cached_grounding_pack_missing'})});});
 await page.goto('/app/create/exam?'+practicalQuery);
 await expect(page.getByRole('combobox',{name:'المادة',exact:true})).toHaveValue(subject);
 await page.getByRole('button',{name:'التالي',exact:true}).click();
 await expect(page.locator('input[name=exam-document-type]')).toHaveCount(4);
 await expect(page.getByTestId('subject-assessment-scheme')).toContainText('200');
 await expect(page.getByRole('radio',{name:/تقويم نوعي|تقييم عملي/})).toHaveCount(0);
 await expect(page.locator('main')).toContainText('تقويم نوعي: 40');
 for(const [label,type,marks] of [['يومي 1','daily_exam',20],['اختبار شهري','monthly_exam',40],['يومي 2','daily_exam_2',20],['اختبار نهائي','final_exam',80]] as const){
  await page.getByRole('radio',{name:label,exact:true}).check();
  await expect(page.getByLabel('العلامة الكلية',{exact:true})).toHaveValue(String(marks));
  const submit=page.locator('.sticky-action .primary');await expect(submit).toBeEnabled();await submit.click();
  await expect.poll(()=>sent.at(-1)?.documentType).toBe(type);
  expect(sent.at(-1).selection.subjectId).toBe(subject);expect(sent.at(-1).selection.assignmentId).toBe(practical);expect(sent.at(-1).config.target).toBe(marks);
  expect(sent.at(-1).config.rows.reduce((n:number,r:any)=>n+(r.enabled?r.count*r.marks:0),0)).toBe(marks);
 }
 const theoryDetails=await page.request.get(`/api/curriculum/books/${selection.assignmentId}/details`);
 const practicalDetails=await page.request.get(`/api/curriculum/books/${practical}/details`);
 expect(theoryDetails.status()).toBe(200);expect(practicalDetails.status()).toBe(200);
 expect((await practicalDetails.json()).pageCount).toBe((await theoryDetails.json()).pageCount);
 const pdfTheory=await page.request.head(`/api/curriculum/books/${selection.assignmentId}/pdf`),pdfPractical=await page.request.head(`/api/curriculum/books/${practical}/pdf`);
 expect(pdfPractical.status()).toBe(200);expect(pdfTheory.headers()['etag']).toBe(pdfPractical.headers()['etag']);expect(pdfTheory.headers()['content-length']).toBe(pdfPractical.headers()['content-length']);
 const missing=await page.request.post('/api/grounding/generate',{headers:{Origin:'http://127.0.0.1:5261'},data:sent[0]});
 expect(missing.status()).toBe(422);expect((await missing.json()).error).toBe('cached_grounding_pack_missing');
 await page.reload();await expect(page.getByRole('combobox',{name:'المادة',exact:true})).toHaveValue(subject);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('readiness names each blocking lesson/unit/pages and Grade11 preview never shows Grade8',async({page})=>{
 await login(page);
 let ids:string[]=[];let calls=0;
 await page.route('**/api/grounding/readiness',async r=>{
  ids=r.request().postDataJSON().config.lessonIds;
  await r.fulfill({json:{ready:false,lessons:ids.map((lessonId,i)=>({lessonId,lessonTitle:i?'أساسيات البرمجة في بناء برنامج 2':'أساسيات البرمجة في بناء برنامج 1',unitTitle:'أساسيات البرمجة',pages:i?[95,96]:[67,68,69],status:i?'INVALID_PACK':'MISSING_GROUNDING_PACK'}))}});
 });
 await page.route('**/api/grounding/generate',async r=>{calls++;await r.fulfill({status:500,json:{error:'unexpected_generation'}});});
 await page.goto('/app/create/exam?'+query+'&documentType=monthly_exam');
 await page.getByRole('checkbox',{name:'أساسيات البرمجة في بناء برنامج 2',exact:true}).check();
 await page.getByRole('button',{name:'التالي',exact:true}).click();
 const panel=page.getByTestId('lesson-readiness');await expect(panel.locator('li')).toHaveCount(2);
 await expect(panel).toContainText('MISSING_GROUNDING_PACK');await expect(panel).toContainText('INVALID_PACK');
 await expect(panel).toContainText('67–69');await expect(panel).toContainText('95–96');
 await expect(panel).toContainText('أساسيات البرمجة في بناء برنامج 2');
 const preview=page.getByTestId('exam-header-preview');await expect(preview).toContainText('الحادي عشر');await expect(preview).toContainText('تطبيقات الهواتف الذكية');
 await expect(preview).not.toContainText('الثامن');await expect(preview).not.toContainText('العلوم والحياة');
 await page.locator('.sticky-action .primary').click();await expect(page.getByRole('alert')).toContainText('تعذر إنشاء المحتوى');expect(calls).toBe(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
