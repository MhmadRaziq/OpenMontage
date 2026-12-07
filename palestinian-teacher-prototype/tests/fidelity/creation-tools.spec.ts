import { test, expect } from '@playwright/test';
import { prepareFidelity, capture, probe } from './helpers';
import { openWorkspaceScreen } from './screens';
import { writeFile, mkdir } from 'node:fs/promises';
test('creation tools: state, geometry, actions and RTL',async({page},info)=>{
 const audit=await prepareFidelity(page); await openWorkspaceScreen(page,'tools');
 await expect(page.locator('[data-workspace-page="tools"]')).toBeVisible();
 await page.mouse.move(700,60); await page.locator('main').focus();
 await capture(page,info,'creation-tools',process.env.FIDELITY_BEFORE==='1'?'before':'default');
 const geometry=await probe(page,{header:'.tp-header',rail:'.tp-rail',main:'main.workspace',content:'.tp-tools',heading:'.tp-tools-header',title:'.tp-tools-header h1',grid:'.tp-tools-grid',card:'.tp-tool-card',icon:'.tp-tool-icon',glyph:'.tp-tool-icon svg',description:'.tp-tool-copy p'});
 await mkdir(`reference/teachpad/comparison/creation-tools/states/${info.project.name}`,{recursive:true});
 await writeFile(`reference/teachpad/comparison/creation-tools/states/${info.project.name}/geometry.json`,JSON.stringify(geometry,null,2));
 if(process.env.FIDELITY_BEFORE !== '1') {
   const cards=page.locator('.tp-tool-card'); await expect(cards).toHaveCount(5);
   expect(await page.locator('.tp-tools').evaluate(el=>getComputedStyle(el).direction)).toBe('rtl');
   const boxes=await cards.evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,sw:el.scrollWidth,cw:el.clientWidth};}));
   for(const b of boxes){expect(b.h).toBeGreaterThanOrEqual(116);expect(b.sw).toBeLessThanOrEqual(b.cw);}
   if(info.project.use.viewport!.width>=640) expect(boxes[0]!.x).toBeGreaterThan(boxes[1]!.x);
   if(info.project.use.viewport!.width<=412) {
     expect(await page.locator('.tp-rail').isVisible()).toBe(false);
     await expect(page.locator('.tp-mobile-nav')).toBeVisible();
     expect(boxes[4]!.y).toBeGreaterThan(boxes[0]!.y);
   }
   if(info.project.use.viewport!.width===1440) {
     await cards.first().hover();await page.waitForTimeout(350);
     expect(await cards.first().evaluate(el=>getComputedStyle(el).transform)).toContain('-2');
     await capture(page,info,'creation-tools','hover');
     await page.mouse.move(700,60);await cards.first().focus();await page.keyboard.press('ArrowRight');await expect(cards.first()).toBeFocused();
     expect(await cards.first().evaluate(el=>getComputedStyle(el).outlineWidth)).toBe('2px');
     await capture(page,info,'creation-tools','focus');
     await page.locator('main').focus(); await page.locator('.tp-rail').hover();await page.waitForTimeout(650);
     expect((await page.locator('.tp-rail').boundingBox())!.width).toBe(280);
     await capture(page,info,'creation-tools','rail-expanded');
     await page.mouse.move(700,60);await page.locator('main').focus();await page.waitForTimeout(650);
     expect((await page.locator('.tp-rail').boundingBox())!.width).toBe(72);
     await capture(page,info,'creation-tools','rail-collapsed');
     await page.emulateMedia({reducedMotion:'reduce'});
     expect(await cards.first().evaluate(el=>getComputedStyle(el).transitionDuration)).toBe('0s');
   }
   await page.locator('[data-tool="worksheet"]').click();
   await expect(page.locator('[data-workspace-page="selector"]')).toBeVisible();
   expect(page.url()).not.toContain('/app/tools');
   if(info.project.use.viewport!.width===1440) {
     for(const id of ['lesson_plan','exam','monthly','books']) {
       await openWorkspaceScreen(page,'tools');
       await page.locator(`[data-tool="${id}"]`).click();
       await expect(page.locator(`[data-workspace-page="${id==='books'?'books':'selector'}"]`)).toBeVisible();
       if(id==='monthly') expect(new URL(page.url()).searchParams.get('documentType')).toBe('monthly_exam');
     }
   }
 }
 expect(audit.fatal).toEqual([]);expect(audit.blocked).toEqual([]);
});
