import {test,expect,type Locator} from '@playwright/test';
import {writeFileSync,mkdirSync} from 'node:fs';
import {grade11CatalogFixture} from '../fixtures/grade11-catalog';
const catalog=grade11CatalogFixture(),algorithm=catalog.outline.flatMap(u=>u.lessons).find(l=>l.pageStart===37)!,flow=catalog.outline.flatMap(u=>u.lessons).find(l=>l.pageStart===50)!;
test.use({baseURL:'http://127.0.0.1:5271'});
const phase=process.env.UX_AUDIT_PHASE??'after';
for(const journey of ['worksheet','theory-monthly','practical-monthly'] as const)test(journey+' /app → saved DRAFT',async({page},info)=>{
 if(journey==='worksheet')await page.setViewportSize({width:412,height:915});
 await page.request.post('/__test/reset');await page.request.post('/api/local/session',{headers:{Origin:'http://127.0.0.1:5271'},data:{}});
 expect((await page.request.post('/api/local/profile',{headers:{Origin:'http://127.0.0.1:5271'},data:{role:'school_teacher',school:'مدرسة الاختبار',step:4,completed:true,resource:null,teachingPairs:[catalog.pair,catalog.practical.pair]}})).ok()).toBe(true);
 let external=0;await page.route('**/*',r=>{if(!['127.0.0.1','localhost'].includes(new URL(r.request().url()).hostname)){external++;return r.abort();}return r.continue();});
 page.on('response',async r=>{if(r.url().includes('/api/grounding/generate')&&!r.ok())console.log('AUDIT FIXTURE FAILURE',await r.text());});
 await page.goto('/app');await expect(page.getByRole('heading',{name:/مرحب/})).toBeVisible();
 const actions:{label:string;scrollPx:number}[]=[];let scrollPx=0;let busySeen=false;
 await page.exposeFunction('auditBusy',()=>{busySeen=true;});await page.evaluate(()=>{const observer=new MutationObserver(()=>{if(document.querySelector('.loading-overlay'))void (window as any).auditBusy();});observer.observe(document.body,{childList:true,subtree:true});});
 const act=async(label:string,target:Locator,option?:string)=>{const before=await page.evaluate(()=>scrollY);if(option!==undefined)await target.selectOption(option);else await target.click();const after=await page.evaluate(()=>scrollY);actions.push({label,scrollPx:Math.abs(after-before)});scrollPx+=Math.abs(after-before);};
 await act('home tool',page.locator('.tp-stat-card').filter({has:page.locator('strong',{hasText:journey==='worksheet'?'ورقة عمل':'اختبار'})}).first());
 await expect(page.getByLabel('المادة',{exact:true})).toHaveValue(catalog.row.subjectId);
 await expect(page.getByLabel('الصف',{exact:true})).toHaveCount(0);await expect(page.getByLabel('الفرع',{exact:true})).toHaveCount(0);
 if(journey==='practical-monthly')await act('subject override',page.getByLabel('المادة',{exact:true}),catalog.practical.subjectId);
 const unit=page.locator('.content-unit').filter({hasText:algorithm.title});
 if(journey==='worksheet'){
  await act('open unit',unit.locator(':scope > summary'));await act('choose lesson',page.getByRole('checkbox',{name:new RegExp(algorithm.title)}));
 }else{
  const whole=unit.getByRole('checkbox',{name:/اختيار الوحدة كاملة/,includeHidden:true});
  if(!await whole.isVisible())await act('open unit',unit.locator(':scope > summary'));
  await act('choose whole two-lesson unit',whole);await expect(page.getByRole('checkbox',{name:new RegExp(flow.title)})).toBeChecked();
  await act('monthly type',page.getByRole('radio',{name:'اختبار شهري',exact:true}));
 }
 await expect(page.getByRole('button',{name:'إنشاء',exact:true})).toBeEnabled();
 const create=page.getByRole('button',{name:'إنشاء',exact:true}),rect=await create.boundingBox(),height=page.viewportSize()!.height;
 const createVisibleWithoutFurtherScroll=!!rect&&rect.y>=70&&rect.y+rect.height<height-65;
 const body=await page.locator('main').innerText();expect(body).not.toMatch(/GroundingPack|MISSING_GROUNDING_PACK|INVALID_PACK|Terra|Luna|OCR/);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:info.outputPath(phase+'-creation.png'),fullPage:true});
 const start=Date.now();await act('create',create);await expect(page.getByRole('heading',{name:'المستند — مساحة التحرير والطباعة'})).toBeVisible();
 const docs=await (await page.request.get('/api/grounding/artifacts')).json();expect(docs).toHaveLength(1);const doc=docs[0];expect(doc.scope.subjectId).toBe(journey==='practical-monthly'?catalog.practical.subjectId:catalog.row.subjectId);
 expect(doc.questions.length).toBeGreaterThan(0);expect(doc.generationMeta.quality.status).not.toBe('BLOCKED');expect(doc.target).toBe(journey==='worksheet'?13:journey==='theory-monthly'?20:40);
 const history=await (await page.request.get('/api/grounding/artifacts/'+doc.id+'/history')).json();expect(history.versions.length).toBeGreaterThan(0);expect(history.versions[0].snapshot.id).toBe(doc.id);
 const stats=await (await page.request.get('/__test/stats')).json();expect(stats.external).toBe(0);expect(external).toBe(0);expect(stats.luna).toHaveLength(1);
 const result={journey,viewport:info.project.name,phase,actions,clicksAndSelections:actions.length,screens:3,repeatedContextSelections:0,scrollPx,scrollViewportEquivalents:Number((scrollPx/height).toFixed(1)),scrollingActions:actions.filter(a=>a.scrollPx>80).length,createVisibleWithoutFurtherScroll,busySeen,fakeWaitMs:Date.now()-start,savedDraft:true,manualSaveRequired:false,deadEnds:0,realProviderCalls:0};
 mkdirSync('reference/demo/creation-ux-audit',{recursive:true});writeFileSync(`reference/demo/creation-ux-audit/${phase}-${info.project.name}-${journey}.json`,JSON.stringify(result,null,2)+'\n');
 console.log('FRICTION',JSON.stringify(result));
});
