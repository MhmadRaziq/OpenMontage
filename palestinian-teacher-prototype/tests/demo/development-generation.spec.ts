import { test,expect } from '@playwright/test';
import { defaultConfig } from '../../src/lib/generation.ts';
const assignmentId='official-cef204244380dea6d2';
const selection={gradeId:'grade-11',branchId:'path-d2327ce34bb3ce50',specializationId:'specialization-mobile-applications',semester:0,subjectId:'subject-specialization-mobile-applications',assignmentId,unitId:'final-unit-322932ae863fe9dcf24d',lessonId:'final-lesson-8bb347487e4920085671'};
test('DEV-only Grade11 can configure and block generation without a validated pack; owner2 stays blocked',async({page})=>{
 const external:string[]=[];
 await page.route('**/*',r=>{if(!['127.0.0.1','localhost'].includes(new URL(r.request().url()).hostname)){external.push(r.request().url());return r.abort();}return r.continue();});
 const origin='http://127.0.0.1:5261';
 await page.request.post('/api/local/session',{headers:{Origin:origin},data:{}});
 const shelf=await (await page.request.get('/api/curriculum/my-books')).json();expect(shelf.developmentGeneration?.mode).toBe('guarded');
 for(const task of ['worksheet','exam','lesson_plan'] as const){
  const response=await page.request.post('/api/grounding/generate',{headers:{Origin:origin},data:{task,selection,config:defaultConfig(task,selection.lessonId)}});
  expect(response.status()).toBe(422);expect((await response.json()).error).toBe('cached_grounding_pack_missing');
 }
 const query=new URLSearchParams(Object.entries(selection).map(([k,v])=>[k,String(v)]));
 await page.goto('/app/create/worksheet?'+query.toString());
 const picker=page.getByRole('region',{name:'اختر المحتوى',exact:true});await expect(picker).toBeVisible();
 await picker.getByRole('button',{name:'مسح الاختيار',exact:true}).click();
 await picker.getByRole('checkbox',{name:'أساسيات البرمجة في بناء برنامج 1',exact:true}).check();
 await expect(page.getByTestId('development-source-badge')).toContainText('اختبار تجريبي — المصدر غير معتمد نهائياً');
 const next=page.getByRole('button',{name:'التالي',exact:true});await expect(next).toBeEnabled();await next.click();
 await expect(page.locator('main')).toContainText('تخصيص ورقة العمل');
 const panel=page.getByTestId('lesson-readiness');
 await expect(panel).toContainText('MISSING_GROUNDING_PACK');
 await expect(panel).toContainText('أساسيات البرمجة في بناء برنامج 1');
 await expect(panel).toContainText('أساسيات البرمجة');
 let generationRequests=0;page.on('request',r=>{if(r.url().endsWith('/api/grounding/generate'))generationRequests++;});
 await page.getByRole('button',{name:'إنشاء ورقة عمل',exact:true}).click();
 await expect(page.locator('main')).toContainText('المصدر غير جاهز للتوليد بعد');
 expect(generationRequests).toBe(0);
 await page.request.post('/api/local/switch',{headers:{Origin:origin},data:{id:'local-teacher-2'}});
 const otherShelf=await (await page.request.get('/api/curriculum/my-books')).json();expect(otherShelf.developmentGeneration).toBeUndefined();
 const denied=await page.request.post('/api/grounding/generate',{headers:{Origin:origin},data:{task:'worksheet',selection,config:defaultConfig('worksheet',selection.lessonId)}});expect(denied.status()).toBe(404);
 expect(external).toEqual([]);
});
