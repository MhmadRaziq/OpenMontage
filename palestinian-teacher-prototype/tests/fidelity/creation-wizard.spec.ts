import {test,expect,type Page,type TestInfo} from '@playwright/test';
import {mkdir,writeFile,copyFile} from 'node:fs/promises';
import {readFileSync,existsSync} from 'node:fs';
import type {PilotLesson,PilotUnit} from '../../src/data/textbook-pilot';
import {prepareFidelity,probe} from './helpers';
const root='reference/teachpad/comparison/creation-wizard',before=process.env.WIZARD_BEFORE==='1';
async function shot(page:Page,info:TestInfo,state:string){
 await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(300);
 const viewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight,visualWidth:visualViewport?.width,visualHeight:visualViewport?.height,scale:visualViewport?.scale,dpr:devicePixelRatio,overflow:document.documentElement.scrollWidth>innerWidth,dir:document.documentElement.dir}));
 expect(viewport.width).toBe(info.project.use.viewport!.width);expect(viewport.height).toBe(info.project.use.viewport!.height);expect(viewport.scale).toBe(1);expect(viewport.dpr).toBe(1);expect(viewport.visualWidth).toBe(viewport.width);expect(viewport.visualHeight).toBe(viewport.height);expect(viewport.overflow).toBe(false);expect(viewport.dir).toBe('rtl');
 const dir=`${root}/${before?'before':'production'}/${info.project.name}`;await mkdir(dir,{recursive:true});if(before&&existsSync(`${dir}/${state}.png`))return;
 const geo=await probe(page,{header:'.tp-header',rail:'.tp-rail',flow:'.tp-wizard-flow',main:'main.workspace',heading:'.tool-heading',title:'.tool-heading h1',subtitle:'.tool-heading p',progress:'.wizard-step',form:'.teacher-curriculum',field:'.curriculum-fields label',select:'.curriculum-fields select',actions:'.wizard-actions',next:'.wizard-actions button',config:'.config-fieldset',configPanel:'.config-fieldset .panel',footer:'.sticky-action',primary:'.sticky-action .primary',warning:'.warning'});
 await writeFile(`${dir}/${state}.json`,JSON.stringify({viewport,geometry:geo},null,2));
 await page.screenshot({path:`${dir}/${state}.png`,fullPage:true,animations:'disabled'});
 if(!before&&state==='worksheet-initial'&&info.project.name.startsWith('chromium')){const {width,height}=info.project.use.viewport!,band=width<=412?'mobile':width<=1024?'tablet':'desktop';await copyFile(`${dir}/${state}.png`,`${root}/${band}/wizard-${width}x${height}.png`);if(width===1440)await page.screenshot({path:`${root}/production/wizard-production-1440x1000.png`,fullPage:false,animations:'disabled'});}
 if(!before&&info.project.use.viewport!.width===1440)await page.screenshot({path:`${root}/states/${state}-${info.project.name}.png`,fullPage:false,animations:'disabled'});
}
async function chooseScope(page:Page){
 const grade=page.getByRole('combobox',{name:'الصف',exact:true});await expect(grade).toBeVisible();await grade.selectOption({label:'الصف الثامن'});await expect(grade).toHaveValue('grade-08');
 await page.getByRole('combobox',{name:'الفصل الدراسي',exact:true}).selectOption('1');
 await page.getByRole('combobox',{name:'المادة',exact:true}).selectOption('science');
}
async function chooseLesson(page:Page){await chooseScope(page);
 await page.getByRole('combobox',{name:'الوحدة',exact:true}).selectOption('unit-01');
 await page.getByRole('combobox',{name:'الدرس',exact:true}).selectOption('lesson-01-01');
}
test('wizard real initial viewport and protected navigation',async({page},info)=>{
 const safety=await prepareFidelity(page);await page.goto('/app/create/worksheet');await expect(page.locator('.teacher-curriculum')).toBeVisible();await shot(page,info,'worksheet-initial');
 if(!before){await chooseScope(page);await shot(page,info,'worksheet-selected-book');await expect(page.getByRole('button',{name:'التالي',exact:true})).toBeDisabled();}
 expect(safety.fatal).toEqual([]);expect(safety.blocked).toEqual([]);
});
test('wizard task variants, selections, back and disabled generation without submission',async({page},info)=>{
 const safety=await prepareFidelity(page);await existingIndexFixture(page);
 for(const type of ['worksheet','exam','lesson-plan']){
 await page.goto(`/app/create/${type}`);await expect(page.locator('.teacher-curriculum')).toBeVisible();await shot(page,info,`${type}-initial`);await chooseLesson(page);await shot(page,info,`${type}-selected`);
 await expect(page.getByRole('button',{name:'التالي',exact:true})).toBeEnabled();await page.getByRole('button',{name:'التالي',exact:true}).click();await expect(page.locator('[data-workspace-page="config"]')).toBeVisible();if(!before){await expect(page.locator('.tp-wizard-progress [aria-current="step"]')).toContainText('2');await expect(page.locator('.tp-wizard-progress [data-complete="true"]')).toHaveCount(1);}await shot(page,info,`${type}-config`);
 if(!before&&type==='exam'){await expect(page.locator('.sticky-action .primary')).toBeDisabled();await page.getByRole('radio',{name:'اختبار شهري',exact:true}).check();expect(new URL(page.url()).searchParams.get('documentType')).toBe('monthly_exam');await shot(page,info,'monthly-exam-selected');}
 if(!before){await page.getByRole('button',{name:'تغيير نوع المورد',exact:true}).click();await expect(page.locator('[data-workspace-page="task"]')).toBeVisible();await page.getByRole('button',{name:'تغيير الدرس',exact:false}).click();await expect(page.getByRole('combobox',{name:'الدرس',exact:true})).toHaveValue('lesson-01-01');}
 }
 expect(safety.fatal).toEqual([]);expect(safety.blocked).toEqual([]);
});

async function existingIndexFixture(page:Page){
 const pilot=JSON.parse(readFileSync('textbook-grounding/pilot.json','utf8'));
 const dir='curriculum-data/catalog/lesson-spans/'+pilot.bookEditionId;
 const all=JSON.parse(readFileSync(dir+'/lesson-index.json','utf8')) as PilotLesson[];
 const lesson=all.find(l=>l.id==='lesson-01-01')!;
 const units=JSON.parse(readFileSync(dir+'/units.json','utf8')) as PilotUnit[];
 const index={assignmentId:pilot.assignmentId,bookEditionId:pilot.bookEditionId,units:units.map(u=>({...u,lessonCount:all.filter(l=>l.unitId===u.id).length})),lessons:[{id:lesson.id,unitId:lesson.unitId,titleAr:lesson.titleAr,status:lesson.status,startPdfPage:lesson.startPdfPage,endPdfPage:lesson.endPdfPage,startPrintedPage:lesson.startPrintedPage,endPrintedPage:lesson.endPrintedPage,confidence:lesson.confidence,needsReview:lesson.needsReview}]};
 await page.route('**/api/curriculum/my-books',async route=>{const response=await route.fetch();const body=await response.json();await route.fulfill({response,json:{...body,pilot:index}});});
}

test('wizard keyboard, native select, validation and disabled states remain local',async({page},info)=>{
 test.skip(before||!['chromium-1440x1000','webkit-1440x1000','chromium-390x844','webkit-390x844'].includes(info.project.name));
 const safety=await prepareFidelity(page);await existingIndexFixture(page);await page.goto('/app/create/exam');
 const grade=page.getByRole('combobox',{name:'الصف',exact:true});await expect(grade).toBeVisible();await grade.focus();await expect(grade).toHaveCSS('outline-width','2px');await shot(page,info,'select-focus');
 await grade.press('Space');await shot(page,info,'select-open-native');await page.keyboard.press('Escape');
 await chooseLesson(page);await page.getByRole('button',{name:'التالي',exact:true}).click();
 await expect(page.getByRole('radio',{name:'اختبار نصفي',exact:true})).toBeDisabled();
 await page.getByRole('radio',{name:'اختبار شهري',exact:true}).check();
 const target=page.getByRole('spinbutton',{name:'العلامة الكلية',exact:true});await target.fill('19');
 await expect(page.getByRole('alert').filter({hasText:'المجموع يزيد'})).toBeVisible();await expect(page.locator('.sticky-action .primary')).toBeDisabled();await shot(page,info,'marks-validation-error');
 await target.fill('20');await expect(page.locator('.sticky-action .primary')).toBeEnabled();await page.locator('.sticky-action .primary').hover();await expect(page.locator('.sticky-action .primary')).toHaveCSS('background-color','rgb(9, 105, 232)');await shot(page,info,'primary-hover');await page.keyboard.press('Tab');await page.locator('.sticky-action .primary').focus();await expect(page.locator('.sticky-action .primary')).toHaveCSS('outline-width','2px');
 await page.emulateMedia({reducedMotion:'reduce'});await expect(page.locator('.sticky-action .primary')).toHaveCSS('transition-duration','0s');
 expect(safety.fatal).toEqual([]);expect(safety.blocked).toEqual([]);
});

test('wizard isolated vocational hierarchy and mixed long labels fit without catalog edits',async({page},info)=>{
 test.skip(before||!['chromium-1440x1000','webkit-1440x1000','chromium-390x844','webkit-390x844'].includes(info.project.name));
 const safety=await prepareFidelity(page);
 const {getBooksForTeacher}=await import('../../server/curriculum/teacher-access');
 const tree=JSON.parse(readFileSync('curriculum-final/TEACHER-LIBRARY-TREE.json','utf8'));
 const branch=tree.grades[10].branches.find((b:{key:string})=>b.key==='industrial');
 const term=branch.semesters[0],subject=term.subjects[0];
 const label='تطبيقات الهواتف الذكية — Android 12 / 2026 (اختبار طول التسمية)';
 branch.specializations=[{id:'visual-stress-only',labelAr:label,semesters:[{...term,subjects:[subject]}]}];branch.semesters=[];
 for(const id of subject.bookIds)tree.books[id]={...tree.books[id],title:tree.books[id].title+' — 2026 / PDF (اختبار عرض النص الطويل)'};
 const shelf=getBooksForTeacher(tree,[`grade-11/${subject.id}/${branch.id}/visual-stress-only`]);
 await page.route('**/api/curriculum/my-books',route=>route.fulfill({json:shelf}));
 await page.goto('/app/create/worksheet?grade=grade-11');await page.getByRole('combobox',{name:'الفرع',exact:true}).selectOption(branch.id);
 const specialization=page.getByRole('combobox',{name:'التخصص',exact:true});await specialization.selectOption('visual-stress-only');
 await page.getByRole('combobox',{name:'الفصل الدراسي',exact:true}).selectOption(String(term.number));await page.getByRole('combobox',{name:'المادة',exact:true}).selectOption(subject.id);
 await expect(specialization.locator('option:checked')).toHaveText(label);await expect(page.locator('.tp-field-value')).toContainText(label);await expect(page.getByRole('button',{name:'التالي',exact:true})).toBeDisabled();
 await shot(page,info,'vocational-long-labels');
 for(const field of await page.locator('.tp-wizard-flow label').all())expect(await field.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 expect(safety.fatal).toEqual([]);expect(safety.blocked).toEqual([]);
});

test('wizard real Dashboard Tools and Books entry actions keep their gates',async({page},info)=>{
 test.skip(before||!['chromium-1440x1000','webkit-1440x1000'].includes(info.project.name));
 const safety=await prepareFidelity(page);await page.goto('/app');await page.locator('.tp-stat-card').first().click();await expect(page.locator('[data-workspace-page="selector"]')).toBeVisible();
 await page.getByRole('button',{name:'رجوع إلى الأدوات',exact:true}).click();await expect(page.locator('.tp-tools')).toBeVisible();
 for(const type of ['exam','lesson_plan','monthly']){
 await page.locator(`[data-tool="${type}"]`).click();await expect(page.locator('[data-workspace-page="selector"]')).toBeVisible();if(type==='monthly')expect(new URL(page.url()).searchParams.get('documentType')).toBe('monthly_exam');await page.getByRole('button',{name:'رجوع إلى الأدوات',exact:true}).click();
 }
 await page.goto('/app/books');await page.getByRole('combobox',{name:'صفوفي'}).selectOption({label:'الصف الثامن'});await page.locator('.library-card').first().click();
 const lesson=page.locator('.library-unit').first().locator('li').first();await lesson.locator('.library-create summary').click();await lesson.getByRole('button',{name:'إنشاء ورقة عمل',exact:true}).click();
 await expect(page).toHaveURL(/\/app\/create\/worksheet/);await expect(page.locator('[data-workspace-page="config"]')).toBeVisible();
 expect(safety.fatal).toEqual([]);expect(safety.blocked).toEqual([]);
});
