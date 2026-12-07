import {test,expect} from '@playwright/test';
import {initialState} from '../../src/lib/storage';
import {prepareFidelity} from './helpers';

test('quality runs before display, persists in history, and becomes stale after teacher edits',async({page},info)=>{
 const safety=await prepareFidelity(page);const fixture=initialState();fixture.artifacts=[];fixture.documentHistories={};fixture.remaining=10;
 await page.addInitScript(value=>{if(!localStorage.getItem('quality-fixture')){localStorage.setItem('teacher-prototype-v2',JSON.stringify(value));localStorage.setItem('quality-fixture','1');}},fixture);
 await page.goto('/app/create/worksheet');
 for(let i=0;i<4;i++)await page.locator('.panel .choices').nth(i).getByRole('button').first().click();
 await page.locator('.lesson-grid button').first().click();await page.getByRole('button',{name:'التالي',exact:false}).click();
 await page.locator('.sticky-action .primary').click();
 const title=page.getByRole('textbox',{name:'عنوان المستند'});await expect(title).toBeVisible();
 const notice=page.getByRole('status',{name:'فحص جودة المستند'});await expect(notice).toContainText('فحص الجودة');
 const original=await page.evaluate(()=>JSON.parse(localStorage.getItem('teacher-prototype-v2')!).artifacts[0]);
 expect(original.generationMeta.quality.version).toBe('2');expect(original.generationMeta.quality.humanReviewRequired).toBe(true);expect(original.generationMeta.reviewStatus).toBe('HUMAN_REVIEW_REQUIRED');
 await page.screenshot({path:`test-results/generation-quality-${info.project.name}.png`,fullPage:true});
 await title.fill('ورقة بعد مراجعة المعلم');await expect(notice).toContainText('تغير المستند');
 await page.getByRole('button',{name:'حفظ نسخة نهائية',exact:true}).click();await expect(page.getByText('تم حفظ نسخة المستند',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'حفظ نسخة نهائية',exact:true}).click();
 const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('teacher-prototype-v2')!));
 const history=state.documentHistories[original.id];expect(history.versions).toHaveLength(2);
 expect(history.versions[0].snapshot.generationMeta.quality.version).toBe('2');expect(history.versions[1].snapshot.generationMeta.quality.status).not.toBe('NEEDS_RECHECK');
 await page.addInitScript(value=>localStorage.setItem('teacher-prototype-v2',value),JSON.stringify(state));await page.reload();
 expect(await page.evaluate(id=>JSON.parse(localStorage.getItem('teacher-prototype-v2')!).documentHistories[id].versions[1].snapshot.generationMeta.quality.status,original.id)).not.toBe('NEEDS_RECHECK');
 expect(safety.blocked).toEqual([]);expect(safety.fatal).toEqual([]);
});
