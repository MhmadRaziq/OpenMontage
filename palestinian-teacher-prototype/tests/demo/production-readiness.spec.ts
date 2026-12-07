import {test,expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
test('real account, onboarding, trial, fake upgrade and re-login persist without provider calls',async({page},info)=>{
 const forbidden:string[]=[];const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(!['localhost','127.0.0.1'].includes(u.hostname)||/\/api\/.*(generate|regenerate)/.test(u.pathname)){forbidden.push(u.pathname);return r.abort();}return r.continue();});
 const email=`teacher-${randomUUID()}@example.test`,password='a-unique-test-password-123';
 await page.goto('/login');await page.getByRole('button',{name:'إنشاء حساب جديد',exact:true}).click();
 await page.getByLabel('الاسم',{exact:true}).fill('معلمة الاختبار');await page.getByLabel('البريد الإلكتروني',{exact:true}).fill(email);await page.getByLabel('كلمة المرور',{exact:true}).fill(password);
 await page.getByRole('button',{name:'إنشاء حساب',exact:true}).click();await expect(page).toHaveURL(/\/onboarding/);
 const account=await (await page.request.get('/api/local/session')).json();expect(account.account.email).toBe(email);expect(account.account.setup.completed).toBe(false);
 const response=await page.request.post('/api/local/profile',{headers:{Origin:'http://127.0.0.1:5261'},data:{role:'school_teacher',school:'مدرسة الاختبار',step:4,completed:true,resource:null,teachingPairs:['grade-08/science']}});expect(response.ok()).toBe(true);
 await page.goto('/app');await expect(page.getByTestId('teacher-quota-status')).toContainText('متبقي 2');
 const first=await (await page.request.get('/api/local/usage')).json();expect(first.plan).toBe('free');expect(first.remaining).toBe(2);
 await page.locator('.tp-plan-banner').getByRole('button').click();await expect(page.getByRole('heading',{name:'خطتك ورصيدك'})).toBeVisible();
 await page.getByRole('button',{name:'ترقية تجريبية',exact:true}).click();await expect(page.getByRole('button',{name:'تجديد تجريبي',exact:true})).toBeVisible();
 const paid=await (await page.request.get('/api/local/usage')).json();expect(paid.plan).toBe('paid');expect(paid.remaining).toBe(30);
 await page.reload();await expect(page.getByTestId('teacher-quota-status')).toContainText('متبقي 30');await expect(page.locator('.tp-greeting')).toContainText('معلمة الاختبار');
 await page.request.post('/api/local/logout',{headers:{Origin:'http://127.0.0.1:5261'},data:{}});await page.goto('/login');
 await page.getByLabel('البريد الإلكتروني',{exact:true}).fill(email);await page.getByLabel('كلمة المرور',{exact:true}).fill(password);await page.getByRole('button',{name:'تسجيل الدخول',exact:true}).click();await expect(page).toHaveURL(/\/app$/);
 await expect(page.getByTestId('teacher-quota-status')).toContainText('متبقي 30');
 const again=await (await page.request.get('/api/local/session')).json();expect(again.account.id).toBe(account.account.id);expect(again.account.setup.school).toBe('مدرسة الاختبار');
 for(const [status,message] of [['quota_exhausted','استُنفد رصيد'],['cost_limit','حد الاستخدام الشهري'],['expired','انتهت صلاحية']] as const){
   await page.route('**/api/local/usage',r=>r.fulfill({json:{...paid,status,remaining:0,canGenerate:false}}));await page.reload();await expect(page.getByTestId('teacher-quota-status')).toContainText(message);
   await page.locator('.tp-plan-banner').getByRole('button').click();await expect(page.getByRole('button',{name:'تجديد تجريبي',exact:true})).toBeVisible();
   expect(await page.locator('main').innerText()).not.toMatch(/Terra|Luna|GroundingPack|OpenAI|gpt-/i);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   await page.screenshot({path:info.outputPath(`plan-${status}.png`),fullPage:true});await page.unroute('**/api/local/usage');
 }
 expect(forbidden).toEqual([]);expect(errors).toEqual([]);
});
