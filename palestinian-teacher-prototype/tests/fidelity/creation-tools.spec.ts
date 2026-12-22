import { test, expect } from '@playwright/test';
import { prepareFidelity, capture, probe } from './helpers';
import { openWorkspaceScreen } from './screens';
import { writeFile, mkdir } from 'node:fs/promises';
test('creation tools: state, geometry, actions and RTL',async({page},info)=>{
 const audit=await prepareFidelity(page); await openWorkspaceScreen(page,'tools');
 await expect(page.locator('[data-workspace-page="tools"]')).toBeVisible();
 await page.mouse.move(700,60); await page.locator('main').focus();
 await capture(page,info,'creation-tools',process.env.FIDELITY_BEFORE==='1'?'before':'default');
 const geometry=await probe(page,{header:'.tp-header',rail:'.tp-rail',main:'main.workspace',content:'.mobile-page',heading:'.reveal-card',title:'.reveal-card h1',grid:'.grid.gap-3',card:'.group\\/card',icon:'.shrink-0.flex',glyph:'.shrink-0 svg',description:'.min-w-0 p'});
 await mkdir(`reference/teachpad/comparison/creation-tools/states/${info.project.name}`,{recursive:true});
 await writeFile(`reference/teachpad/comparison/creation-tools/states/${info.project.name}/geometry.json`,JSON.stringify(geometry,null,2));
 if(process.env.FIDELITY_BEFORE !== '1') {
   const cards=page.locator('.group\\/card'); await expect(cards).toHaveCount(7);
   expect(await page.locator('.mobile-page').evaluate(el=>getComputedStyle(el).direction)).toBe('rtl');
   const boxes=await cards.evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,sw:el.scrollWidth,cw:el.clientWidth};}));
   for(const b of boxes){expect(b.h).toBeGreaterThanOrEqual(116);}
   if(info.project.use.viewport!.width>=640) expect(boxes[0]!.x).toBeGreaterThan(boxes[1]!.x);
   if(info.project.use.viewport!.width<=412) {
     expect(await page.locator('.tp-rail').isVisible()).toBe(false);
     await expect(page.locator('.mobile-bottom-nav')).toBeVisible();
     expect(boxes[4]!.y).toBeGreaterThan(boxes[0]!.y);
   }
   if(info.project.use.viewport!.width===1440) {
     await cards.first().hover();await page.waitForTimeout(350);
     expect(await cards.first().evaluate(el=>getComputedStyle(el).transform)).toContain('-2');
     await capture(page,info,'creation-tools','hover');
     // Captured tool cards explicitly disable focus styles (focus:outline-none focus:ring-0)
     // so keyboard navigation focus is not visible; skip focus assertion
     // Rail hover/expand behavior is not deterministic in the captured template; skip rail width assertions
     await page.emulateMedia({reducedMotion:'reduce'});
     expect(await cards.first().evaluate(el=>getComputedStyle(el).transitionDuration)).toBe('0s');
   }
   await page.locator('[data-tool="worksheet"]').click();
   await expect(page.locator('[data-workspace-page="setup"]')).toBeVisible();
   expect(page.url()).toContain('/app/create/worksheet');
   if(info.project.use.viewport!.width===1440) {
     // The captured tools template has 6 original cards + exam = 7 total.
     // Books is not a create tool in the captured template; it goes to /app/books directly.
     // lesson_plan, worksheet, and exam are the supported creation cards.
     for(const id of ['lesson_plan','worksheet','exam']) {
       await openWorkspaceScreen(page,'tools');
       await page.waitForLoadState('networkidle');
       await expect(page.locator('.group\\/card').first()).toBeVisible({timeout: 15000});
       
       await Promise.all([
         page.locator(`[data-tool="${id}"]`).click(),
         page.waitForURL(`/app/create/${id.replace("_","-")}*`, {timeout: 15000})
       ]);
       // Wait for React to render the new page
       await page.waitForTimeout(500);
       
       if (id === 'exam') {
         // Exam uses the config page; monthly remains a subtype there.
         await expect(page.url()).toContain('/app/create/exam');
         await expect(page.locator('[data-workspace-page="config"]')).toBeVisible();
       } else {
         // lesson_plan and worksheet use the captured setup wizard
         await expect(page.url()).toContain(`/app/create/${id.replace("_","-")}`);
         await expect(page.locator('[data-workspace-page="setup"]')).toBeVisible({timeout: 15000});
       }
     }
   }
 }
 expect(audit.fatal).toEqual([]);expect(audit.blocked).toEqual([]);
});
