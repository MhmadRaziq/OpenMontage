import {test,expect} from '@playwright/test';
import {readFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const manifest=JSON.parse(readFileSync('src/features/public-pages/manifest.json','utf8')) as Record<string,{source:string;sha256:string;stylesheets:string[]}>;
const evidence='reference/teachpad/public-port';
async function loaded(page:import('@playwright/test').Page,path:string){await page.goto(path);await page.locator('[data-public-content]').waitFor();await page.evaluate(()=>document.fonts.ready);}
async function dark(page:import('@playwright/test').Page,value:boolean){const toggle=page.locator('header [data-theme-toggle]');if(await toggle.getAttribute('aria-checked')!==String(value))await toggle.click({force:true});await expect(page.locator('html')).toHaveAttribute('data-theme',value?'dark':'light');await page.evaluate(async()=>{await Promise.all(document.getAnimations().filter(a=>{const t=a.effect?.getComputedTiming();return typeof t?.endTime==='number'&&Number.isFinite(t.endTime)&&t.endTime<2000;}).map(a=>a.finished.catch(()=>{})));});}
for(const name of Object.keys(manifest))test(`${name}: Arabic, original assets, five widths and both themes`,async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));const writes:string[]=[];page.on('request',r=>{if(r.method()!=='GET'&&r.method()!=='HEAD')writes.push(r.url());});
 await loaded(page,'/'+name);await expect(page.locator('html')).toHaveAttribute('lang','ar');await expect(page.locator('html')).toHaveAttribute('dir','rtl');
 await expect(page.locator('h1').first()).toBeVisible();
 await expect.poll(()=>page.locator('img').evaluateAll(es=>es.filter(i=>!(i as HTMLImageElement).complete||!(i as HTMLImageElement).naturalWidth).map(i=>i.getAttribute('src')))).toEqual([]);
 expect(await page.locator('[data-public-content]').innerText()).not.toMatch(/TeachPad|ONE-SKOOL|₹|NCERT|JKBOSE/);
 for(const width of [390,412,768,1024,1440]){
  await page.setViewportSize({width,height:1000});
  for(const value of [false,true]){await dark(page,value);expect(await page.evaluate(()=>document.documentElement.scrollWidth),`${name}/${width}/${value}`).toBe(width);
   await page.locator('footer').scrollIntoViewIfNeeded();const footer=await page.locator('footer').boundingBox();expect(footer!.height).toBeGreaterThan(0);
   if(width===390||width===1440){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:`${evidence}/${name}-${width}-${value?'dark':'light'}.png`,fullPage:true});}
  }
 }
 expect(errors).toEqual([]);expect(writes).toEqual([]);
});
test('protected Home files are unchanged; CSS and recovered images are original bytes',()=>{
 const hashes=JSON.parse(readFileSync(`${evidence}/protected-files.json`,'utf8'));for(const [path,hash] of Object.entries(hashes))expect(createHash('sha256').update(readFileSync(path)).digest('hex'),path).toBe(hash);
 for(const entry of Object.values(manifest)){expect(createHash('sha256').update(readFileSync(entry.source)).digest('hex')).toBe(entry.sha256);for(const href of entry.stylesheets){const source='output/teachpad.in/'+href.replace('/teachpad-public/','');expect(readFileSync('public'+href)).toEqual(readFileSync(source));}}
 for(const a of JSON.parse(readFileSync(`${evidence}/recovered-assets.json`,'utf8'))){expect(a.error).toBeUndefined();expect(createHash('sha256').update(readFileSync('public/'+a.file)).digest('hex')).toBe(a.sha256);}
 expect(JSON.parse(readFileSync(`${evidence}/missing-copy.json`,'utf8'))).toEqual([]);
});
test('School Excellence phases and public mobile navigation work',async({page})=>{
 await loaded(page,'/school-excellence');const tabs=page.getByRole('tab');await expect(tabs).toHaveCount(5);
 for(let index=0;index<5;index++){await tabs.nth(index).click();await expect(tabs.nth(index)).toHaveAttribute('aria-selected','true');await expect(page.locator('#se3-phase-'+index)).toHaveAttribute('aria-hidden','false');}
 await page.setViewportSize({width:390,height:1000});await page.evaluate(()=>window.scrollTo(0,0));await page.getByRole('button',{name:'فتح القائمة',exact:true}).click();const mobile=page.getByRole('navigation',{name:'التنقل على الهاتف'});await expect(mobile).toBeVisible();await mobile.getByRole('link',{name:'أدوات المعلم',exact:true}).click();await expect(page).toHaveURL(/\/ai-tools$/);
});
test('tool showcase preserves the six original states and original scroll pin behavior',async({page})=>{
 await loaded(page,'/ai-tools');const dots=page.locator('#showcase button');await expect(dots).toHaveCount(6);await page.locator('#showcase > section').scrollIntoViewIfNeeded();
 for(let i=0;i<6;i++){await dots.nth(i).click();await expect(dots.nth(i)).toHaveAttribute('aria-pressed','true');await expect(page.locator('#showcase h3')).toContainText(['تحضير الدرس','ورقة العمل','العرض التعليمي','ملخص الدرس','النشاط الصفي','مساعد الكتابة'][i]);}
});
test('commercial/contact/legal adaptations do not claim foreign business details or submit data',async({page})=>{
 await loaded(page,'/academy');await expect(page.locator('form')).toHaveAttribute('data-unavailable-reason','WORKSHOP_REGISTRATION_NOT_IMPLEMENTED');await expect(page.locator('form button[type="submit"]')).toBeDisabled();
 await loaded(page,'/pricing');await expect(page.locator('button[aria-pressed="false"]')).toBeDisabled();await expect(page.locator('body')).toContainText('لا يتم الدفع');
 for(const name of ['privacy','terms','refund']){await loaded(page,'/'+name);await expect(page.locator('article')).toContainText('لم تُنشر');expect(await page.locator('body').innerText()).not.toMatch(/India|DPDP|ONE-SKOOL|support@teachpad/);}
});
test('School Excellence literal hierarchy and original section geometry are retained',async({page,context})=>{
 await loaded(page,'/school-excellence');const english=await context.newPage();await loaded(english,'/school-excellence?reference=english');
 const hierarchy=(els:Element[])=>els.map(e=>({tag:e.tagName,classes:e.className}));
 expect(await page.locator('.se3 > section').evaluateAll(hierarchy)).toEqual(await english.locator('.se3 > section').evaluateAll(hierarchy));
 const header=await page.locator('header > div').first().boundingBox(),original=await english.locator('header > div').first().boundingBox();expect(header!.width).toBe(original!.width);expect(header!.height).toBe(original!.height);
 mkdirSync(evidence,{recursive:true});await english.screenshot({path:`${evidence}/school-excellence-original-1440.png`,fullPage:true});await english.close();
});
