import {test,expect} from '@playwright/test';
import {initialState} from '../../src/lib/storage';
import {prepareFidelity} from './helpers';

test('mock generation, two saves, final, restore, duplicate and refresh keep immutable history',async({page},info)=>{
 const safety=await prepareFidelity(page);
 // Isolated fixture state; never touch a teacher's SQLite records.
 const fixture=initialState();fixture.artifacts=[];fixture.documentHistories={};fixture.remaining=10;
 await page.addInitScript(value=>{
   if(!localStorage.getItem('smart-history-seeded')){
    localStorage.setItem('teacher-prototype-v2',JSON.stringify(value));
    localStorage.setItem('smart-history-seeded','1');
   }
 },fixture);
 // prepareFidelity clears storage on navigation; preserve it on explicit reload below.
 await page.goto('/app/create/worksheet');
 for(let i=0;i<4;i++) await page.locator('.panel .choices').nth(i).getByRole('button').first().click();
 await page.locator('.lesson-grid button').first().click();
 await page.getByRole('button',{name:'التالي',exact:false}).click();
 await expect(page.locator('.sticky-action .primary')).toBeVisible();
 await page.locator('.sticky-action .primary').click();
 await expect(page.getByRole('textbox',{name:'عنوان المستند'})).toBeVisible();
 const title=page.getByRole('textbox',{name:'عنوان المستند'}), original=await title.inputValue();
 await title.fill('ورقة مراجعة أولى');await page.getByRole('button',{name:'حفظ التعديلات',exact:true}).click();
 await expect(page.getByText('تم حفظ نسخة المستند',{exact:true})).toBeVisible();
 await title.fill('ورقة مراجعة ثانية');await page.getByRole('button',{name:'حفظ التعديلات',exact:true}).click();
 await page.getByRole('button',{name:'حفظ نسخة نهائية',exact:true}).click();
 await page.getByRole('button',{name:'سجل المستند',exact:true}).click();
 const dialog=page.getByRole('dialog');await expect(dialog.locator('.history-versions li')).toHaveCount(4);
 await page.screenshot({path:`test-results/history-${info.project.name}.png`});
 await dialog.getByRole('button',{name:'v1 · مولدة',exact:true}).click();
 await expect(dialog.locator('.history-preview')).toContainText(original);
 await dialog.getByRole('button',{name:'استعادة هذه النسخة',exact:true}).click();
 await expect(dialog.locator('.history-versions li')).toHaveCount(5);
 await dialog.getByRole('button',{name:'فتح النسخة الحالية',exact:true}).click();
 await expect(title).toHaveValue(original);
 await page.getByRole('button',{name:'سجل المستند',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:'تكرار المستند',exact:true}).click();
 await expect(page.getByRole('dialog')).toContainText(original+' — نسخة');
 const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('teacher-prototype-v2')!));
 expect(stored.artifacts).toHaveLength(2);expect(stored.remaining).toBe(9);
 const record=Object.values(stored.documentHistories).find((h:any)=>h.versions.length===5) as any;
 expect(record.versions[1].fromOriginal.some((s:any)=>s.path==='title')).toBe(true);
 expect(record.versions[0].snapshot.title).toBe(original);
 // Restore the exact persisted browser state after prepareFidelity's reset script.
 await page.addInitScript(value=>localStorage.setItem('teacher-prototype-v2',value),JSON.stringify(stored));
 await page.reload();
 if(info.project.use.viewport!.width>=1024) await page.locator('.tp-rail').getByRole('button',{name:'آخر الأعمال',exact:true}).click();
 else await page.locator('.tp-mobile-nav').getByRole('button',{name:'أعمالي',exact:true}).click();
 await expect(page.locator('.resource-row')).toHaveCount(2);
 await page.locator('.resource-open').first().click();
 await expect(page.getByRole('dialog').getByRole('heading',{name:'سجل المستند'})).toBeVisible();
 await expect(page.getByRole('dialog').locator('.history-versions li')).toHaveCount(2);
 expect(safety.blocked).toEqual([]);expect(safety.fatal).toEqual([]);
});
