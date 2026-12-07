import { test, expect } from '@playwright/test';
import { mkdir, copyFile, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { setupChoices } from '../../server/curriculum/teacher-access';
import type { TeacherTree } from '../../src/data/teacher-curriculum';
import { prepareFidelity, capture, probe } from './helpers';
const before=process.env.BOOKS_BEFORE==='1';
test('real authorized Books shelf, filters, search and viewport',async({page},info)=>{
 const safety=await prepareFidelity(page);
 await page.goto('/app/books');
 await expect(page.locator('.library-card').first()).toBeVisible();
 await page.getByRole('combobox',{name:'صفوفي'}).selectOption({index:1});
 if(!before) await expect.poll(()=>page.locator('.library-card img').first().evaluate((e:HTMLImageElement)=>e.naturalWidth)).toBeGreaterThan(0);
 await capture(page,info,'books',before?'before':'default');
 const size=info.project.use.viewport!,tag=`${size.width}x${size.height}`,root='reference/teachpad/comparison/books';
 const original=`${root}/production/${info.project.name}/books-production-${tag}-${before?'before':'default'}.png`;
 if(before){await mkdir(`${root}/before/${info.project.name}`,{recursive:true});await copyFile(original,`${root}/before/${info.project.name}/books-before-${tag}.png`);}
 else {
 const band=size.width<=412?'mobile':size.width<=1024?'tablet':'desktop';
 if(info.project.name.startsWith('chromium')) {await copyFile(original,`${root}/${band}/books-${tag}.png`);if(size.width===1440)await copyFile(original,`${root}/production/books-production-${tag}.png`);}
 const geometry=await probe(page,{header:'.tp-header',rail:'.tp-rail',main:'main.workspace',shelf:'.library',heading:'.shelf-heading',title:'.shelf-heading h1',art:'.shelf-illustration',controls:'.shelf-controls',search:'.shelf-controls input',filters:'.shelf-filter-row',scope:'.shelf-scope select',grid:'.library-grid',card:'.library-card',cover:'.library-cover',caption:'.shelf-card-caption',cardTitle:'.shelf-card-caption strong'});
 await mkdir(`${root}/states/${info.project.name}`,{recursive:true}); await writeFile(`${root}/states/${info.project.name}/geometry.json`,JSON.stringify(geometry,null,2));
 const cards=page.locator('.library-card'),count=await cards.count();expect(count).toBeGreaterThan(0);
 const grid=await page.locator('.library-grid').evaluate(e=>({columns:getComputedStyle(e).gridTemplateColumns.split(' ').length,width:e.getBoundingClientRect().width}));
 expect(grid.columns).toBe(size.width<640?2:size.width<1100?4:5);
 if(size.width===1440)expect(grid.width).toBe(1208);if(size.width===390)expect(grid.width).toBe(358);
 for(const e of await cards.all())expect(await e.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 const search=page.getByRole('searchbox',{name:'البحث في كتبي'});
 await search.fill('zzzz-no-book');await expect(cards).toHaveCount(0);await expect(page.getByText('لا توجد نتائج مطابقة.')).toBeVisible();
 await capture(page,info,'books','empty-search');
 await search.fill('علوم');await expect(cards.first()).toBeVisible();await capture(page,info,'books','search-result');await search.fill('');
 const periods=page.getByRole('group',{name:'الفصل الدراسي'});await periods.getByRole('button',{name:'الفصل الثاني',exact:true}).click();await expect(cards.first()).toContainText('الفصل الثاني');await capture(page,info,'books','selected-semester');
 await periods.getByRole('button',{name:'كل الفصول',exact:true}).click();
 const scope=page.getByRole('combobox',{name:'صفوفي'});if(await scope.count()){const options=await scope.locator('option').count();expect(options).toBeGreaterThan(1);await scope.selectOption({index:0});await expect(cards.first()).toBeVisible();await scope.selectOption({index:1});}
 await cards.first().focus();await expect(cards.first()).toHaveCSS('outline-width','2px');await capture(page,info,'books','focus');
 if(size.width===1440){await cards.first().hover();await page.waitForTimeout(180);await expect(cards.first()).toHaveCSS('transform','matrix(1, 0, 0, 1, 0, -4)');await capture(page,info,'books','hover');await page.mouse.move(700,60);await page.locator('main').focus();await page.locator('.tp-rail').hover();await page.waitForTimeout(650);expect((await page.locator('.tp-rail').boundingBox())!.width).toBe(280);await capture(page,info,'books','rail-expanded');await page.mouse.move(700,60);await page.locator('main').focus();await page.waitForTimeout(650);expect((await page.locator('.tp-rail').boundingBox())!.width).toBe(72);await capture(page,info,'books','rail-collapsed');await page.emulateMedia({reducedMotion:'reduce'});await expect(cards.first()).toHaveCSS('transition-duration','0s');}
 }
 expect(safety.fatal).toEqual([]);expect(safety.blocked).toEqual([]);
});

test('real book details, authorized reader and downstream creation entry',async({page},info)=>{
 test.skip(before || !['chromium-1440x1000','webkit-1440x1000','chromium-390x844','webkit-390x844'].includes(info.project.name));
 const safety=await prepareFidelity(page);await page.goto('/app/books');await expect(page.getByRole('combobox',{name:'صفوفي'})).toBeVisible();await page.getByRole('combobox',{name:'صفوفي'}).selectOption({index:1});
 await page.locator('.library-card').first().click();await expect(page).toHaveURL(/official-375efc827963afb6f9/);
 await capture(page,info,'books','details');
 await expect(page.getByText('108 صفحة')).toBeVisible();const unit=page.locator('.library-unit').first();await expect(unit).toHaveAttribute('open','');
 const lesson=unit.locator('li').first();await lesson.getByRole('button',{name:'فتح في الكتاب'}).click();await expect.poll(()=>page.getByAltText('صفحة الكتاب 8',{exact:true}).evaluate((e:HTMLImageElement)=>e.naturalWidth)).toBeGreaterThan(0);
 await page.getByRole('button',{name:'الصفحة التالية',exact:true}).click();await expect(page.getByAltText('صفحة الكتاب 9',{exact:true})).toBeVisible();
 await capture(page,info,'books','reader');
 await lesson.locator('.library-create summary').click();
 for(const name of ['إنشاء ورقة عمل','إنشاء اختبار','تحضير درس'])await expect(lesson.getByRole('button',{name,exact:true})).toBeVisible();
 await page.getByRole('link',{name:'كتبي',exact:true}).click();await expect(page.locator('.library-card').first()).toBeVisible();
 expect(safety.fatal).toEqual([]);expect(safety.blocked).toEqual([]);
});

test('Books real pending request displays loading state then resolves',async({page},info)=>{
 test.skip(before || !['chromium-1440x1000','webkit-1440x1000'].includes(info.project.name));
 const safety=await prepareFidelity(page);let release!:()=>void;const pending=new Promise<void>(r=>release=r);
 await page.route('**/api/curriculum/my-books',async route=>{await pending;await route.continue();});
 try{await page.goto('/app/books');await expect(page.locator('.library[aria-busy="true"]')).toBeVisible();await capture(page,info,'books','loading');}finally{release();}
 await expect(page.locator('.library-card').first()).toBeVisible();expect(safety.fatal).toEqual([]);expect(safety.blocked).toEqual([]);
});

test('real catalog long Arabic titles and subject filtering remain usable',async({page},info)=>{
 test.skip(before || !['chromium-1440x1000','webkit-1440x1000','chromium-390x844','webkit-390x844'].includes(info.project.name));
 const safety=await prepareFidelity(page);
 const tree=JSON.parse(readFileSync('curriculum-final/TEACHER-LIBRARY-TREE.json','utf8')) as TeacherTree;
 const choices=setupChoices(tree).filter(c=>c.grade.id==='grade-03');
 expect(choices.length).toBeGreaterThan(1);
 await page.addInitScript(pairs=>{const p=JSON.parse(localStorage.getItem('teacher-auth-fixture')!);p.setup.teachingPairs=pairs;localStorage.setItem('teacher-auth-fixture',JSON.stringify(p));},choices.map(c=>c.key));
 await page.goto('/app/books');const subjects=page.getByRole('group',{name:'موادي'});
 await subjects.getByRole('button',{name:'التنشئة الوطنية والاجتماعية',exact:true}).click();
 await expect(subjects.getByRole('button',{name:'التنشئة الوطنية والاجتماعية',exact:true})).toHaveAttribute('aria-pressed','true');
 const cards=page.locator('.library-card');await expect(cards.first()).toContainText('التنشئة الوطنية والاجتماعية');
 await capture(page,info,'books','long-title-subject');
 for(const title of await cards.locator('strong').all())expect(await title.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 expect(safety.fatal).toEqual([]);expect(safety.blocked).toEqual([]);
});

test('reviewed real book lesson connects to worksheet generation with cached evidence and no provider network',async({page})=>{
 const safety=await prepareFidelity(page);
 let submitted:any;
 // Intercept the app/backend boundary: no generation request reaches the server.
 await page.route('**/api/grounding/generate',async route=>{
  submitted=route.request().postDataJSON();
  await route.fulfill({status:503,json:{error:'provider_unconfigured'}});
 });
 await page.goto('/app/books/official-375efc827963afb6f9');
 const lesson=page.locator('.library-unit').first().locator('li').first();
 await lesson.locator('.library-create summary').click();
 await lesson.getByRole('button',{name:'إنشاء ورقة عمل',exact:true}).click();
 await expect(page).toHaveURL(/\/app\/create\/worksheet/);
 await expect(page.locator('[data-workspace-page="config"]')).toBeVisible();
 await expect(page.locator('.sticky-action .primary')).toBeEnabled();
 await page.locator('.sticky-action .primary').click();
 await expect.poll(()=>submitted?.selection?.lessonId).toBe('lesson-01-01');
 expect(submitted.task).toBe('worksheet');
 expect(submitted.selection.assignmentId).toBe('official-375efc827963afb6f9');
 expect(submitted.selection.bookEditionId).toBe('ps-edition-af90ad4f440bab1d9789');
 expect(JSON.stringify(submitted)).not.toMatch(/input_image|base64|supportingTranscription/);
 expect(safety.fatal).toEqual([]);expect(safety.blocked).toEqual([]);
});
