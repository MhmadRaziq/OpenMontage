import {test,expect} from '@playwright/test';
for(const type of ['worksheet','exam'])test(`${type}: teacher opens saved document, submits question feedback and sees it after refresh/history; mobile does not overflow`,async({page})=>{
 const forbidden:string[]=[];const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(!['127.0.0.1','localhost'].includes(url.hostname)||/\/api\/(generate|grounding\/generate)/.test(url.pathname)){forbidden.push(url.pathname);return route.abort();}
  return route.continue();
 });
 await page.request.post('/api/local/session',{headers:{Origin:'http://127.0.0.1:5261'},data:{}});
 const documents=await (await page.request.get('/api/grounding/artifacts')).json();
 const a=documents.find((d:any)=>d.type===type);
 await page.goto(`/app?review=${a.id}`);
 const panel=page.getByRole('region',{name:'مراجعة المعلم التجريبية'});
 await expect(panel).toBeVisible();
 await expect(page.getByRole('textbox',{name:'عنوان المستند'})).toHaveValue(a.title);
 await panel.getByRole('button',{name:'✏️ يحتاج تعديل بسيط',exact:true}).click();
 await panel.locator('summary').click();
 await panel.getByLabel('تقييم السؤال 1',{exact:true}).selectOption('INAPPROPRIATE_MARKS');
 await panel.getByLabel('تقييم السؤال 2',{exact:true}).selectOption('REMOVE');
 await panel.getByRole('button',{name:'حفظ مراجعة المعلم',exact:true}).click();
 await expect(panel.getByRole('status')).toHaveText('المراجعة محفوظة في سجل المستند');
 await page.reload();await expect(panel).toBeVisible();
 await expect(panel.getByRole('button',{name:'✏️ يحتاج تعديل بسيط',exact:true})).toHaveAttribute('aria-pressed','true');
 await panel.locator('summary').click();
 await expect(panel.getByLabel('تقييم السؤال 1',{exact:true})).toHaveValue('INAPPROPRIATE_MARKS');
 await expect(panel.getByLabel('تقييم السؤال 2',{exact:true})).toHaveValue('REMOVE');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByRole('button',{name:'سجل المستند',exact:true}).click();
 await expect(page.getByRole('dialog').getByRole('region',{name:'مراجعات المعلم'})).toContainText('العلامات غير مناسبة');
 const calibration=await (await page.request.get('/api/dev/document-review-calibration')).json();
 expect(calibration.some((e:any)=>e.review.artifactId===a.id&&e.current&&e.review.questions[a.questions[0].id]==='INAPPROPRIATE_MARKS')).toBe(true);
 const after=await (await page.request.get('/api/grounding/artifacts')).json();
 expect(after.find((d:any)=>d.id===a.id)).toEqual(a);
 await page.request.post('/api/local/switch',{headers:{Origin:'http://127.0.0.1:5261'},data:{id:'local-teacher-2'}});
 expect((await page.request.get(`/api/grounding/artifacts/${a.id}/review`)).status()).toBe(404);
 expect(forbidden).toEqual([]);expect(errors).toEqual([]);
});
