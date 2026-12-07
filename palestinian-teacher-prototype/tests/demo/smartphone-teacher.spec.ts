import { test, expect } from '@playwright/test';
const assignment='official-cef204244380dea6d2';
test('default demo is Grade11 annual Smartphone Applications; work, history and memory persist and remain isolated',async({page},info)=>{
 const providerRequests:string[]=[];
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(!['127.0.0.1','localhost'].includes(url.hostname)||/\/api\/(generate|grounding\/generate)/.test(url.pathname)){providerRequests.push(url.origin+url.pathname);return route.abort();}
  return route.continue();
 });
 await page.request.post('/api/local/session',{headers:{Origin:'http://127.0.0.1:5261'},data:{}});
 await page.goto('/app');await expect(page.locator('.tp-home')).toBeVisible();
 await expect(page.getByTestId('demo-curriculum-notice')).toContainText('غير مؤكد');
 await expect(page.locator('.tp-material').filter({hasText:'تطبيقات الهواتف الذكية'})).toBeVisible();
 await expect(page.locator('main')).toContainText('Human Evaluation');
 const documents=await (await page.request.get('/api/grounding/artifacts')).json();
 expect(documents).toHaveLength(5);expect(new Set(documents.map((a:{type:string})=>a.type)).size).toBe(3);
 for(const doc of documents){expect(doc.scope.gradeId).toBe('grade-11');expect(doc.scope.semesterId).toBe('0');}
 const history=await page.request.get(`/api/grounding/artifacts/${documents[0].id}/history`);
 expect((await history.json()).versions).toHaveLength(3);
 const memory=await (await page.request.get('/api/curriculum/preferences')).json();expect(memory.filter((p:{active:boolean})=>p.active).length).toBe(3);
 await page.reload();await expect(page.getByTestId('demo-curriculum-notice')).toBeVisible();
 const details=await page.request.get(`/api/curriculum/books/${assignment}/details`);expect(details.status()).toBe(200);expect((await details.json()).pageCount).toBe(248);
 await page.goto(`/app/books/${assignment}`);await expect(page.locator('main')).toContainText('تطبيقات الهواتف الذكية');
 await expect(page.getByRole('button',{name:'فتح الكتاب',exact:true})).toBeVisible();
 await page.screenshot({path:`test-results/demo/${info.project.name}-book.png`,fullPage:true,animations:'disabled'});
 await page.goto('/app');await expect(page.locator('.tp-home')).toBeVisible();
 await expect(page.getByTestId('demo-curriculum-notice')).toBeVisible();
 await expect(page.locator('#tp-continue-title')).toHaveText('تأهيل تطبيق أندرويد 1');
 await expect(page.locator('.tp-material').filter({hasText:'تطبيقات الهواتف الذكية'})).toBeVisible();
 await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(900);
 await page.screenshot({path:`test-results/demo/${info.project.name}-home.png`,fullPage:true,animations:'disabled'});
 await page.locator('.tp-recent .resource-open').first().click();
 await expect(page.getByRole('heading',{name:'سجل المستند',exact:true})).toBeVisible();
 await expect(page.locator('.history-versions li')).toHaveCount(3);
 await page.screenshot({path:`test-results/demo/${info.project.name}-history.png`,fullPage:true,animations:'disabled'});
 await page.getByRole('button',{name:'إغلاق السجل',exact:true}).click();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.request.post('/api/local/switch',{headers:{Origin:'http://127.0.0.1:5261'},data:{id:'local-teacher-2'}});
 expect((await page.request.get(`/api/grounding/artifacts/${documents[0].id}/history`)).status()).toBe(404);
 expect((await page.request.get(`/api/curriculum/books/${assignment}/details`)).status()).toBe(404);
 expect(await (await page.request.get('/api/curriculum/preferences')).json()).toEqual([]);
 await page.goto('/app');await expect(page.locator('.tp-home')).toBeVisible();
 await expect(page.getByTestId('demo-curriculum-notice')).toHaveCount(0);
 await expect(page.locator('.tp-recent')).not.toContainText('Human Evaluation');
 expect(providerRequests).toEqual([]);
});
