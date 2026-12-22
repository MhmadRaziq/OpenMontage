import {test,expect} from '@playwright/test';
import {subjectAssessmentScheme} from '../../src/assessment-style/school-assessments';
import {grade11CatalogFixture} from '../fixtures/grade11-catalog';

test.use({baseURL:'http://127.0.0.1:5271',storageState:{cookies:[],origins:[]}});

test('Grade 11 Practical Training assessment options set explicit type, marks, and preserve lessons',async({page},testInfo)=>{
 const catalog=grade11CatalogFixture(),lesson=catalog.outline.flatMap(unit=>unit.lessons).find(entry=>entry.pageStart===37)!;
 await page.request.post('/__test/reset');
 const external:string[]=[];
 await page.route('**/*',route=>{const url=new URL(route.request().url());if(!['localhost','127.0.0.1'].includes(url.hostname)){external.push(url.href);return route.abort();}return route.continue();});
 const requests:Record<string,any>[]=[];
 await page.route('**/api/grounding/readiness',route=>{
  const body=route.request().postDataJSON() as {config?:{lessonIds?:string[]}};
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ready:true,lessons:(body.config?.lessonIds??[]).map(lessonId=>({lessonId,lessonTitle:lesson.title,unitTitle:'الوحدة',pages:[37],status:'READY'}))})});
 });
 await page.route('**/api/grounding/generate',async route=>{
  requests.push(route.request().postDataJSON());
  await route.fulfill({status:422,contentType:'application/json',body:JSON.stringify({error:'offline_selection_check'})});
 });
 await page.route('**/api/local/usage',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({plan:'free',status:'quota_exhausted',remaining:0,limit:2,used:2,pending:0,period:'beta-test',renewsAt:'2027-01-01T00:00:00.000Z',trialLimit:2,monthlyLimit:12,canGenerate:true,canSimulatePayment:false,betaOverride:true,subscriptionStatus:'trial',renewalDate:null,cancelAtPeriodEnd:false,planId:null})}));
 await page.goto('/app');await page.getByRole('button',{name:'المتابعة بالحساب المحلي'}).click();await expect(page).toHaveURL(/onboarding/u);
 await page.getByRole('button',{name:'الصف الحادي عشر',exact:true}).click();await page.getByRole('button',{name:'متابعة',exact:true}).click();
 await page.getByRole('button',{name:'صناعي',exact:true}).click();await page.getByRole('button',{name:'تطبيقات الهواتف الذكية',exact:true}).click();await page.getByRole('button',{name:'متابعة',exact:true}).click();
 const subjects=page.getByRole('group',{name:'المواد',exact:true});await subjects.getByRole('button',{name:'تطبيقات الهواتف الذكية',exact:true}).click();await subjects.getByRole('button',{name:'التدريب العملي',exact:true}).click();await page.getByRole('button',{name:'متابعة',exact:true}).click();
 await page.getByRole('button',{name:'ابدأ الآن',exact:true}).click();await expect(page).toHaveURL(/\/app$/u);await page.goto('/app/create/exam',{waitUntil:'domcontentloaded'});
 const frame=page.locator('[data-source-section="tool-exam"]');await expect(frame).toBeVisible();
 await expect(frame.locator('.creation-context')).toHaveCount(0);
 await expect(frame.locator('.tool-page-header h1')).toHaveText('إنشاء اختبار');
 await expect(frame.locator('[data-tool-step][aria-current="step"]')).toHaveText('1');
 await expect(frame.locator('[data-tool-step][aria-current="step"]')).toHaveCSS('background-color','rgb(124, 58, 237)');
 await expect(frame.locator('.exam-type-picker')).toBeVisible();
 await expect(frame.locator('.sticky-action')).toHaveCSS('position','static');
 const stepper=await frame.locator('[data-tool-step][aria-current="step"]').boundingBox(),content=await frame.locator('.exam-tool-config > [aria-label="اختر المحتوى"]').boundingBox();
 expect(content!.y-stepper!.y-stepper!.height).toBeLessThan(120);
 if(testInfo.project.name.endsWith('-dark')){
  const toggle=page.locator('[data-theme-toggle]:visible').first();await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await expect(frame.locator('.teacher-curriculum')).toHaveCSS('background-color','rgb(21, 33, 54)');
  await expect(frame.locator('select').first()).toHaveCSS('background-color','rgb(16, 27, 46)');
  await expect(frame.locator('select').first()).toHaveCSS('color','rgb(238, 243, 252)');
  await expect(frame.locator('.exam-type-option').first()).toHaveCSS('background-color','rgb(21, 33, 54)');
  expect(await frame.locator('.tool-page-header').evaluate(el=>getComputedStyle(el).backgroundImage)).not.toContain('255, 255, 255');
 }

 await expect(frame.getByRole('link',{name:'افتح مساند'})).toHaveAttribute('href','/app?view=assistant');
 await expect(frame.locator('.exam-source-book')).toBeVisible();
 await expect(frame.locator('.tool-page-header h1')).toHaveText('إنشاء اختبار');
 await expect(frame.locator('[data-tool-step][aria-current="step"]')).toHaveText('1');
 await page.evaluate(()=>document.fonts.ready);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
 if(page.viewportSize()!.width===1440){
  const rail=page.locator('[data-extracted-rail]');await rail.hover();
  await expect.poll(()=>rail.evaluate(el=>el.getBoundingClientRect().width)).toBe(280);
  await expect.poll(async()=>{const box=await frame.boundingBox(),railBox=await rail.boundingBox();return box!.x+box!.width<=railBox!.x-8;}).toBe(true);
  await page.mouse.move(0,0);
 }
 await page.screenshot({path:testInfo.outputPath('exam-initial.png'),fullPage:true,animations:'disabled'});
 await page.getByLabel('المادة',{exact:true}).selectOption(catalog.practical.subjectId);
 await expect(frame.locator('[data-tool-step][aria-current="step"]')).toHaveText('1');
 const search=page.getByRole('searchbox',{name:'البحث في الدروس'});await search.fill(lesson.title);const checkbox=page.getByRole('checkbox',{name:new RegExp(lesson.title)});await checkbox.check();await expect(checkbox).toBeChecked();
 await expect(frame.locator('[data-tool-step][aria-current="step"]')).toHaveText('2');
 const create=page.getByRole('button',{name:'إنشاء',exact:true});await expect(create).toBeDisabled();
 const cases=[['يومي 1','daily_exam',20],['اختبار شهري','monthly_exam',40],['يومي 2','daily_exam_2',20],['اختبار نهائي','final_exam',80]] as const;
 for(const [index,[label,type,marks]] of cases.entries()){
  const radio=page.getByRole('radio',{name:label,exact:true});await expect(radio).toBeEnabled();await radio.check();await expect(radio).toBeChecked();await expect(page).toHaveURL(new RegExp(`documentType=${type}`, 'u'));await expect(checkbox).toBeChecked();
  await page.locator('.creation-options > summary').click();await expect(page.getByRole('spinbutton',{name:'العلامة الكلية',exact:true})).toHaveValue(String(marks));if(index===0){await page.screenshot({path:testInfo.outputPath('exam-settings.png'),fullPage:true,animations:'disabled'});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);}await page.locator('.creation-options > summary').click();
  await expect(create).toBeEnabled();await create.click();await expect.poll(()=>requests.length).toBe(index+1);
  expect(requests.at(-1)).toMatchObject({task:'exam',documentType:type,selection:{subjectId:'subject-practical-training'},config:{target:marks,lessonIds:[lesson.id]}});await expect(checkbox).toBeChecked();
 }
 const scheme=subjectAssessmentScheme({path:'vocational',industrial:true,vocationalSubject:false,gradeId:'grade-11',subjectId:'subject-practical-training',specializationId:catalog.practical.specializationId,branchId:catalog.practical.coordinates.branchId});await expect(page.getByTestId('subject-assessment-scheme')).toContainText(String(scheme.totalMarks));for(const item of scheme.nonGeneratedComponents)await expect(page.getByText(`${item.label}: ${item.marks} علامة — خارج نطاق توليد الاختبارات`,{exact:true})).toBeVisible();expect(external).toEqual([]);
});

test('generation state restores the exam form and permits retry after network failure',async({page})=>{
 const catalog=grade11CatalogFixture();
 const lesson=catalog.outline.flatMap(unit=>unit.lessons).find(entry=>entry.pageStart===37)!;
 const headers={Origin:'http://127.0.0.1:5271'};
 await page.request.post('/__test/reset');
 await page.request.post('/api/local/session',{headers,data:{}});
 const profile=await page.request.post('/api/local/profile',{headers,data:{
  role:'school_teacher',school:'مدرسة الاختبار',step:4,completed:true,resource:null,
  teachingPairs:[catalog.pair],
 }});
 expect(profile.ok()).toBe(true);
 await page.route('**/api/grounding/readiness',route=>route.fulfill({json:{
  ready:true,lessons:[{lessonId:lesson.id,lessonTitle:lesson.title,unitTitle:'الوحدة',pages:[37],status:'READY'}],
 }}));
 const requests: unknown[]=[];
 let release: (()=>void)|undefined;
 await page.route('**/api/grounding/generate',async route=>{
  requests.push(route.request().postDataJSON());
  await new Promise<void>(resolve=>{release=resolve;});
  await route.abort('failed');
 });
 await page.goto('/app/create/exam');
 await page.getByRole('searchbox',{name:'البحث في الدروس'}).fill(lesson.title);
 const choice=page.getByRole('checkbox',{name:lesson.title,exact:true});
 await choice.check();
 const assessment=page.getByRole('radio',{name:'اختبار شهري',exact:true});
 await assessment.check();
 const loader=page.locator('.tool-generation-state');
 const alert=page.getByRole('alert').filter({hasText:'تعذر إنشاء المحتوى'});
 for(const [index,label] of ['إنشاء','إعادة المحاولة'].entries()){
  await page.getByRole('button',{name:label,exact:true}).click();
  await expect(loader).toHaveAttribute('data-generation-variant','card');
  await expect(loader).toContainText('جارٍ إعداد الاختبار…');
  await expect.poll(()=>requests.length).toBe(index+1);
  release?.();
  await expect(loader).toHaveCount(0);
  await expect(alert).toBeVisible();
  await expect(choice).toBeChecked();
  await expect(assessment).toBeChecked();
 }
 expect(requests[1]).toEqual(requests[0]);
});
