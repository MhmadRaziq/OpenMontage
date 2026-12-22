import { expect, type Page, type TestInfo } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
export async function prepareFidelity(page: Page) {
  const blocked: string[]=[]; const fatal: string[]=[];
  page.on('pageerror',e=>fatal.push(e.message));
  await page.route('**/*',async route=>{
    const request=route.request(); const url=new URL(request.url());
    if (url.protocol === 'blob:' && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url.origin)) return route.continue();
    // Allow Supabase storage for book cover images (app assets)
    if (url.hostname.includes('supabase.co') && url.pathname.includes('/books/')) return route.continue();
    if (!['127.0.0.1','localhost'].includes(url.hostname) || /\/api\/(?:generate|grounding\/generate|assessment.*generate)/.test(url.pathname)) {
      blocked.push(url.origin+url.pathname); return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  await page.addInitScript(()=>{
    localStorage.clear(); sessionStorage.clear();
    localStorage.setItem('teacher-auth-fixture',JSON.stringify({id:'fixture-existing',email:'teacher@example.test',name:'أحمد',avatar:'',provider:'google',setup:{role:'school_teacher',school:'',step:4,completed:true,resource:null,teachingPairs:['g7/math','g8/science']}}));
    const epoch=Date.UTC(2026,11,2,10); const RealDate=Date;
    class FixedDate extends RealDate { constructor(...args: [] | [string | number]) { super(args.length ? args[0]! : epoch); } static now(){ return epoch; } }
    window.Date=FixedDate as DateConstructor;
  });
  return {blocked,fatal};
}
export async function probe(page: Page, selectors: Record<string,string>) {
  const results: Record<string,unknown>={};
  for(const [name,selector] of Object.entries(selectors)) {
    const element=page.locator(selector).first();
    if (!await element.count()) {results[name]={status:'UNKNOWN',reason:'selector absent'};continue;}
    results[name]=await element.evaluate(el=>{
      const r=el.getBoundingClientRect(),s=getComputedStyle(el);
      return {rect:{x:r.x,y:r.y,width:r.width,height:r.height},style:Object.fromEntries(['padding','margin','gap','font-size','font-family','font-weight','line-height','letter-spacing','border-radius','border-width','background','color','box-shadow','opacity','transform','transition-duration','transition-timing-function','animation-duration'].map(k=>[k,s.getPropertyValue(k)]))};
    });
  }
  return results;
}
export async function capture(page: Page, info: TestInfo, screen: string, state='default') {
  await page.evaluate(()=>document.fonts.ready); await page.waitForTimeout(800);
  const expected=info.project.use.viewport!;
  const viewport=await page.evaluate(()=>({innerWidth,innerHeight,clientWidth:document.documentElement.clientWidth,clientHeight:document.documentElement.clientHeight,visualWidth:visualViewport?.width,visualHeight:visualViewport?.height,visualScale:visualViewport?.scale,dpr:devicePixelRatio}));
  expect(viewport.innerWidth).toBe(expected.width); expect(viewport.innerHeight).toBe(expected.height);
  expect(viewport.dpr).toBe(1);expect(viewport.visualScale).toBe(1);
  expect(viewport.clientWidth).toBeLessThanOrEqual(expected.width);expect(viewport.clientHeight).toBeLessThanOrEqual(expected.height);
  expect(Math.abs((viewport.visualWidth??0)-expected.width)).toBeLessThanOrEqual(1);
  expect(Math.abs((viewport.visualHeight??0)-expected.height)).toBeLessThanOrEqual(1);
  const band=expected.width<=412?'mobile':expected.width<=1024?'tablet':'desktop';
  const dir=join('reference/teachpad/comparison',screen,'production',info.project.name); await mkdir(dir,{recursive:true});
  const name=`${screen}-production-${expected.width}x${expected.height}-${state}`;
  const geometry=await probe(page,{header:'.tp-header',rail:'.tp-rail',main:'main.workspace',home:'.tp-home',greeting:'.tp-greeting',stats:'.tp-stat-card',ask:'.tp-ask-bar',mobileNav:'.mobile-bottom-nav',toolsHeader:'.reveal-card',toolsGrid:'.grid.gap-3',toolCard:'.group\\/card',toolIcon:'.shrink-0.flex',toolTitle:'.min-w-0 h2',toolDescription:'.min-w-0 p',booksHeading:'.shelf-heading',booksTitle:'.shelf-heading h1',booksSearch:'.shelf-controls input',booksFilters:'.shelf-filter-row',booksSelected:'.shelf-chips button[aria-pressed="true"]',booksGrid:'.library-grid',bookCard:'.library-card',bookCover:'.library-card .library-cover',bookTitle:'.shelf-card-caption strong',bookMetadata:'.shelf-card-caption small'});
  const health=await page.evaluate(()=>({dir:document.documentElement.dir,overflow:document.documentElement.scrollWidth>innerWidth,scrollWidth:document.documentElement.scrollWidth}));
  await writeFile(join(dir,name+'.json'),JSON.stringify({project:info.project.name,band,state,viewport,health,geometry,screenshotMotion:'animations disabled for raster stability; motion measured separately'},null,2));
  await page.screenshot({path:join(dir,name+'.png'),fullPage:true,animations:'disabled'});
  expect(health.dir).toBe('rtl');expect(health.overflow).toBe(false);
}
