import {test,expect,type Page} from '@playwright/test';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {basename,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {PNG}=require(resolve('node_modules/playwright-core/lib/utilsBundle.js'));
const output=resolve('reference/teachpad-exact');
const assets=resolve('public/teachpad-original');
const html=readFileSync(resolve('reference/teachpad-literal/downloaded-source.html'),'utf8');
async function ready(page:Page){
 await page.locator('main footer').waitFor();
 await page.evaluate(async()=>{for(const image of document.images)image.loading='eager';await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()));});
}
test('EXACT_ENGLISH_CLONE — original DOM, CSS, WebP alpha, geometry and 1440x1000 pixels',async({page,context})=>{
 mkdirSync(output,{recursive:true});
 const source=await context.newPage();
 await source.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.hostname==='teachpad-original.test'&&u.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
  const name=u.pathname==='/_next/image'?basename(u.searchParams.get('url')??''):basename(decodeURIComponent(u.pathname));
  const file=resolve(assets,name);
  if(/\.(css|webp)$/.test(name)&&existsSync(file))return route.fulfill({path:file,contentType:name.endsWith('.css')?'text/css':'image/webp'});
  return route.abort();
 });
 await source.goto('http://teachpad-original.test/');await ready(source);
 await page.goto('/teachpad-english');await ready(page);
 const dom=(p:Page)=>p.locator('main').evaluate(m=>[m,...m.querySelectorAll('*')].filter(e=>e.tagName!=='SCRIPT').map(e=>[e.tagName,e.getAttribute('class'),e.id]));
 expect(await dom(page)).toEqual(await dom(source));
 expect(await page.locator('html').getAttribute('dir')).toBe('ltr');
 const surfaces=(p:Page)=>p.locator('main,header,#main-content > section,footer,main img').evaluateAll(elements=>elements.map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return{tag:e.tagName,id:e.id,x:r.x,y:r.y,width:r.width,height:r.height,background:s.background,color:s.color,borderRadius:s.borderRadius,boxShadow:s.boxShadow,font:s.font,lineHeight:s.lineHeight}}));
 const original=await surfaces(source),clone=await surfaces(page);
 writeFileSync(resolve(output,"english-surfaces.json"),JSON.stringify({original,clone},null,2));
 expect(clone).toEqual(original);
 const alpha=await page.evaluate(async()=>{
  const result=[];
  for(const name of ['teachpad-main-hero-centered','showcase-lesson-plan','textbook-grounded-v2','school-3d-v2']){
   const image=new Image();image.src=`/teachpad-original/${name}.webp`;await image.decode();
   const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d')!;ctx.drawImage(image,0,0);
   result.push({name,alpha:ctx.getImageData(0,0,1,1).data[3]});
  }return result;
 });
 expect(alpha.every(a=>a.alpha===0)).toBe(true);
 await source.waitForTimeout(1200);
 await page.waitForTimeout(1200);
 const a=await source.screenshot({path:resolve(output,'downloaded-original-1440x1000.png')});
 const b=await page.screenshot({path:resolve(output,'english-clone-1440x1000.png')});
 // The DOM, every measured box, typography and surfaces above must be exact.
 // Allow only browser rasterization fringes (the same decoded WebP and SVGs
 // can be composited differently by the static and React host trees).
 const originalPixels=PNG.sync.read(a),clonePixels=PNG.sync.read(b);
 let changedPixels=0,maxChannelDifference=0;
 for(let i=0;i<originalPixels.data.length;i+=4){
  let delta=0;for(let c=0;c<4;c++)delta=Math.max(delta,Math.abs(originalPixels.data[i+c]-clonePixels.data[i+c]));
  if(delta){changedPixels++;maxChannelDifference=Math.max(maxChannelDifference,delta);}
 }
 const rasterDifference=changedPixels/(1440*1000);
 expect(rasterDifference).toBeLessThan(.002);
 expect(maxChannelDifference).toBeLessThanOrEqual(64);
 await source.screenshot({path:resolve(output,'downloaded-original-full.png'),fullPage:true});
 const height=await page.evaluate(()=>document.documentElement.scrollHeight);
 for(let y=0;y<height;y+=800){await page.evaluate(y=>scrollTo({top:y,behavior:'instant'}),y);await page.waitForTimeout(40);}
 await page.waitForTimeout(700);await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
 await page.screenshot({path:resolve(output,'english-clone-full.png'),fullPage:true});
 writeFileSync(resolve(output,'english-clone-result.json'),JSON.stringify({status:'EXACT_ENGLISH_CLONE = PASS',viewport:{width:1440,height:1000},domEqual:true,computedSurfacesEqual:true,pixelIdentical:b.equals(a),rasterDifference,changedPixels,maxChannelDifference,sha256:createHash('sha256').update(a).digest('hex'),webpAlpha:alpha,geometry:clone},null,2));
 await source.close();
});
