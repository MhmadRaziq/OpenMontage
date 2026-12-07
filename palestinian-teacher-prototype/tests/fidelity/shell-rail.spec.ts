import {test,expect,type Page} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {prepareFidelity} from './helpers';
import {railGeometry,assertNoRailCollision} from './rail-collision';
const before=process.env.RAIL_BEFORE==='1',root='reference/teachpad/comparison/shell-rail-fix';
const screens={home:'الرئيسية',tools:'أدوات الإنشاء',books:'كتبي',recent:'آخر الأعمال',saved:'المحفوظات',billing:'الفواتير',settings:'الإعدادات'};
async function open(page:Page,screen:keyof typeof screens){
 if(screen==='books'){await page.goto('/app/books');await expect(page.locator('.library-card').first()).toBeVisible();return;}
 if(screen==='billing'){await page.goto('/app?view=billing');return;}
 await page.goto('/app');await expect(page.locator('.tp-home')).toBeVisible();if(screen==='home')return;
 if((page.viewportSize()?.width??1440)>=1024){await page.locator('.tp-rail').getByRole('button',{name:screens[screen],exact:true}).click();await page.locator('main').focus();await page.mouse.move(600,30);await page.waitForTimeout(650);return;}
 if(screen==='tools'||screen==='recent'){await page.locator('.tp-mobile-nav').getByRole('button',{name:screen==='tools'?'الأدوات':'أعمالي',exact:true}).click();}
 else {await page.locator('.tp-mobile-nav').getByRole('button',{name:'المزيد',exact:true}).click();await page.locator('.more-links').getByRole('button',{name:screens[screen],exact:true}).click();}
}
for(const screen of Object.keys(screens) as (keyof typeof screens)[])test(`shell rail ${screen}: geometry hover stability and active navigation`,async({page},info)=>{
 const safety=await prepareFidelity(page);await open(page,screen);await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(800);
 const {width,height}=info.project.use.viewport!,dir=`${root}/${before?'before':'after'}/${info.project.name}`;await mkdir(dir,{recursive:true});
 const collapsed=await railGeometry(page);if(!before&&width>=1024)await assertNoRailCollision(page);expect(collapsed.viewport.scale).toBe(1);expect(collapsed.viewport.dpr).toBe(1);expect(collapsed.viewport.width).toBe(width);expect(collapsed.viewport.height).toBe(height);expect(collapsed.viewport.visualWidth).toBe(width);expect(collapsed.viewport.visualHeight).toBe(height);expect(collapsed.dir).toBe('rtl');
 await page.screenshot({path:`${dir}/${screen}-collapsed-${width}x${height}.png`,fullPage:true,animations:'disabled'});
 if(width>=1024){
 expect(collapsed.rail.width).toBe(72);expect(collapsed.rail.gutter).toBe(12);expect(collapsed.rail.position).toBe('fixed');expect(collapsed.rail.radius).toBe('16px');expect(collapsed.rail.y+collapsed.rail.height/2).toBe(height/2);
 const active=page.locator('.tp-rail-link[aria-current="page"]');await expect(active).toHaveAttribute('aria-label',screens[screen]);
 await page.locator('.tp-rail').hover();await page.waitForTimeout(650);const expanded=before?await railGeometry(page):await assertNoRailCollision(page);expect(expanded.rail.width).toBe(280);expect(expanded.rail.height).toBe(collapsed.rail.height);expect(expanded.rail.y).toBe(collapsed.rail.y);expect(expanded.rail.gutter).toBe(12);
 await page.screenshot({path:`${dir}/${screen}-expanded-${width}x${height}.png`,fullPage:true,animations:'disabled'});
 if(!before){
  expect(await active.evaluate(e=>getComputedStyle(e).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
  expect(await page.locator('.tp-rail').evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.left+20,r.top+28));})).toBe(true);
  const links=page.locator('.tp-rail-link');for(const item of await links.all()){await item.hover();await page.waitForTimeout(35);expect((await page.locator('.tp-rail').boundingBox())!.width).toBe(280);}
  const r=(await page.locator('.tp-rail').boundingBox())!;await page.mouse.move(r.x+20,r.y+28);await page.waitForTimeout(60);expect((await page.locator('.tp-rail').boundingBox())!.width).toBe(280);
  await active.focus();await page.mouse.move(500,30);await page.waitForTimeout(650);expect((await page.locator('.tp-rail').boundingBox())!.width).toBe(280);
  await page.locator('main').focus();await page.mouse.move(500,30);await page.waitForTimeout(650);expect((await page.locator('.tp-rail').boundingBox())!.width).toBe(72);
  await page.emulateMedia({reducedMotion:'reduce'});await page.locator('.tp-rail').hover();await expect(page.locator('.tp-rail')).toHaveCSS('transition-duration','0s');await assertNoRailCollision(page);
 }
 await writeFile(`${dir}/${screen}-geometry.json`,JSON.stringify({collapsed,expanded},null,2));
 }else {await expect(page.locator('.tp-rail')).toBeHidden();await expect(page.locator('.tp-mobile-nav')).toBeVisible();expect(collapsed.overflow).toBe(false);await writeFile(`${dir}/${screen}-geometry.json`,JSON.stringify({collapsed,mobile:true},null,2));}
 expect(safety.fatal).toEqual([]);expect(safety.blocked).toEqual([]);
});

test('shell rail protects populated Recent and Saved rows with isolated existing demo fixtures',async({page},info)=>{
 test.skip(before||!['chromium-1440x1000','webkit-1440x1000','chromium-390x844','webkit-390x844'].includes(info.project.name));
 const safety=await prepareFidelity(page);const {initialState}=await import('../../src/lib/storage');const fixture=initialState();
 await page.addInitScript(state=>localStorage.setItem('teacher-prototype-v2:fixture-existing',JSON.stringify(state)),fixture);
 for(const screen of ['recent','saved'] as const){await open(page,screen);await expect(page.locator('.resource-row').first()).toBeVisible();
  const width=info.project.use.viewport!.width,dir=`${root}/after/${info.project.name}`;await mkdir(dir,{recursive:true});
  if(width>=1024){await page.locator('.tp-rail').hover();await page.waitForTimeout(650);await assertNoRailCollision(page);}
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:`${dir}/${screen}-populated.png`,fullPage:true,animations:'disabled'});
 }
 expect(safety.fatal).toEqual([]);expect(safety.blocked).toEqual([]);
});

test('production navigation omits assistant and packs remaining items without a gap',async({page},info)=>{
 test.skip(before||!['chromium-1440x1000','webkit-1440x1000','chromium-390x844','webkit-390x844'].includes(info.project.name));
 const safety=await prepareFidelity(page);await open(page,'home');
 await expect(page.getByRole('search')).toHaveCount(0);
 await expect(page.getByRole('textbox',{name:'ابحث في الأدوات'})).toHaveCount(0);
 await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>document.fonts.ready);
 const greeting=(await page.locator('.tp-greeting').boundingBox())!,stats=(await page.locator('.tp-stats-wrap').boundingBox())!;
 expect(Math.abs(stats.y-greeting.y-greeting.height-24)).toBeLessThan(1);
 const home=(await page.locator('.tp-home').boundingBox())!;
 expect(Math.abs(stats.x-home.x-(info.project.use.viewport!.width<1024?16:0))).toBeLessThan(1);
 const rail=page.locator('.tp-rail'),links=rail.locator('.tp-rail-link');
 expect(await links.evaluateAll(items=>items.map(e=>e.getAttribute('aria-label')))).toEqual(Object.values(screens));
 await expect(rail.getByRole('button',{name:'المساعد الذكي',exact:true})).toHaveCount(0);
 if(info.project.use.viewport!.width>=1024){
  const positions=await links.evaluateAll(items=>items.map(e=>{const r=e.getBoundingClientRect();return{y:r.y,height:r.height};}));
  expect(positions).toHaveLength(7);for(let i=1;i<positions.length;i++)expect(positions[i].y-positions[i-1].y-positions[i-1].height).toBe(4);
  expect((await rail.boundingBox())!.width).toBe(72);await rail.hover();await page.waitForTimeout(650);expect((await rail.boundingBox())!.width).toBe(280);
  await expect(rail.getByText('المساعد الذكي',{exact:true})).toHaveCount(0);await assertNoRailCollision(page);
 }else{
  await page.locator('.tp-mobile-nav').getByRole('button',{name:'المزيد',exact:true}).click();await expect(page.locator('.more-links').getByRole('button',{name:'المساعد الذكي',exact:true})).toHaveCount(0);
 }
 expect(safety.fatal).toEqual([]);expect(safety.blocked).toEqual([]);
});
