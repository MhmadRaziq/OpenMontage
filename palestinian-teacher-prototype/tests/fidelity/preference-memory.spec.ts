import {test,expect} from '@playwright/test';
import {initialState} from '../../src/lib/storage';
import {preferenceExamples} from '../fixtures/preference-history';
import {prepareFidelity} from './helpers';

test('learned defaults, explicit override, disable/delete and refresh work without providers',async({page},info)=>{
 const safety=await prepareFidelity(page),fixture=initialState();
 const examples=preferenceExamples(5,a=>{a.difficulty='سهل';a.duration=35;});
 fixture.artifacts=examples.map(e=>e.current!);fixture.documentHistories=Object.fromEntries(examples.map(e=>[e.history.documentId,e.history]));fixture.remaining=10;
 await page.addInitScript(state=>localStorage.setItem('teacher-prototype-v2',JSON.stringify(state)),fixture);
 const nav=async(name:string,mobile:string)=>{
  if(info.project.use.viewport!.width>=1024)await page.locator('.tp-rail').getByRole('button',{name,exact:true}).click();
  else{await page.locator('.tp-mobile-nav').getByRole('button',{name:'المزيد',exact:true}).click();await page.locator('.more-links').getByRole('button',{name:mobile,exact:true}).click();}
 };
 await page.goto('/app');await nav('الإعدادات','الإعدادات');
 const panel=page.locator('.teacher-preferences'),difficulty=panel.locator('.preference-row').filter({has:page.getByRole('heading',{name:/مستوى الصعوبة/})});
 await expect(difficulty.getByRole('heading')).toContainText('نشط');
 const duration=panel.locator('.preference-row').filter({has:page.getByRole('heading',{name:/المدة/})});
 await expect(duration.getByRole('heading')).toContainText('بانتظار التأكيد');await duration.getByRole('button',{name:'تأكيد الاقتراح',exact:true}).click();await expect(duration.getByRole('heading')).toContainText('نشط');
 async function configure(){
  if(info.project.use.viewport!.width>=1024)await page.locator('.tp-rail').getByRole('button',{name:'الرئيسية',exact:true}).click();
  else await page.locator('.tp-mobile-nav').getByRole('button',{name:'الرئيسية',exact:true}).click();
  await page.locator('.tp-stat-card').first().click();
  for(let i=0;i<4;i++)await page.locator('.panel .choices').nth(i).getByRole('button').first().click();
  await page.locator('.lesson-grid button').first().click();await page.getByRole('button',{name:'التالي',exact:false}).click();
  await expect(page.locator('[data-workspace-page="config"]')).toBeVisible();
 }
 await configure();await expect(page.locator('select[data-preference-field="difficulty"]')).toHaveValue('سهل');
 await page.locator('select[data-preference-field="difficulty"]').selectOption('متقدم');
 await page.locator('.sticky-action .primary').click();await expect(page.getByRole('textbox',{name:'عنوان المستند'})).toBeVisible();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('teacher-prototype-v2')!).artifacts[0].creationConfig.difficulty)).toBe('متقدم');
 await nav('الإعدادات','الإعدادات');await difficulty.getByRole('button',{name:'تعطيل',exact:true}).click();await expect(difficulty.getByRole('heading')).toContainText('معطل');
 await configure();await expect(page.locator('select[data-preference-field="difficulty"]')).toHaveValue('متوازن');
 await nav('الإعدادات','الإعدادات');await difficulty.getByRole('button',{name:'حذف التفضيل',exact:true}).click();await expect(difficulty).toHaveCount(0);
 const stored=await page.evaluate(()=>localStorage.getItem('teacher-prototype-v2')!);
 await page.addInitScript(data=>localStorage.setItem('teacher-prototype-v2',data),stored);await page.reload();await nav('الإعدادات','الإعدادات');
 await expect(difficulty).toHaveCount(0);await expect(duration.getByRole('heading')).toContainText('نشط');
 await page.screenshot({path:`test-results/preference-memory-${info.project.name}.png`,fullPage:true});
 expect(safety.blocked).toEqual([]);expect(safety.fatal).toEqual([]);
});
