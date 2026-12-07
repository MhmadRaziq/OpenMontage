import { test,expect } from '@playwright/test';
test('recent work wraps mixed Arabic/English titles without overlap and keeps actions usable',async({page},info)=>{
 const outside:string[]=[];
 await page.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(!['127.0.0.1','localhost'].includes(u.hostname)||/\/api\/(generate|grounding\/generate)$/.test(u.pathname)){outside.push(u.pathname);return route.abort();}
  return route.continue();
 });
 await page.request.post('/api/local/session',{headers:{Origin:'http://127.0.0.1:5261'},data:{}});
 const docs=await (await page.request.get('/api/grounding/artifacts')).json();
 docs[0].title='ورقة عمل — Human Evaluation — تقييم المهام وحساب متوسط الدرجات وعرض النتائج للمعلم';
 docs[1].title='اختبار — Human Evaluation';
 docs[2].title='تحضير درس — HumanEvaluationPlatformEvaluationResults — ربط نموذج التقييم بالتعليقات والنتائج';
 for(const doc of docs.slice(0,3)){doc.scope.lessonLabels=['أساسيات البرمجة في بناء برنامج 1'];doc.scope.subjectLabel='تطبيقات الهواتف الذكية';}
 await page.route('**/api/grounding/artifacts',r=>r.fulfill({json:docs}));
 await page.goto('/app');await expect(page.locator('.tp-recent .resource-row')).toHaveCount(3);await page.evaluate(()=>document.fonts.ready);
 const rows=page.locator('.tp-recent .resource-row');
 for(const row of await rows.all()){
  const result=await row.evaluate(el=>{
   const rect=(s:string)=>{const e=el.querySelector(s)!;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
   return {row:{y:el.getBoundingClientRect().y,bottom:el.getBoundingClientRect().bottom},title:rect('.resource-open strong'),metadata:rect('.resource-open small'),icon:rect('.resource-icon'),date:rect('.resource-date'),star:rect('.star'),menu:rect('.row-menu summary'),direction:getComputedStyle(el).direction,height:getComputedStyle(el).height};
  });
  expect(result.direction).toBe('rtl');
  expect(result.metadata.y).toBeGreaterThanOrEqual(result.title.bottom-1);
  if(page.viewportSize()!.width<=1023){
   expect(result.row.bottom).toBeGreaterThanOrEqual(result.metadata.bottom);
   expect(result.star.width).toBeGreaterThanOrEqual(44);expect(result.star.height).toBeGreaterThanOrEqual(44);
   expect(result.menu.width).toBeGreaterThanOrEqual(44);expect(result.menu.height).toBeGreaterThanOrEqual(44);
  }
  if(page.viewportSize()!.width<=600){
   expect(result.star.y).toBeGreaterThanOrEqual(result.metadata.bottom);
   expect(result.date.y).toBeGreaterThanOrEqual(result.metadata.bottom);
   expect(result.menu.y).toBeGreaterThanOrEqual(result.metadata.bottom);
   expect(result.icon.x).toBeGreaterThan(result.title.right);
  }else if(page.viewportSize()!.width===1440){expect(result.height).toBe('60px');}
  await row.locator('.row-menu summary').click();await expect(row.locator('.row-menu')).toHaveAttribute('open','');await row.locator('.row-menu').press('Escape');
 }
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.locator('.tp-recent').screenshot({path:`test-results/recent-responsive/${info.project.name}.png`,animations:'disabled'});
 await rows.first().locator('.resource-open').click();await expect(page.locator('.document-editing-workspace')).toBeVisible();
 expect(outside).toEqual([]);
});
