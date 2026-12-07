import type {Artifact} from '../../src/types';
import {test,expect} from '@playwright/test';
import {initialState} from '../../src/lib/storage';
import {createHistory} from '../../src/lib/document-history';
import {generateArtifact,defaultConfig} from '../../src/lib/generation';
import {prepareFidelity} from './helpers';

for(const type of ['worksheet','exam','lesson_plan'] as const)test(`${type}: scoped quick edits, history, print gate and mobile layout stay offline`,async({page},info)=>{
 const safety=await prepareFidelity(page);const state=initialState(),original=state.artifacts[0];
 let a:Artifact={...structuredClone(original),id:crypto.randomUUID(),type,title:'مستند اختبار التعديل السريع',target:4};
 a.questions=a.questions.slice(0,2).map((q,i)=>({...q,id:'quick-q'+i,type:'short' as const,questionType:'short_answer',items:undefined,prompt:i?'صف فحص العينة بالمجهر.':'اشرح وظيفة العدسة في المجهر وأثرها في فحص العينة.',expression:undefined,options:[],answer:'تكبر العدسة الصورة',rubric:'علامتان للإجابة الصحيحة',marks:2}));a.sections=[];
 if(type==='exam')a.generationMeta={...a.generationMeta!,assessmentEngine:{compilerVersion:'fixture',qualityValidatorVersion:'fixture',responseSchemaVersion:'fixture',adapterVersion:'fixture',documentType:'monthly_exam',blueprintSections:1,validationStatus:'PASS',validationStage:'quality',warnings:[]}};
 if(type==='lesson_plan')a=generateArtifact(type,a.scope,defaultConfig(type,a.scope.lessonIds[0]),'مدرسة الاختبار');
 state.artifacts=[a];state.documentHistories={[a.id]:createHistory(a)};state.remaining=10;
 await page.addInitScript(value=>localStorage.setItem('teacher-prototype-v2',JSON.stringify(value)),state);
 await page.goto('/app');
 if(info.project.use.viewport!.width>=1024)await page.locator('.tp-rail').getByRole('button',{name:'آخر الأعمال',exact:true}).click();
 else await page.locator('.tp-mobile-nav').getByRole('button',{name:'أعمالي',exact:true}).click();
 await page.locator('.resource-open').first().click();await page.getByRole('dialog').getByRole('button',{name:'فتح النسخة الحالية',exact:true}).click();
 const quick=page.getByRole('region',{name:'تعديلات سريعة'});await expect(quick).toBeVisible();
 const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('teacher-prototype-v2')!).artifacts[0]);
 await quick.getByRole('button',{name:'أسهل',exact:true}).click();let dialog=page.getByRole('dialog');
 await dialog.getByRole('textbox',{name:'النص الجديد',exact:true}).fill(type==='lesson_plan'?'ناقش وظيفة العدسة مع الطلبة.':'ما وظيفة العدسة؟');
 if(type!=='lesson_plan')await dialog.getByRole('checkbox',{name:'راجعت الإجابة ومعيار التصحيح وفق المصدر'}).check();
 await dialog.getByRole('button',{name:'حفظ التعديل السريع',exact:true}).click();await expect(dialog).toHaveCount(0);
 let stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('teacher-prototype-v2')!));expect(type==='lesson_plan'?stored.artifacts[0].sections[0].difficulty:stored.artifacts[0].questions[0].difficulty).toBe('سهل');expect(stored.documentHistories[a.id].versions).toHaveLength(2);
 if(type!=='lesson_plan')expect(stored.artifacts[0].questions[1]).toEqual(before.questions[1]);else expect(stored.artifacts[0].sections[1]).toEqual(before.sections[1]);
 await page.getByRole('button',{name:'سجل المستند',exact:true}).click();dialog=page.getByRole('dialog');await dialog.getByRole('button',{name:'v1 · مولدة',exact:true}).click();await dialog.getByRole('button',{name:'استعادة هذه النسخة',exact:true}).click();
 await expect(dialog.locator('.history-versions li')).toHaveCount(3);await dialog.getByRole('button',{name:'فتح النسخة الحالية',exact:true}).click();
 if(type!=='lesson_plan'){
  await quick.getByRole('button',{name:'عدل العلامات',exact:true}).click();dialog=page.getByRole('dialog');await dialog.getByRole('spinbutton',{name:'قيمة التعديل السريع'}).fill('3');await dialog.getByRole('button',{name:'حفظ التعديل السريع',exact:true}).click();await expect(dialog).toHaveCount(0);
  await quick.getByRole('button',{name:'الإجابات في صفحة منفصلة',exact:true}).click();dialog=page.getByRole('dialog');await expect(dialog.getByRole('heading',{name:'معاينة الطباعة'})).toBeVisible();
  await expect(dialog.locator('.preview-sheet .quick-answer-page')).toHaveCount(1);await expect(dialog.getByRole('button',{name:'طباعة النسخة المحددة',exact:true})).toBeDisabled();
  await dialog.getByRole('button',{name:'العودة إلى المستند',exact:true}).click();
  await quick.getByRole('button',{name:'نسخة بدون إجابات',exact:true}).click();dialog=page.getByRole('dialog');await expect(dialog.locator('.preview-sheet .quick-answer-page')).toHaveCount(0);
  await expect(dialog.locator('.preview-sheet')).not.toContainText('تكبر العدسة الصورة');await dialog.getByRole('button',{name:'العودة إلى المستند',exact:true}).click();
 }
 await quick.getByRole('button',{name:'جاهز للطباعة',exact:true}).click();dialog=page.getByRole('dialog');
 await dialog.getByRole('checkbox',{name:'راجعت الإجابات ومعايير التصحيح',exact:true}).check();await dialog.getByRole('checkbox',{name:'راجعت المحتوى وصفحات المصدر',exact:true}).check();await dialog.getByRole('checkbox',{name:'راجعت ملاحظات الجودة والمعلومات التي تتطلب تأكيدا',exact:true}).check();
 await dialog.getByRole('button',{name:'تحقق واعتمد نسخة نهائية للطباعة',exact:true}).click();await expect(page.getByRole('dialog').getByRole('heading',{name:'معاينة الطباعة',exact:true})).toBeVisible();
 await expect(page.getByRole('dialog').getByRole('button',{name:'طباعة النسخة المحددة',exact:true})).toBeEnabled();
 stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('teacher-prototype-v2')!));expect(stored.artifacts[0].printReadiness.status).toBe('READY');expect(stored.documentHistories[a.id].versions.at(-1).kind).toBe('FINAL');expect(stored.remaining).toBe(10);
 await page.emulateMedia({media:'print'});expect(await page.locator('.print-only').isVisible()).toBe(true);await page.emulateMedia({media:'screen'});
 await page.getByRole('dialog').getByRole('button',{name:'العودة إلى المستند',exact:true}).click();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`test-results/quick-edit-${type}-${info.project.name}.png`,fullPage:true});
 await page.addInitScript(value=>localStorage.setItem('teacher-prototype-v2',value),JSON.stringify(stored));await page.reload();expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('teacher-prototype-v2')!).artifacts[0].printReadiness.status)).toBe('READY');
 expect(safety.blocked).toEqual([]);expect(safety.fatal).toEqual([]);
});
