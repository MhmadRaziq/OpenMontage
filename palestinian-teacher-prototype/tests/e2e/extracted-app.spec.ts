import {test,expect,type Page} from "@playwright/test";
import {readFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import postcss from "postcss";
import {getBooksForTeacher} from "../../server/curriculum/teacher-access";
const evidence="reference/teachpad/app-port";
const account={id:"fixture-existing",email:"teacher@example.test",name:"أحمد",avatar:"",provider:"google",setup:{role:"school_teacher",school:"",step:4,completed:true,resource:null,teachingPairs:["g7/math","g8/science"]}};
async function login(page:Page){await page.addInitScript(account=>localStorage.setItem("teacher-auth-fixture",JSON.stringify(account)),account);}
async function app(page:Page){await login(page);await page.goto("/app");await page.locator("[data-extracted-app]").waitFor();await page.evaluate(()=>document.fonts.ready);}
async function theme(page:Page,dark:boolean){const button=page.locator('[data-extracted-app] [data-theme-toggle]:visible').first();if(await button.getAttribute("aria-checked")!==String(dark))await button.click();await expect(page.locator('html')).toHaveAttribute('data-theme',dark?'dark':'light');}
async function settle(page:Page){await page.evaluate(async()=>{await Promise.all(document.getAnimations().filter(a=>{const t=a.effect?.getComputedTiming();return typeof t?.endTime==='number'&&Number.isFinite(t.endTime)&&t.endTime<2000;}).map(a=>a.finished.catch(()=>{})));window.scrollTo(0,0);});}

test("billing benefits use full row width and preserve their original checkmark icons",async({page})=>{
 await page.goto('/app?view=billing');
 await page.getByRole('button',{name:'المتابعة بالحساب المحلي'}).click();
 await expect(page).toHaveURL(/\/app\?view=billing/);
 await page.locator('[data-plan-id]').first().waitFor();
 for(const width of [390,1440]){
  await page.setViewportSize({width,height:1000});
  for(const mode of [false,true]){
   await theme(page,mode);await settle(page);
   const rows=page.locator('[data-plan-id] li');await expect(rows).toHaveCount(10);
   for(const row of await rows.all()){
    await expect(row.locator(':scope > span > svg.lucide-check')).toHaveCount(1);
    const measured=await row.evaluate(e=>{const icon=e.querySelector(':scope > span')!,t=[...e.childNodes].find(n=>n.nodeType===Node.TEXT_NODE&&n.textContent?.trim());if(!t)throw Error('MISSING_BENEFIT_TEXT_NODE');const range=document.createRange();range.selectNode(t);const bounds=range.getBoundingClientRect();return {textWidth:bounds.width,rowWidth:e.getBoundingClientRect().width,iconWidth:icon.getBoundingClientRect().width,iconText:icon.textContent};});
    expect(measured.iconText).toBe('');expect(measured.iconWidth).toBe(20);expect(measured.textWidth).toBeGreaterThan(40);expect(measured.rowWidth).toBeGreaterThan(200);
   }
  }
 }
});

test("direct section URLs resolve their own source layouts at every supported width",async({page})=>{
 await login(page);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const routes=[['resources','recent'],['saved','saved'],['account','settings'],['billing','billing'],['workshops','workshops']];
 for(const width of [390,412,768,1024,1440]){
  await page.setViewportSize({width,height:1000});
  for(const dark of [false,true])for(const [view,source] of routes){
   await page.goto(`/app?view=${view}`);
   await expect(page.locator('main[data-workspace-page]')).toHaveAttribute('data-workspace-page',view);
   await theme(page,dark);
   const frame=page.locator(`[data-source-section="${source}"]`).first();await expect(frame).toBeVisible();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth),`${view}/${width}/${dark}`).toBe(width);
   if(width===1440){await page.waitForTimeout(600);await page.screenshot({path:`${evidence}/${source}-${width}-${dark?'dark':'light'}.png`,fullPage:true});}
  }
 }
 expect(errors).toEqual([]);
});

test("section sources are genuine TeachPad captures and added CSS declarations are unchanged",()=>{
 const manifest=JSON.parse(readFileSync(`${evidence}/section-source-manifest.json`,'utf8'));
 for(const entry of Object.values(manifest.sections) as {origin:string;source:string;sha256:string}[]){
  expect(entry.origin).toBe('teachpad.in');expect(entry.source).toMatch(/capture-runs\/source-/);
  expect(createHash('sha256').update(readFileSync(entry.source)).digest('hex')).toBe(entry.sha256);
 }
 const cssManifest=JSON.parse(readFileSync(`${evidence}/section-css-manifest.json`,'utf8'));
 const originalDeclarations=new Set<string>();
 for(const entry of cssManifest){const css=readFileSync(entry.source,'utf8');expect(createHash('sha256').update(css).digest('hex')).toBe(entry.sha256);postcss.parse(css).walkDecls(d=>{originalDeclarations.add(`${d.prop}:${d.value}${d.important?'!important':''}`);});}
 postcss.parse(readFileSync('src/features/extracted-app/sections-original.css','utf8')).walkDecls(d=>{expect(originalDeclarations.has(`${d.prop}:${d.value}${d.important?'!important':''}`)).toBe(true);});
});

test("settings retains real account dialogs and marks missing integrations explicitly",async({page})=>{
 await login(page);await page.goto('/app?view=account');
 await page.locator('[data-settings-card="0"]').click();await expect(page.getByRole('dialog')).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(page.locator('[data-settings-card="1"]')).toHaveAttribute('data-unavailable-reason','CAPABILITY_NOT_IMPLEMENTED');
 await expect(page.locator('[data-settings-card="3"]')).toHaveAttribute('aria-disabled','true');
 await page.locator('[data-settings-card="5"]').click();await expect(page.locator('[data-source-section="billing"]').first()).toBeVisible();
});

test("captured display settings controls theme, sidebar and original sound preference",async({page})=>{
 await login(page);await page.goto('/app?view=account');await page.locator('[data-settings-card="4"]').click();
 await expect(page.getByRole('button',{name:'العودة للإعدادات'})).toBeVisible();
 await page.getByRole('radio',{name:/داكن/}).check();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await expect(page.getByRole('radio',{name:/داكن/}).locator('..')).toHaveAttribute('data-selected','true');
 await page.getByRole('button',{name:'قائمة موسّعة',exact:true}).click();await page.mouse.move(0,0);
 await expect.poll(()=>page.locator('[data-extracted-rail]').evaluate(e=>Math.round(e.getBoundingClientRect().width))).toBe(280);
 await page.getByRole('button',{name:'قائمة عائمة',exact:true}).click();await page.mouse.move(0,0);
 await expect.poll(()=>page.locator('[data-extracted-rail]').evaluate(e=>Math.round(e.getBoundingClientRect().width))).toBe(72);
 const sound=page.getByRole('switch',{name:'أصوات الواجهة'});await sound.click();await expect(sound).toHaveAttribute('aria-checked','false');await sound.click();await expect(sound).toHaveAttribute('aria-checked','true');
 for(const width of [390,412,768,1024,1440])for(const dark of [false,true]){
  await page.setViewportSize({width,height:1000});await theme(page,dark);await settle(page);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await page.screenshot({path:`${evidence}/appearance-${width}-${dark?'dark':'light'}.png`,fullPage:true});
 }
 await page.getByRole('button',{name:'العودة للإعدادات'}).click();await expect(page.locator('[data-settings-card]')).toHaveCount(6);
});

test("unsupported tool URLs retain captured form layouts without enabling generation",async({page})=>{
 await login(page);const providers:string[]=[];page.on('request',r=>{if(/\/api\/generate|openai\.com/.test(r.url()))providers.push(r.url());});
 for(const width of [390,412,768,1024,1440])for(const dark of [false,true])for(const tool of ['presentation','notes','activity','writing']){
  await page.setViewportSize({width,height:1000});await page.goto(`/app/create/${tool}`);
  await expect(page.locator('main[data-workspace-page]')).toHaveAttribute('data-workspace-page','future');await theme(page,dark);
  if(tool==='writing'){await expect(page.locator('[data-unavailable-reason="TOOL_NOT_IMPLEMENTED"]')).toBeVisible();for(const action of await page.locator('[data-tool-action="generate"]').all())await expect(action).toBeDisabled();expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);continue;}
  const frame=page.locator(`[data-source-section="tool-${tool}"]`);await expect(frame).toBeVisible();
  await expect(frame.getByRole('status')).toContainText('غير متاح حاليًا');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  const next=frame.locator('[data-tool-action="step_next"]');
  await expect(next).toBeDisabled();
  for(const action of await frame.locator('[data-tool-action="generate"]').all())await expect(action).toBeDisabled();
  expect(await frame.innerText()).not.toMatch(/Generate textbook|Class \/ Grade|Parent Communication/);
  await expect.poll(()=>frame.locator('img').evaluateAll(imgs=>imgs.filter(i=>!(i as HTMLImageElement).complete||!(i as HTMLImageElement).naturalWidth).map(i=>i.getAttribute('src')))).toEqual([]);
  if(width===1440&&tool!=='writing'){
   const copy=await frame.getByRole('heading',{level:1}).locator('..').boundingBox(),art=await frame.locator('[data-flow-art]').boundingBox();
   expect(art!.x+art!.width).toBeLessThanOrEqual(copy!.x);
  }
  if(width===1440){await settle(page);await page.screenshot({path:`${evidence}/${tool}-preview-${width}-${dark?'dark':'light'}.png`,fullPage:true});}
 }
 expect(providers).toEqual([]);
});

test("preview tool routes clear the collapsed rail without reflowing on expansion",async({page})=>{
 await login(page);
 for(const tool of ['presentation','notes','activity','writing']){
  await page.setViewportSize({width:1440,height:1000});await page.goto(`/app/create/${tool}`);
  const main=page.locator('main[data-workspace-page="future"]'),flow=page.locator(`[data-source-section="tool-${tool}"]`),rail=page.locator('[data-extracted-rail]');
  await expect(flow).toBeVisible();await page.mouse.move(0,0);
  await expect.poll(()=>rail.evaluate(e=>Math.round(e.getBoundingClientRect().width))).toBe(72);
  await expect(main).toHaveCSS('padding-inline-start','100px');
  const railBefore=await rail.boundingBox(),flowBefore=await flow.boundingBox();
  expect(flowBefore!.x+flowBefore!.width).toBeLessThanOrEqual(railBefore!.x-12);
  await page.mouse.move(railBefore!.x+railBefore!.width/2,railBefore!.y+railBefore!.height/2);
  await expect.poll(()=>rail.evaluate(e=>Math.round(e.getBoundingClientRect().width))).toBe(280);
  const flowAfter=await flow.boundingBox();
  expect([flowAfter!.x,flowAfter!.y,flowAfter!.width,flowAfter!.height].map(Math.round)).toEqual([flowBefore!.x,flowBefore!.y,flowBefore!.width,flowBefore!.height].map(Math.round));
 }
 await page.setViewportSize({width:390,height:844});await page.goto('/app/create/writing');
 await expect(page.locator('[data-source-section="tool-writing"]')).toBeVisible();
 await expect(page.locator('[data-extracted-rail]')).toBeHidden();
 await expect(page.locator('main[data-workspace-page="future"]')).toHaveCSS('padding-inline-start','16px');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
});

test("landing is unchanged and extracted CSS declarations remain exact",async()=>{
 const locks=JSON.parse(readFileSync(`${evidence}/landing-lock.json`,"utf8"));
 for(const [path,hash] of Object.entries(locks))expect(createHash("sha256").update(readFileSync(path)).digest("hex"),path).toBe(hash);
 const manifest=JSON.parse(readFileSync(`${evidence}/css-manifest.json`,"utf8")) as {source:string;sha256:string}[];
 const declarations:string[]=[];
 for(const entry of manifest){
  const css=readFileSync(entry.source,"utf8");expect(createHash("sha256").update(css).digest("hex")).toBe(entry.sha256);
  postcss.parse(css).walkDecls(d=>{declarations.push(`${d.prop}:${d.value}${d.important?'!important':''}`);});
 }
 const scoped:string[]=[];postcss.parse(readFileSync('src/features/extracted-app/original-scoped.css','utf8')).walkDecls(d=>{scoped.push(`${d.prop}:${d.value}${d.important?'!important':''}`);});
 expect(scoped).toEqual(declarations);
});

test("source dashboard and tools work in Arabic at all widths in both themes",async({page})=>{
 const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
 const providers:string[]=[];page.on('request',r=>{if(/api\.openai|generativelanguage|anthropic|\/api\/generate/.test(r.url()))providers.push(r.url());});
 await app(page);mkdirSync(evidence,{recursive:true});
 for(const width of [390,412,768,1440]){
  await page.setViewportSize({width,height:1000});
  for(const dark of [false,true]){
   await theme(page,dark);
   await page.getByRole('link',{name:'الرئيسية',exact:true}).filter({visible:true}).first().click();
   await expect(page.getByRole('heading',{name:'مرحباً أحمد'})).toBeVisible();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
   expect(await page.locator('html').evaluate(e=>getComputedStyle(e).fontSize)).toBe('16px');
   await expect(page.locator('[data-extracted-app]')).toHaveAttribute('dir','rtl');
   await page.screenshot({path:`${evidence}/dashboard-${width}-${dark?'dark':'light'}.png`,fullPage:true});
   await page.getByRole('link',{name:'أدوات الإنشاء',exact:true}).filter({visible:true}).first().click();
   await expect(page.getByRole('heading',{name:/أداة الإنشاء.*التي تحتاجها/})).toBeVisible();
   await expect(page.locator('[data-tool]')).toHaveCount(7);
   expect(await page.locator('[data-tool]').evaluateAll(elements=>elements.map(e=>e.getAttribute('data-tool')))).toEqual(['worksheet','exam','lesson_plan','notes','activity','writing','presentation']);
   expect(await page.locator('[data-tool="monthly"]').count()).toBe(0);
   const accents={
    worksheet:['#047857','#6EE7B7'],exam:['#7C3AED','#C4B5FD'],lesson_plan:['#1D4ED8','#93C5FD'],
    notes:['#BE185D','#F9A8D4'],activity:['#0E7490','#67E8F9'],writing:['#B45309','#FCD34D'],presentation:['#C2410C','#FDBA74'],
   };
   for(const [id,[light,darkInk]] of Object.entries(accents)){
    const tool=page.locator(`[data-tool="${id}"]`),card=tool.locator(':scope > div').first();
    const ink=dark?darkInk:light;
    const rgb=[1,3,5].map(index=>parseInt(ink.slice(index,index+2),16)).join(', ');
    await expect(tool).toHaveCSS('--tool-accent',light);
    await expect(card.locator(':scope > div:nth-child(2)')).toHaveCSS('color',`rgb(${rgb})`);
    await expect(card).toHaveCSS('background-image',/linear-gradient/);
   }
   const borderColors=await page.locator('[data-tool]').evaluateAll(elements=>elements.map(e=>getComputedStyle(e.firstElementChild!).borderTopColor));
   expect(new Set(borderColors).size).toBe(7);
   if(width===1440){
    const firstRow=await page.locator('[data-tool]').evaluateAll(elements=>elements.slice(0,2).map(e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y};}));
    expect(firstRow[0]!.y).toBe(firstRow[1]!.y);
    expect(firstRow[0]!.x).toBeGreaterThan(firstRow[1]!.x);
   }
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
   const card=page.locator('[data-tool="worksheet"] > div').first();
   await expect(card).toHaveCSS('border-radius','18px');
   if(width===1440){await expect(card).toHaveCSS('min-height','126px');}
   await page.screenshot({path:`${evidence}/tools-${width}-${dark?'dark':'light'}.png`,fullPage:true});
  }
 }
 expect(errors).toEqual([]);expect(providers).toEqual([]);
});

test("original captured motion and sound preference are active",async({page})=>{
 await page.emulateMedia({reducedMotion:"no-preference"});await app(page);
 await expect.poll(()=>page.locator('.gemini-aura-layer').first().evaluate(e=>e.getAnimations().map(a=>a.effect?.getTiming().duration))).toContain(44000);
 await page.setViewportSize({width:1440,height:1000});
 const rail=page.locator('[data-extracted-rail]');await rail.hover();await expect.poll(()=>rail.evaluate(e=>Math.round(e.getBoundingClientRect().width))).toBe(280);
 await expect(rail.locator('.rail-label-visible').first()).toBeVisible();
 await page.getByRole('button',{name:'قائمة الملف الشخصي'}).filter({visible:true}).first().click();
 const sound=page.getByRole('switch',{name:'أصوات الواجهة'});await expect(sound).toBeVisible();
 await sound.click();await expect(sound).toHaveAttribute('aria-checked','false');
 expect(await page.evaluate(()=>localStorage.getItem('teachpad.sounds'))).toBe('off');
 await sound.click();await expect(sound).toHaveAttribute('aria-checked','true');
 expect(await page.evaluate(()=>localStorage.getItem('teachpad.sounds'))).toBe('on');
 await page.keyboard.press('Escape');
});

test("login uses original frame and preserves Google fixture authentication",async({page})=>{
 await page.goto('/login');
 await expect(page.locator('[data-extracted-login]')).toBeVisible();
 await expect(page.getByRole('heading',{name:'مرحبا بك',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'المتابعة باستخدام Google'})).toBeEnabled();
 for(const width of [390,1440]){
  await page.setViewportSize({width,height:1000});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await page.screenshot({path:`${evidence}/login-${width}.png`,fullPage:true});
 }
 await page.getByRole('button',{name:'المتابعة باستخدام Google'}).click();
 await expect(page).toHaveURL(/\/onboarding$/);
 await expect(page.getByRole('heading',{name:'ما الصف الذي تدرسه؟'})).toBeVisible();
});

test("source links preserve real creation and assistant preview behavior",async({page})=>{
 await app(page);
 await page.goto('/app?view=tools');
 await expect(page.getByRole('heading',{name:/أداة الإنشاء.*التي تحتاجها/})).toBeVisible();
 await page.locator('[data-tool="worksheet"]').click();
 await expect(page.getByRole("heading",{name:"إنشاء ورقة عمل",exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(1440);
 await page.goto('/app?view=assistant');
 await expect(page.locator('[data-extracted-assistant]')).toBeVisible();
 await expect(page.getByRole('heading',{name:'كيف أستطيع مساعدتك في الدرس؟'})).toBeVisible();
 await page.getByRole('button',{name:/فسّر تغيّر ظل الشجرة/}).click();
 await expect(page.getByRole('textbox',{name:'سؤالك'})).toHaveValue('اشرح لماذا يتغيّر ظل شجرة في ساحة المدرسة خلال النهار.');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(1440);
});

test("computed card colors, gradients, shadows and geometry match the original capture in both themes",async({page,context})=>{
 await app(page);await page.mouse.move(0,0);
 const source=await context.newPage();
 const sheets=JSON.parse(readFileSync('reference/teachpad/live/dashboard/stylesheets/index.json','utf8')) as {file:string|null;sourceURL:string}[];
 const files=new Map(sheets.filter(s=>s.file).map(s=>[new URL(s.sourceURL).pathname,`reference/teachpad/live/dashboard/stylesheets/${s.file}`]));
 await source.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.hostname==='teachpad-reference.test'&&url.pathname==='/')return route.fulfill({contentType:'text/html',body:readFileSync('reference/teachpad/live/dashboard/page.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')});
  const file=files.get(url.pathname);if(file)return route.fulfill({contentType:'text/css',body:readFileSync(file,'utf8')});
  return route.abort();
 });
 await source.setViewportSize({width:1440,height:1000});await source.goto('https://teachpad-reference.test/');
 const styles=(target:Page)=>target.locator('.dashboard-stat-card').evaluateAll(elements=>elements.map(element=>{
  const css=getComputedStyle(element),box=element.getBoundingClientRect();
  return {width:box.width,height:box.height,background:css.backgroundColor,gradient:css.backgroundImage,border:css.borderColor,radius:css.borderRadius,shadow:css.boxShadow,padding:css.padding,gap:css.gap};
 }));
 for(const dark of [false,true]){
  await theme(page,dark);
  await source.evaluate(dark=>{document.documentElement.classList.toggle('dark',dark);document.documentElement.dataset.theme=dark?'dark':'light';},dark);
  await source.locator('.dashboard-stat-card').evaluateAll(async elements=>{await Promise.all(elements.flatMap(element=>element.getAnimations()).map(animation=>animation.finished.catch(()=>{})));});
  await expect.poll(()=>styles(page)).toEqual(await styles(source));
 }
 await source.close();
});

test("mock worksheet generation still opens the canonical editor",async({page})=>{
 await app(page);
 await page.getByRole('link',{name:'ورقة عمل',exact:true}).click();
 await expect(page.getByRole('heading',{name:'إنشاء ورقة عمل',exact:true})).toBeVisible();
 const flow=page.locator('[data-source-section="tool-worksheet"]');
 await flow.getByRole('button',{name:'جمع الأعداد النسبية',exact:true}).click();
 await flow.locator('[data-tool-action="step_next"]').click();
 const create=flow.locator('[data-tool-action="generate"]');await expect(create).toBeEnabled();await create.click();
 await expect(page.locator('.source-document-workspace .context-title')).toBeVisible();
 await expect(page.getByRole('button',{name:'حفظ كمسودة',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'اعتماد نهائي',exact:true})).toBeVisible();
 await page.emulateMedia({media:'print'});
 await expect(page.locator('[data-extracted-rail]')).toBeHidden();
 await expect(page.locator('[data-extracted-app] > nav')).toBeHidden();
 await page.emulateMedia({media:'screen'});
});

test("email code login preserves the captured input geometry and existing OTP contract",async({page})=>{
 await page.goto('/login');const email=page.getByRole('textbox',{name:'البريد الإلكتروني',exact:true});
 await expect(email).toBeVisible();
 expect(await email.locator('..').evaluate(e=>Math.round(e.getBoundingClientRect().height))).toBe(52);
 await email.fill('new@example.test');await page.getByRole('button',{name:'أرسل رمز الدخول'}).click();
 await expect(page.getByRole('status')).toContainText('أرسلنا رمز الدخول');
 const code=page.getByRole('textbox',{name:'رمز الدخول',exact:true});await code.fill('١٢٣٤٥٦');await expect(code).toHaveValue('123456');
 await page.getByRole('button',{name:'تأكيد',exact:true}).click();await expect(page).toHaveURL(/\/onboarding$/);
});

test("expanded menu matches source transparency and reserves space without moving icons",async({page})=>{
 await app(page);
 for(const width of [1024,1440]){
  await page.setViewportSize({width,height:1000});
  for(const dark of [false,true]){
   await page.mouse.move(0,0);await theme(page,dark);await page.mouse.move(0,0);
   const rail=page.locator('[data-extracted-rail]');
   await expect.poll(()=>rail.evaluate(e=>Math.round(e.getBoundingClientRect().width))).toBe(72);
   const glyph=rail.locator('a > svg').first();const collapsed=await glyph.boundingBox();
   expect(collapsed).not.toBeNull();
   await rail.hover();await expect.poll(()=>rail.evaluate(e=>Math.round(e.getBoundingClientRect().width))).toBe(280);
   await expect(rail).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
   await expect(rail).toHaveCSS('border-top-width','0px');
   const expanded=await glyph.boundingBox();expect(Math.abs(expanded!.x-collapsed!.x)).toBeLessThan(.1);
   expect(await page.locator('[data-extracted-app] > main > .app-content').first().evaluate(e=>getComputedStyle(e).paddingRight)).toBe('304px');
   const content=await page.locator('.dashboard-stats').boundingBox();const menu=await rail.boundingBox();
   expect(content!.x+content!.width).toBeLessThanOrEqual(menu!.x);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
   await page.screenshot({path:`${evidence}/menu-expanded-${width}-${dark?'dark':'light'}.png`});
   await page.mouse.move(0,0);await expect.poll(()=>rail.evaluate(e=>Math.round(e.getBoundingClientRect().width))).toBe(72);
  }
 }
});

test("every app outlet clears the expanded rail and assistant history never covers content",async({page})=>{
 await login(page);
 for(const view of ['books','resources','saved','account','assistant']){
  for(const width of [390,412,768,1024,1440]){
   await page.setViewportSize({width,height:1000});
   await page.goto(view==='books'?'/app/books':`/app?view=${view}`);
   await page.locator('[data-extracted-app]').waitFor();await page.evaluate(()=>document.fonts.ready);
   for(const dark of [false,true]){
    await theme(page,dark);await page.mouse.move(0,0);
    const rail=page.locator('[data-extracted-rail]');
    for(const expanded of width>=1024?[false,true]:[false]){
     if(expanded)await rail.hover();else await page.mouse.move(0,0);
     if(width>=1024)await expect.poll(()=>rail.evaluate(e=>Math.round(e.getBoundingClientRect().width))).toBe(expanded?280:72);
     expect(await page.evaluate(()=>document.documentElement.scrollWidth),`${view}/${width}/${dark}/${expanded}`).toBe(width);
     if(view==='assistant'){
      const chat=await page.locator('[data-extracted-assistant] .chat-pane').boundingBox();
      const history=page.locator('[data-extracted-assistant] aside.rail');
      const composer=await page.locator('[data-extracted-assistant] .ask').boundingBox();
      expect(composer!.x).toBeGreaterThanOrEqual(chat!.x-1);expect(composer!.x+composer!.width).toBeLessThanOrEqual(chat!.x+chat!.width+1);
      expect(composer!.y+composer!.height).toBeLessThanOrEqual(1001);
      if(width>=1024){const h=await history.boundingBox();expect(h!.x+h!.width).toBeLessThanOrEqual(chat!.x);}
     }
     if(width>=1024){
      const menu=await rail.boundingBox();
      const right=await page.locator('main.workspace').evaluate(e=>{
       const child=e.querySelector('[data-extracted-assistant] .col')??e.querySelector('[data-source-section] header')??e.firstElementChild!;
       return child.getBoundingClientRect().right;
      });
      expect(right,`${view} content clears menu`).toBeLessThanOrEqual(menu!.x+1);
     }
    }
    if(width===1440||width===390)await page.screenshot({path:`${evidence}/outlet-${view}-${width}-${dark?'dark':'light'}.png`});
   }
  }
  if(view==='assistant'){
   const toggle=page.locator('[data-elif-action="history_toggle"]');await toggle.click();
   await expect(page.locator('[data-extracted-assistant] .pane')).toHaveAttribute('data-rail','closed');
   await expect(page.locator('[data-extracted-assistant] aside.rail')).toBeHidden();await toggle.click();
   await expect(page.locator('[data-extracted-assistant] aside.rail')).toBeVisible();
  }
 }
});


test("production book-library layout clears the menu in both themes",async({page})=>{
 await login(page);
 // Exercise BooksLibrary rather than the demo shelf; all catalog/image traffic stays mocked.
 const shelf=getBooksForTeacher(JSON.parse(readFileSync('curriculum-final/TEACHER-LIBRARY-TREE.json','utf8')),['g8/science']);
 await page.route('**/src/data/current-curriculum.ts*',route=>route.fulfill({contentType:'application/javascript',body:'export const curriculumFixtureMode=false;'}));
 await page.route('**/api/curriculum/my-books',route=>route.fulfill({json:shelf}));
 await page.route('**/api/curriculum/books/**',route=>route.fulfill({status:404,body:''}));
 for(const width of [390,412,768,1024,1440]){
  await page.setViewportSize({width,height:1000});await page.goto('/app/books');
  await expect(page.locator('.library-card')).toHaveCount(2);
  for(const dark of [false,true]){
   await theme(page,dark);await page.mouse.move(0,0);
   if(width>=1024){
    const rail=page.locator('[data-extracted-rail]');await rail.hover();
    await expect.poll(()=>rail.evaluate(e=>Math.round(e.getBoundingClientRect().width))).toBe(280);
    const library=await page.locator('[data-source-section="books"] header').boundingBox(),menu=await rail.boundingBox();
    expect(library!.x+library!.width).toBeLessThanOrEqual(menu!.x);
   }
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
   await page.screenshot({path:`${evidence}/books-library-${width}-${dark?'dark':'light'}.png`});
  }
 }
});

test("assistant matches source composer sizing and has working local navigation and history controls",async({page})=>{
 await login(page);
 for(const width of [390,412,768,1024,1440]){
  await page.setViewportSize({width,height:1000});await page.goto('/app?view=assistant');
  await expect(page.locator('[data-extracted-assistant]')).toBeVisible();await page.evaluate(()=>document.fonts.ready);
  await expect(page.locator('.page-footnote')).toHaveCount(0);
  if(width>=1024)await expect(page.locator('[data-extracted-app] [data-theme-toggle]:visible')).toHaveCount(1);
  for(const dark of [false,true]){
   await theme(page,dark);await page.mouse.move(0,0);
   const input=page.getByRole('textbox',{name:'سؤالك'});
   await expect(input).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
   expect((await input.boundingBox())!.height).toBeLessThanOrEqual(48);
   expect((await page.locator('[data-extracted-assistant] .ask').boundingBox())!.height).toBeLessThanOrEqual(88);
   expect(await page.evaluate(()=>document.documentElement.scrollHeight)).toBe(1000);
   if(width<1024){
    await page.getByRole('button',{name:'آخر المحادثات',exact:true}).click();
    await expect(page.getByRole('dialog',{name:'آخر المحادثات'})).toBeVisible();
    await page.getByRole('dialog').getByRole('button',{name:'إغلاق المحادثات'}).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
   }
   await input.fill('شرح الدرس');await input.press('Enter');
   await expect(page.locator('#assistant-preview-status')).toContainText('المحادثة الذكية غير متاحة');
   expect(await page.evaluate(()=>document.documentElement.scrollHeight)).toBe(1000);
   await page.getByRole('link',{name:'محادثة جديدة',exact:true}).click();await expect(input).toHaveValue('');
   await expect(page.getByRole('button',{name:'إرفاق صورة'})).toBeDisabled();
   await page.evaluate(async()=>{await Promise.all(document.getAnimations().filter(animation=>{const timing=animation.effect?.getComputedTiming();return typeof timing?.endTime==="number"&&Number.isFinite(timing.endTime)&&timing.endTime<2000;}).map(animation=>animation.finished.catch(()=>{})));});
   await page.screenshot({path:`${evidence}/assistant-corrected-${width}-${dark?'dark':'light'}.png`});
  }
  const current=page.locator('[data-extracted-rail] a[aria-current="page"]');
  await expect(current).toHaveAttribute('href','/app?view=assistant');
  if(width<1024){await page.getByRole('link',{name:'العودة للرئيسية'}).click();await expect(page.getByRole('heading',{name:'مرحباً أحمد'})).toBeVisible();}
 }
});

test("tool identities retain source glyphs and distinguish creation from preview",async({page})=>{
 await app(page);await page.goto('/app?view=tools');
 const ids=['worksheet','exam','lesson_plan','notes','activity','writing','presentation'];
 await expect(page.locator('[data-tool]')).toHaveCount(7);
 expect(await page.locator('[data-tool]').evaluateAll(elements=>elements.map(e=>e.getAttribute('data-tool')))).toEqual(ids);
 for(const id of ['presentation','notes','activity']){
  await page.goto('/app?view=tools');const tool=page.locator(`[data-tool="${id}"]`);await expect(tool).toHaveAttribute('aria-disabled','false');await expect(tool).toHaveAttribute('data-tool-capability','PREVIEW');await tool.click();
  await expect(page).toHaveURL(new RegExp('/app/create/'+id));await expect(page.locator(`[data-source-section="tool-${id}"]`)).toBeVisible();
 }
 await page.goto('/app?view=tools');const writing=page.locator('[data-tool="writing"]');await expect(writing).toHaveAttribute('data-tool-capability','PREVIEW');await expect(writing).toHaveAttribute('data-unavailable-reason','TOOL_NOT_IMPLEMENTED');await writing.click();await expect(page).toHaveURL(/\/app\/create\/writing/);await expect(page.locator('[data-source-section="tool-writing"]')).toBeVisible();await expect(page.locator('[data-unavailable-reason="TOOL_NOT_IMPLEMENTED"]')).toBeVisible();for(const action of await page.locator('[data-tool-action="generate"]').all())await expect(action).toBeDisabled();
 await page.goto('/app?view=tools');
 await expect(page.locator('[data-tool-icon="exam"]')).toHaveClass(/lucide-clipboard-check/);
 await expect(page.locator('[data-tool="monthly"]')).toHaveCount(0);
 for(const id of ['lesson_plan','worksheet','exam']){await page.goto('/app?view=tools');const tool=page.locator(`[data-tool="${id}"]`);await expect(tool).toHaveAttribute('aria-disabled','false');await tool.click();await expect(page.getByRole('heading',{name:id==='lesson_plan'?'إنشاء تحضير درس':id==='worksheet'?'إنشاء ورقة عمل':'إنشاء اختبار',exact:true})).toBeVisible();}
});

test("selected book cards keep cover, title and metadata horizontal in RTL",async({page})=>{
 await app(page);
 for(const width of [1440,768,390]){
  await page.setViewportSize({width,height:1000});
  await page.goto('/app/create/worksheet');
  const flow=page.locator('[data-source-section="tool-worksheet"]');
  await expect(flow).toBeVisible();
  const card=flow.locator('[data-tool-action="book_select"]').first();
  await expect(card).toBeVisible();
  const layout=await card.evaluate(element=>{
   const [cover,text,badge]=Array.from(element.children) as HTMLElement[];
   const coverStyle=getComputedStyle(cover!),textStyle=getComputedStyle(text!),rowStyle=getComputedStyle(element);
   const title=text!.querySelector('h4') as HTMLElement,metadata=text!.querySelector('p') as HTMLElement;
   const titleText=title.textContent?.trim()??'',directText=Array.from(element.childNodes).filter(node=>node.nodeType===Node.TEXT_NODE).map(node=>node.textContent?.trim()).filter(Boolean).join('');
   title.textContent='عنوان طويل لكتاب العلوم المدرسي '.repeat(5);
   const range=document.createRange();range.selectNodeContents(title);
   const lines=new Set(Array.from(range.getClientRects()).map(rect=>Math.round(rect.top)));
   const coverBox=cover!.getBoundingClientRect(),textBox=text!.getBoundingClientRect(),badgeBox=badge!.getBoundingClientRect();
   return {display:rowStyle.display,direction:rowStyle.direction,writingMode:rowStyle.writingMode,wordBreak:getComputedStyle(title).wordBreak,overflowWrap:getComputedStyle(title).overflowWrap,whiteSpace:getComputedStyle(title).whiteSpace,coverFlexShrink:coverStyle.flexShrink,coverHeight:coverBox.height,textMinWidth:textStyle.minWidth,textFlex:textStyle.flex,titleText,directText,titleWidth:title.clientWidth,titleScrollWidth:title.scrollWidth,lineCount:lines.size,metadata:metadata.textContent,coverOnRight:coverBox.left>textBox.left,badgeOnLeft:badgeBox.right<textBox.left};
  });
  expect(layout.display).toBe('flex');
  expect(layout.direction).toBe('rtl');
  expect(layout.writingMode).toBe('horizontal-tb');
  expect(layout.wordBreak).toBe('normal');
  expect(layout.overflowWrap).toBe('break-word');
  expect(layout.whiteSpace).toBe('normal');
  expect(layout.coverFlexShrink).toBe('0');
  expect(layout.coverHeight).toBe(width<640?56:64);
  expect(layout.textMinWidth).toBe('0px');
  expect(layout.textFlex).toContain('1');
  expect(layout.titleText).toBeTruthy();
  expect(layout.directText).toBe('');
  expect(layout.titleScrollWidth).toBeLessThanOrEqual(layout.titleWidth);
  expect(layout.lineCount).toBeGreaterThan(1);
  expect(layout.metadata).toBeTruthy();
  expect(layout.coverOnRight).toBe(true);
  expect(layout.badgeOnLeft).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
 }
});

test("tool cards preserve captured geometry while using the new order and accents",async({page,context})=>{
 await app(page);await page.goto('/app?view=tools');await page.mouse.move(0,0);
 await expect(page.locator('[data-tool]')).toHaveCount(7);
 const source=await context.newPage();const base='reference/teachpad/live/ai-tools/';
 const sheets=JSON.parse(readFileSync(base+'stylesheets/index.json','utf8')) as {file:string|null;sourceURL:string}[];
 const files=new Map(sheets.filter(s=>s.file&&s.sourceURL).map(s=>[new URL(s.sourceURL).pathname,base+'stylesheets/'+s.file]));
 await source.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.hostname==='teachpad-reference.test'&&url.pathname==='/')return route.fulfill({contentType:'text/html',body:readFileSync(base+'page.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')});
  const file=files.get(url.pathname);return file?route.fulfill({contentType:'text/css',body:readFileSync(file,'utf8')}):route.abort();
 });
 await source.setViewportSize({width:1440,height:1000});await source.goto('https://teachpad-reference.test/');
 const sourceCards=source.locator('a[data-tool-action="tool_open"] > div');
 await expect(sourceCards).toHaveCount(6);
 const glyph=(anchor:Element)=>Array.from(anchor.querySelector('svg')!.children).map(shape=>({tag:shape.tagName,geometry:Array.from(shape.attributes).filter(a=>['d','points','x','y','x1','x2','y1','y2','width','height','rx','ry','cx','cy','r'].includes(a.name)).map(a=>[a.name,a.value]).sort()}));
 const sourceGlyphs=await source.locator('a[data-tool-action="tool_open"]').evaluateAll(anchors=>anchors.map(anchor=>Array.from(anchor.querySelector('svg')!.children).map(shape=>({tag:shape.tagName,geometry:Array.from(shape.attributes).filter(a=>['d','points','x','y','x1','x2','y1','y2','width','height','rx','ry','cx','cy','r'].includes(a.name)).map(a=>[a.name,a.value]).sort()}))));
 for(const [id,index] of Object.entries({lesson_plan:0,worksheet:1,presentation:2,notes:3,activity:4,writing:5}))expect(await page.locator(`[data-tool="${id}"]`).evaluate(glyph)).toEqual(sourceGlyphs[index]);
 const values=(elements:Element[])=>elements.map(e=>{const c=getComputedStyle(e),r=e.getBoundingClientRect();return {width:r.width,height:r.height,radius:c.borderRadius,shadow:c.boxShadow,padding:c.padding,gap:c.gap};});
 for(const dark of [false,true]){
  await theme(page,dark);await page.mouse.move(0,0);
  await source.evaluate(d=>{document.documentElement.classList.toggle('dark',d);document.documentElement.dataset.theme=d?'dark':'light';},dark);
  for(const target of [page,source])await target.evaluate(async()=>{await Promise.all(document.getAnimations().filter(a=>{const t=a.effect?.getComputedTiming();return typeof t?.endTime==='number'&&Number.isFinite(t.endTime)&&t.endTime<2000;}).map(a=>a.finished.catch(()=>{})));});
  const sourceGeometry=await sourceCards.first().evaluateAll(values);
  for(const id of ['worksheet','exam','lesson_plan','notes','activity','writing','presentation'])expect(await page.locator(`[data-tool="${id}"] > div`).first().evaluateAll(values)).toEqual(sourceGeometry);
  await expect(page.locator('[data-tool="worksheet"] > div').first()).toHaveCSS('background-image',/linear-gradient/);
  await page.screenshot({path:`${evidence}/tools-matching-theme-${dark?'dark':'light'}.png`,fullPage:true});
 }
 await source.close();
});

test('source books flow uses real PDF identities, contains failed covers, and closes the source reader',async({page})=>{
 await login(page);
 const shelf=getBooksForTeacher(JSON.parse(readFileSync('curriculum-final/TEACHER-LIBRARY-TREE.json','utf8')),['g8/science']);
 await page.route('**/src/data/current-curriculum.ts*',route=>route.fulfill({contentType:'application/javascript',body:'export const curriculumFixtureMode=false;'}));
 await page.route('**/api/curriculum/my-books',route=>route.fulfill({json:shelf}));
 const details={pageCount:12,units:[{id:'owned-unit',title:'الوحدة الأولى',lessons:[{id:'owned-lesson-a',title:'الدرس الأول',page:3,endPage:5,groundingReady:true},{id:'owned-lesson-b',title:'الدرس الثاني',page:6,endPage:12,groundingReady:false}]}]};
 const pages:string[]=[],errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/curriculum/books/**',route=>{
  const url=new URL(route.request().url());
  if(url.pathname.endsWith('/details'))return route.fulfill({json:details});
  if(url.pathname.endsWith('/cover'))return route.fulfill({status:404,body:''});
  if(url.pathname.endsWith('/page')){pages.push(url.searchParams.get('number')!);return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="840"><rect width="600" height="840" fill="white"/><text x="30" y="50">PDF fixture</text></svg>'});}
  return route.fulfill({status:404,body:''});
 });
 for(const width of [390,412,768,1440])for(const dark of [false,true]){
  await page.setViewportSize({width,height:1000});await page.goto('/app/books');await page.evaluate(()=>sessionStorage.clear());await theme(page,dark);
  const card=page.locator('.library-card').first();await card.scrollIntoViewIfNeeded();
  await expect(card.locator('[data-preview-state="unavailable"]')).toBeVisible();
  await expect(card.getByText('الغلاف غير متوفر')).toBeVisible();
  await expect(page.getByText('books available 10',{exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'المنهاج الفلسطيني',exact:true})).toHaveCount(1);
  const preview=await card.locator('.library-book-preview').boundingBox();
  const placeholder=await card.locator('.library-book-preview-state').boundingBox();
  expect(placeholder!.y).toBeGreaterThanOrEqual(preview!.y);expect(placeholder!.y+placeholder!.height).toBeLessThanOrEqual(preview!.y+preview!.height+1);
  await card.click();await expect(page.locator('.source-book-details')).toBeVisible();
  await page.getByRole('button',{name:/الدرس الأول/}).click();
  await expect(page.getByRole('link',{name:/تحضير درس/}).last()).toBeVisible();
  await expect(page.locator('[data-unavailable-reason="UNSUPPORTED_TOOL"]')).toHaveCount(2);
  await page.getByRole('button',{name:'قراءة الدرس في الكتاب'}).click();
  const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible();
  await expect(dialog.getByAltText('صفحة الكتاب 3',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'الصفحة التالية',exact:true}).click();
  await expect(dialog.getByAltText('صفحة الكتاب 4',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
  await page.getByRole('button',{name:'فتح الكتاب',exact:true}).click();
  await expect(page.getByAltText('صفحة الكتاب 1',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'إغلاق قارئ الكتاب'}).click();
 }
 expect(pages).toContain('3');expect(pages).toContain('4');expect(errors).toEqual([]);
});

test('literal worksheet steps keep selected lessons and editable question counters',async({page})=>{
 await login(page);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 for(const width of [390,412,768,1440]){
  await page.setViewportSize({width,height:1000});await page.goto('/app/create/worksheet');
  const flow=page.locator('[data-source-section="tool-worksheet"]');await expect(flow).toBeVisible();
  const grades=flow.locator('[data-tool-action="class_select"]');await grades.first().click();
  await flow.locator('[data-tool-action="subject_select"]').first().click();
  await expect(flow.getByRole('group',{name:'الكتاب',exact:true}).locator('[data-tool-action="book_select"][aria-pressed="true"]')).toHaveCount(1);
  const units=flow.getByRole('group',{name:'الدروس والوحدات',exact:true}).getByRole('group');
  await expect(units.nth(1)).toBeVisible();
  const selectedLessons=[units.first(),units.nth(1)].map(unit=>unit.locator('[data-tool-action="chapters_toggle"]').first());
  for(const lesson of selectedLessons){
   await lesson.click();
   await expect(lesson).toHaveAttribute('aria-pressed','true');
  }
  const selectedIds=await Promise.all(selectedLessons.map(lesson=>lesson.getAttribute('data-choice-id')));
  await flow.locator('[data-tool-action="step_next"]').click();
  const count=flow.locator('input[data-question-choice="mcq"][data-count-field="count"]');
  const before=Number(await count.inputValue());await flow.locator('button[data-tool-action="count_increase"][data-question-choice="mcq"][data-count-field="count"]').click();await expect(count).toHaveValue(String(before+1));
  await flow.locator('[data-tool-action="question_type_toggle"][data-tool-choice="true_false"]').click();
  await expect(flow.locator('[data-tool-action="question_type_toggle"][data-tool-choice="true_false"]')).toHaveAttribute('aria-pressed','false');
  await flow.locator('[data-tool-action="step_back"]').click();
  expect(await flow.locator('[data-tool-action="chapters_toggle"][aria-pressed="true"]').evaluateAll(lessons=>lessons.map(lesson=>lesson.getAttribute('data-choice-id')))).toEqual(selectedIds);
  await expect(flow.locator('[data-worksheet-selection]')).toContainText('درسان محددان');
  await flow.locator('[data-tool-action="chapters_clear"]').click();
  await expect(flow.locator('[data-tool-action="chapters_toggle"][aria-pressed="true"]')).toHaveCount(0);
  await expect(flow.locator('[data-worksheet-selection]')).toHaveCount(0);
  await expect(flow.locator('[data-tool-action="step_next"]')).toBeDisabled();
  for(const dark of [false,true]){await theme(page,dark);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);}
 }
 expect(errors).toEqual([]);
});

test('creation routes animate content left with the expanded rail',async({page})=>{
 await login(page);await page.addInitScript(()=>localStorage.removeItem('musanid-sidebar-style'));await page.emulateMedia({reducedMotion:'reduce'});
 for(const route of ['/app/create/lesson-plan','/app/create/worksheet','/app/create/exam','/app/create/presentation','/app/create/notes','/app/create/activity','/app/create/writing']){
  for(const width of [1440,390]){
   await page.setViewportSize({width,height:1000});await page.goto(route);
   const main=page.locator('main.workspace.wizard-page');await expect(main).toBeVisible();
   const content=page.locator('.app-content').first();const rail=page.locator('[data-extracted-rail]');
   const mainBox=await main.boundingBox();expect(mainBox).not.toBeNull();
   if(width===1440){
    await expect(rail).toBeVisible();expect(await rail.evaluate(el=>el.getBoundingClientRect().width)).toBe(72);
    expect(await content.evaluate(el=>getComputedStyle(el).paddingRight)).toBe('96px');
    expect(await main.evaluate(el=>getComputedStyle(el).paddingRight)).toBe('96px');
    const collapsedRailBox=await rail.boundingBox();expect(collapsedRailBox!.x+collapsedRailBox!.width).toBe(width-12);
    const child=main.locator(':scope > *:visible').first();await expect(child).toBeVisible();
    const childBox=await child.boundingBox();expect(childBox).not.toBeNull();
    expect(childBox!.x+childBox!.width).toBeLessThanOrEqual(collapsedRailBox!.x-8);
    const before={main:mainBox!,child:childBox!};
    await rail.hover();await expect.poll(()=>rail.evaluate(el=>el.getBoundingClientRect().width)).toBe(280);
    await expect.poll(()=>content.evaluate(el=>getComputedStyle(el).paddingRight)).toBe('304px');
    await expect.poll(()=>main.evaluate(el=>getComputedStyle(el).paddingRight)).toBe('304px');
    const afterMain=await main.boundingBox(),afterChild=await child.boundingBox(),expandedRailBox=await rail.boundingBox();
    expect(expandedRailBox!.x+expandedRailBox!.width).toBe(width-12);
    expect(afterMain).not.toBeNull();expect(afterChild).not.toBeNull();
    expect(afterChild!.x+afterChild!.width).toBeLessThan(before.child.x+before.child.width);
    expect(afterChild!.x+afterChild!.width).toBeLessThanOrEqual(expandedRailBox!.x-8);
   }else{
    await expect(rail).toBeHidden();
    expect(await content.evaluate(el=>getComputedStyle(el).paddingRight)).toBe('24px');
   }
   expect(await page.evaluate(()=>document.documentElement.scrollWidth),`${route} at ${width}px`).toBe(width);
  }
 }
});

test('dashboard rail expansion keeps its content clearance animation',async({page})=>{
 await login(page);await page.addInitScript(()=>localStorage.removeItem('musanid-sidebar-style'));await page.emulateMedia({reducedMotion:'no-preference'});
 await page.setViewportSize({width:1440,height:1000});await page.goto('/app');
 const content=page.locator('.app-content').first(),main=page.locator('main[data-workspace-page="home"]'),rail=page.locator('[data-extracted-rail]');
 await expect(main).toBeVisible();await expect(rail).toBeVisible();
 expect(await rail.evaluate(el=>el.getBoundingClientRect().width)).toBe(72);
 expect(await content.evaluate(el=>getComputedStyle(el).paddingRight)).toBe('96px');
 expect(await main.evaluate(el=>getComputedStyle(el).paddingRight)).toBe('96px');
 expect(await content.evaluate(el=>getComputedStyle(el).transitionProperty.split(',').map(value=>value.trim()))).toContain('padding-right');
 const dashboardContent=main.locator(':scope > *:visible').first(),before=await dashboardContent.boundingBox();await rail.hover();
 await expect.poll(()=>rail.evaluate(el=>el.getBoundingClientRect().width)).toBe(280);
 await expect.poll(()=>content.evaluate(el=>getComputedStyle(el).paddingRight)).toBe('304px');
 await expect.poll(()=>main.evaluate(el=>getComputedStyle(el).paddingRight)).toBe('304px');
 const after=await dashboardContent.boundingBox();expect(after).not.toBeNull();expect(after!.width).toBeLessThan(before!.width);
 const expandedRail=await rail.boundingBox();expect(after!.x+after!.width).toBeLessThanOrEqual(expandedRail!.x);
});

test('worksheet selection and configuration steps work with navigation expanded',async({page})=>{
 await login(page);await page.addInitScript(()=>localStorage.setItem('musanid-sidebar-style','expanded'));await page.setViewportSize({width:1440,height:1000});await page.goto('/app/create/worksheet');
 const flow=page.locator('[data-source-section="tool-worksheet"]'),rail=page.locator('[data-extracted-rail]');
 await expect(flow).toBeVisible();await expect.poll(()=>rail.evaluate(el=>el.getBoundingClientRect().width)).toBe(280);
 await flow.locator('[data-tool-action="class_select"]').first().click();
 await flow.locator('[data-tool-action="subject_select"]').first().click();
 await flow.locator('[data-tool-action="chapters_toggle"]').first().click();
 await flow.locator('[data-tool-action="step_next"]').click();
 await expect(flow.locator('input[data-question-choice="mcq"][data-count-field="count"]')).toBeVisible();
});

test('preview-only tool steps navigate without enabling generation',async({page})=>{
 await login(page);
 const generationRequests:string[]=[];
 page.on('request',request=>{
  if(/\/api\/(?:grounding\/)?generate(?:[/?]|$)/.test(request.url()))generationRequests.push(request.url());
 });
 const shelf=getBooksForTeacher(JSON.parse(readFileSync('curriculum-final/TEACHER-LIBRARY-TREE.json','utf8')),['g8/science']);
 for(const book of Object.values(shelf.tree.books)){
  book.units=[{id:'presentation-unit',title:'وحدة الاختبار',review:'HUMAN_REVIEWED',lessons:[
   {id:'presentation-lesson',title:'الدرس الأول',review:'HUMAN_REVIEWED',hasSource:true},
  ]}];
 }
 await page.route('**/api/curriculum/my-books',route=>route.fulfill({json:shelf}));
 for(const tool of ['presentation','notes','activity'] as const){
  await page.setViewportSize({width:1440,height:1000});
  await page.goto(`/app/create/${tool}`);
  const flow=page.locator(`[data-source-section="tool-${tool}"]`);await expect(flow).toBeVisible();
  const next=flow.locator('[data-tool-action="step_next"]').first();
  await expect(next).toBeDisabled();
  for(const action of ['class_select','subject_select','book_select','chapter_select']){
   const choice=flow.locator(`[data-tool-action="${action}"]`).first();
   if(await choice.getAttribute('aria-pressed')!=='true')await choice.click();
  }
  await expect(flow.locator('[data-tool-action="book_select"] img')).toHaveCount(0);
  await flow.locator('[data-tool-action="topic_suggestion"]').click();
  const topicLabel={presentation:'موضوع العرض',notes:'موضوع الملخص',activity:'موضوع النشاط'}[tool];
  const topic=flow.getByRole('textbox',{name:topicLabel});
  await expect(topic).toHaveValue('الدرس الأول');
  await topic.fill('موضوع اختياري');
  await expect(next).toBeEnabled();
  await next.click();
  const configAction=tool==='presentation'?'slide_count_change':tool==='notes'?'note_style_change':'activity_type_change';
  await expect(flow.locator(`[data-tool-action="${configAction}"]`).first()).toBeVisible();
  if(tool==='presentation'){
   const slides=flow.locator('[data-tool-action="slide_count_change"][data-tool-position="6"]');
   const language=flow.getByRole('button',{name:'الإنجليزية',exact:true});
   const instructions=flow.getByRole('textbox',{name:'تعليمات العرض'});
   const images=flow.locator('[data-tool-choice="include_images"]');
   await slides.click();
   await language.click();
   await images.press('Space');
   await instructions.fill('استخدم مثالًا من الدرس.');
   await next.click();
   await expect(flow.locator('[aria-current="step"]')).toHaveAttribute('data-tool-step','3');
   const theme=flow.locator('[data-tool-action="theme_change"][data-tool-choice="maths"]');
   await theme.click();
   await expect(theme).toHaveAttribute('aria-pressed','true');
   await expect(flow.locator('[data-tool-action="generate"]')).toBeDisabled();
   await expect(flow.getByRole('heading',{name:'إنشاء العروض غير متاح حاليًا'})).toBeVisible();
   await page.setViewportSize({width:390,height:844});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
   await flow.locator('[data-tool-action="step_back"]').click();
   await expect(slides).toHaveAttribute('aria-pressed','true');
   await expect(language).toHaveAttribute('aria-pressed','true');
   await expect(images).toHaveAttribute('aria-checked','false');
   await expect(instructions).toHaveValue('استخدم مثالًا من الدرس.');
   await flow.locator('[data-tool-action="step_back"]').click();
   await expect(flow.getByRole('textbox',{name:'موضوع العرض'})).toHaveValue('موضوع اختياري');
  }else if(tool==='notes'){
   const style=flow.locator('[data-tool-action="note_style_change"][data-tool-choice="student_notebook"]');
   const detail=flow.locator('[data-tool-action="detail_level_change"][data-tool-choice="detailed"]');
   const language=flow.getByRole('combobox',{name:'اللغة'});
   const keyTerms=flow.locator('[data-tool-choice="include_key_terms"]');
   const generate=flow.locator('[data-tool-action="generate"]');
   await expect(flow.locator('[aria-current="step"]')).toHaveAttribute('data-tool-step','2');
   await expect(language).toHaveValue('ar');
   await expect(keyTerms).toHaveAttribute('aria-checked','true');
   await style.click();
   await detail.click();
   await language.selectOption('en');
   await keyTerms.press('Space');
   await expect(generate).toBeDisabled();
   await expect(flow.getByRole('heading',{name:'إنشاء الملخصات غير متاح حاليًا'})).toBeVisible();
   await generate.evaluate((button:HTMLButtonElement)=>button.click());
   await expect(page.locator('.tool-generation-state')).toHaveCount(0);
   await page.setViewportSize({width:390,height:844});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
   await flow.locator('[data-tool-action="step_back"]').click();
   await expect(flow.getByRole('textbox',{name:'موضوع الملخص'})).toHaveValue('موضوع اختياري');
   await next.click();
   await expect(style).toHaveAttribute('aria-pressed','true');
   await expect(detail).toHaveAttribute('aria-pressed','true');
   await expect(language).toHaveValue('en');
   await expect(keyTerms).toHaveAttribute('aria-checked','false');
  }else{
   const activityType=flow.locator('[data-tool-choice="hands_on_activity"]');
   const duration=flow.getByRole('button',{name:'15 دقيقة',exact:true});
   const group=flow.locator('[data-tool-choice="pairs"]');
   const language=flow.getByRole('button',{name:'الإنجليزية',exact:true});
   const difficulty=flow.locator('[data-tool-choice="challenging"]');
   const materials=flow.locator('[data-tool-choice="include_materials"]');
   const generate=flow.locator('[data-tool-action="generate"]');
   await expect(flow.locator('[aria-current="step"]')).toHaveAttribute('data-tool-step','2');
   await expect(flow.getByRole('button',{name:'20 دقيقة',exact:true})).toHaveAttribute('aria-pressed','true');
   await activityType.click();
   await duration.click();
   await group.click();
   await language.click();
   await difficulty.click();
   await materials.press('Space');
   await expect(generate).toBeDisabled();
   await expect(flow.getByRole('heading',{name:'إنشاء الأنشطة غير متاح حاليًا'})).toBeVisible();
   await generate.evaluate((button:HTMLButtonElement)=>button.click());
   await expect(page.locator('.tool-generation-state')).toHaveCount(0);
   await page.setViewportSize({width:390,height:844});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
   await flow.locator('[data-tool-action="step_back"]').click();
   await expect(topic).toHaveValue('موضوع اختياري');
   await next.click();
   for(const setting of [activityType,duration,group,language,difficulty]){
    await expect(setting).toHaveAttribute('aria-pressed','true');
   }
   await expect(materials).toHaveAttribute('aria-checked','false');
  }
  for(const generate of await flow.locator('[data-tool-action="generate"]').all())await expect(generate).toBeDisabled();
 }
 await page.goto('/app/create/writing');
 const writing=page.locator('[data-source-section="tool-writing"]');await expect(writing).toBeVisible();
 await writing.locator('[data-tool-action="workflow_select"]').first().click();
 await expect(writing.locator('[data-tool-action="workflow_back"]').first()).toBeVisible();
 await expect(writing.getByRole('status')).toContainText('الإنشاء غير متاح حاليًا');
 for(const generate of await writing.locator('[data-tool-action="generate"]').all())await expect(generate).toBeDisabled();
 expect(generationRequests).toEqual([]);
});

test('shared source choices keep each tool selection mode at desktop and mobile widths',async({page})=>{
 await login(page);
 const shelf=getBooksForTeacher(JSON.parse(readFileSync('curriculum-final/TEACHER-LIBRARY-TREE.json','utf8')),['g8/science']);
 for(const book of Object.values(shelf.tree.books)){
  book.units=[{
   id:'selector-unit',title:'وحدة الاختبار',review:'HUMAN_REVIEWED',
   lessons:['الدرس الأول','الدرس الثاني'].map((title,index)=>({id:`selector-lesson-${index}`,title,review:'HUMAN_REVIEWED',hasSource:true})),
  }];
 }
 await page.route('**/api/curriculum/my-books',route=>route.fulfill({json:shelf}));

 for(const width of [1440,390]){
  await page.setViewportSize({width,height:1000});
  for(const tool of ['lesson-plan','presentation','notes','activity']){
   await page.goto(`/app/create/${tool}`);
   const single=tool==='lesson-plan';
   const grade=page.getByRole('group',{name:'الصف / المسار',exact:true});
   await grade.locator('[data-tool-action="class_select"]').first().click();
   const subject=page.getByRole('group',{name:'المادة',exact:true});
   await subject.locator('[data-tool-action="subject_select"]').first().click();
   const books=page.getByRole('group',{name:'الكتاب',exact:true});
   const book=books.locator('[data-tool-action="book_select"]').first();
   if(await book.getAttribute('aria-pressed')!=='true')await book.click();
   const lessons=page.getByRole('group',{name:'الدروس والوحدات',exact:true});
   const choices=lessons.locator('[data-tool-action="chapter_select"]');
   if(await choices.first().getAttribute('aria-pressed')!=='true')await choices.first().click();
   await expect(choices.first()).toHaveAttribute('aria-pressed','true');
   if(await choices.nth(1).getAttribute('aria-pressed')!=='true')await choices.nth(1).click();
   await expect(choices.nth(1)).toHaveAttribute('aria-pressed','true');
   await expect(choices.first()).toHaveAttribute('aria-pressed',String(!single));
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  }
 }
});

test('lesson plan form keeps its controls and selections at desktop and mobile widths',async({page})=>{
 await login(page);
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:1000});
  await page.goto('/app/create/lesson-plan');
  const flow=page.locator('[data-source-section="tool-lesson_plan"]');
  const next=flow.locator('[data-tool-action="step_next"]');
  await expect(next).toBeDisabled();
  await expect(flow.getByRole('textbox',{name:'موضوع الدرس',exact:true})).toHaveAttribute('readonly','');
  await expect(flow.locator('[data-tool-form-part="required"]').first()).toBeVisible();
  const language=flow.getByRole('combobox',{name:'اللغة',exact:true});
  await language.selectOption('en');
  const duration=flow.locator('[data-tool-action="duration_change"][data-tool-position="60"]');
  const approach=flow.locator('[data-tool-action="teaching_style_change"][data-tool-choice="activity_based"]');
  await duration.click();
  await approach.click();
  await flow.locator('[data-tool-action="chapter_select"]').first().click();
  await expect(next).toBeEnabled();
  await next.click();
  await expect(flow.locator('h1')).toBeFocused();
  await expect(flow.locator('[data-lesson-plan-readiness="ready"]')).toContainText('الخطة جاهزة للإنشاء');
  const objectives=flow.getByRole('textbox',{name:'نواتج التعلم',exact:true});
  await objectives.fill('أن يقارن الطالب بين الأعداد');
  await expect(flow.locator('[data-tool-action="objectives_suggest"]')).toBeDisabled();
  const discussion=flow.locator('[data-tool-action="component_toggle"][data-tool-choice="discussion"]');
  await discussion.focus();
  await discussion.press('Space');
  await expect(discussion).toHaveAttribute('aria-checked','true');
  const actions=flow.locator('[data-tool-form-part="actions"]');
  const generate=actions.locator('[data-tool-action="generate"]');
  await expect(generate).toBeVisible();
  await settle(page);
  const footerBox=(await actions.boundingBox())!,generateBox=(await generate.boundingBox())!;
  expect(generateBox.x).toBeGreaterThanOrEqual(footerBox.x-1);
  expect(generateBox.x+generateBox.width).toBeLessThanOrEqual(footerBox.x+footerBox.width+1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await actions.locator('[data-tool-action="step_back"]').click();
  await expect(language).toHaveValue('en');
  await expect(duration).toHaveAttribute('aria-pressed','true');
  await expect(approach).toHaveAttribute('aria-pressed','true');
  await next.click();
  await expect(objectives).toHaveValue('أن يقارن الطالب بين الأعداد');
  await expect(discussion).toHaveAttribute('aria-checked','true');
 }
});

test('shared generating state gives way to the actual document result',async({page},info)=>{
 await login(page);
 for(const [tool,width,title,lessonAction] of [
  ['worksheet',1440,/جارٍ (قراءة الكتاب المدرسي|التحقق من الدروس المحددة)/,'chapters_toggle'],
  ['worksheet',390,/جارٍ (قراءة الكتاب المدرسي|التحقق من الدروس المحددة)/,'chapters_toggle'],
  ['lesson-plan',390,'جارٍ إعداد خطة الدرس…','chapter_select'],
 ] as const){
  await page.setViewportSize({width,height:width===390?844:1000});
  await page.goto(`/app/create/${tool}`);
  await page.locator('[data-tool-action="class_select"]').first().click();
  await page.locator('[data-tool-action="subject_select"]').first().click();
  await page.locator(`[data-tool-action="${lessonAction}"]`).first().click();
  await page.locator('[data-tool-action="step_next"]').click();
  await page.locator('[data-tool-action="generate"]').click();

  const loader=page.locator('.tool-generation-state');
  await expect(loader.getByRole('heading',{name:title,exact:true})).toBeVisible();
  await expect(loader.locator('.tool-generation-pulse span')).toHaveCount(3);
  await expect(loader.getByRole('progressbar')).toHaveCount(0);
  await expect(loader).not.toContainText(/%|Terra|Luna|OpenAI/i);
  await expect(page.locator('[data-tool-action="generate"]')).toBeHidden();
  if(tool==='worksheet'){
   const main=page.locator('main[data-generation-active]');
   await expect(main.locator(':scope > :visible')).toHaveCount(1);
   await expect(loader).toHaveAttribute('dir','rtl');
   const card=(await loader.boundingBox())!;
   const pulse=(await loader.locator('.tool-generation-pulse').boundingBox())!;
   expect(card.x).toBeGreaterThanOrEqual(0);
   expect(card.x+card.width).toBeLessThanOrEqual(width+1);
   expect(pulse.y+pulse.height).toBeLessThan(page.viewportSize()!.height-72);
   await page.screenshot({path:info.outputPath(`worksheet-generating-${width}.png`),animations:'disabled'});
  }
  await expect(page.locator('main[data-workspace-page="editor"]')).toBeVisible();
  await expect(loader).toHaveCount(0);
 }
});

test('Presentation sample viewer edits locally without enabling generation or export',async({page},info)=>{
 await login(page);
 const requests:string[]=[];
 page.on('request',request=>{
  if(/\/api\/(grounding\/generate|[^?]*(?:export|publish))/.test(request.url()))requests.push(request.url());
 });
 await page.goto('/app/create/presentation');
 const form=page.locator('[data-source-section="tool-presentation"]');
 const open=form.getByRole('button',{name:'معاينة عرض تجريبي'});
 await expect(form.locator('[data-tool-action="step_next"]')).toBeDisabled();
 await form.getByRole('textbox',{name:'موضوع العرض'}).fill('موضوع من الإعدادات');
 await open.click();
 const viewer=page.getByRole('region',{name:'مقارنة الكسور'});
 await expect(viewer).toHaveAttribute('dir','rtl');
 await expect(form).toBeHidden();
 await expect(viewer.getByRole('button',{name:'PDF',exact:true})).toBeDisabled();
 await expect(viewer.getByRole('button',{name:'PowerPoint',exact:true})).toBeDisabled();
 await expect(viewer.getByRole('button',{name:'حفظ',exact:true})).toBeDisabled();
 await page.screenshot({path:info.outputPath('presentation-viewer-1440.png')});

 const navigation=viewer.getByRole('navigation',{name:'شرائح العرض'});
 await expect(navigation.getByRole('button')).toHaveCount(6);
 await viewer.getByRole('button',{name:'الشريحة التالية',exact:true}).click();
 await expect(navigation.getByRole('button',{name:/قراءة الكسر/})).toHaveAttribute('aria-current','true');
 await viewer.getByRole('button',{name:'تعديل الشريحة'}).click();
 await viewer.getByRole('textbox',{name:'عنوان الشريحة'}).fill('عنوان تجريبي معدّل');
 await viewer.getByRole('textbox',{name:'محتوى الشريحة'}).fill('فكرة واحدة في كل سطر.');
 await viewer.getByRole('textbox',{name:'ملاحظات المعلم'}).fill('ناقش الإجابات مع الطلبة.');
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
 await page.screenshot({path:info.outputPath('presentation-editor-390.png'),fullPage:true});
 await viewer.getByRole('button',{name:'إنهاء التحرير'}).click();
 await expect(viewer.getByRole('heading',{name:'عنوان تجريبي معدّل'})).toBeVisible();
 await expect(viewer.getByText('ناقش الإجابات مع الطلبة.')).toBeVisible();

 await viewer.getByRole('button',{name:'مشاركة ونشر'}).click();
 const share=page.getByRole('dialog',{name:'مشاركة العرض ونشره'});
 await expect(share.getByRole('button',{name:'نشر العرض وإنشاء رابط'})).toBeDisabled();
 await page.keyboard.press('Escape');
 await expect(share).toHaveCount(0);

 await viewer.getByRole('button',{name:'عودة إلى الإعدادات'}).click();
 await expect(open).toBeFocused();
 await expect(form.getByRole('textbox',{name:'موضوع العرض'})).toHaveValue('موضوع من الإعدادات');
 await open.click();
 await expect(viewer.getByRole('heading',{name:'عنوان تجريبي معدّل'})).toHaveCount(0);
 expect(requests).toEqual([]);
});

test('Writing Assistant localizes each category and prints only manually entered text',async({page,context},info)=>{
 await login(page);
 await context.grantPermissions(['clipboard-read','clipboard-write']);
 const mutations:string[]=[];
 page.on('request',request=>{
  if(request.method()==='POST'&&/generate|writing|publish|export/.test(request.url()))mutations.push(request.url());
 });
 await page.addInitScript(()=>{
  window.print=()=>{document.documentElement.dataset.writingPrint='called';};
 });
 await page.goto('/app/create/writing');
 const writing=page.locator('[data-source-section="tool-writing"]');
 const titles=['التواصل مع الأهالي','ملاحظات التقارير','التغذية الراجعة للطلبة','الإعلانات والتعليمات','المراسلات الرسمية','الصياغة والتبسيط'];
 for(const title of titles){
  await writing.getByRole('button',{name:new RegExp(title)}).click();
  await expect(writing.getByRole('heading',{name:title,exact:true})).toBeFocused();
  await expect(writing.getByRole('button',{name:'إنشاء النص',exact:true})).toBeDisabled();
  await writing.getByRole('button',{name:'العودة إلى مساعد الكتابة'}).click();
 }
 await writing.getByRole('button',{name:/التواصل مع الأهالي/}).click();
 const language=writing.getByRole('combobox',{name:'اللغة',exact:true});
 await expect(language).toHaveValue('ar');
 await language.selectOption('en');
 await writing.getByRole('textbox',{name:'الغرض',exact:true}).fill('إبلاغ الأهالي بموعد النشاط');
 await writing.getByRole('textbox',{name:'التفاصيل المطلوبة'}).fill('إحضار ورق مربعات.');
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
 await writing.getByRole('button',{name:'فتح المحرر اليدوي'}).click();
 const title=writing.getByRole('textbox',{name:'عنوان المستند'});
 const body=writing.getByRole('textbox',{name:'نص المستند'});
 await expect(title).toHaveValue('');
 await expect(body).toHaveValue('');
 await expect(writing.getByRole('button',{name:'طباعة / حفظ PDF'})).toBeDisabled();
 await title.fill('نشاط الرياضيات');
 await body.fill('يرجى إحضار ورق مربعات للحصة المقبلة.\nشكرًا لتعاونكم.');
 await expect(writing.getByRole('button',{name:'إعادة الصياغة',exact:true})).toBeDisabled();
 await writing.getByRole('button',{name:'نسخ المستند'}).click();
 await expect(writing.getByRole('status')).toHaveText('تم نسخ المستند.');
 expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe('نشاط الرياضيات\n\nيرجى إحضار ورق مربعات للحصة المقبلة.\nشكرًا لتعاونكم.');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
 await writing.getByRole('button',{name:'العودة إلى النموذج'}).click();
 await expect(language).toHaveValue('en');
 await expect(writing.getByRole('textbox',{name:'الغرض',exact:true})).toHaveValue('إبلاغ الأهالي بموعد النشاط');
 await writing.getByRole('button',{name:'فتح المحرر اليدوي'}).click();
 await expect(title).toHaveValue('نشاط الرياضيات');
 await writing.getByRole('button',{name:'طباعة / حفظ PDF'}).click();
 await expect(page.locator('html')).toHaveAttribute('data-writing-print','called');
 await page.emulateMedia({media:'print'});
 await expect(writing.locator('.writing-print-document')).toContainText('شكرًا لتعاونكم.');
 await expect(writing.getByRole('button',{name:'العودة إلى النموذج'})).toBeHidden();
 await page.pdf({path:info.outputPath('manual-writing.pdf'),preferCSSPageSize:true});
 expect(mutations).toEqual([]);
});
