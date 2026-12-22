import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Artifact } from '../../src/types';
import type { DocumentHistory } from '../../src/lib/document-history';
import { sectionTypes } from '../../src/lib/generation-contract';
import { isPrintReady } from '../../src/lib/quick-edit';

const url = process.env.LESSON_PLAN_LIVE_URL;
const resumeId = process.env.LESSON_PLAN_RESUME_ID;
test('reviewed Lesson Plan completes one live teacher workflow', async ({page}, info) => {
  test.skip(!url, 'Use an isolated local teacher workspace seeded with the validated microscopes pack.');
  const headers = { Origin: new URL(url!).origin };
  await page.goto('/app/create/lesson-plan');
  await page.getByRole('button', {name:'المتابعة بالحساب المحلي'}).click();
  const profile = await page.request.post('/api/local/profile', {headers, data:{
    role:'school_teacher', school:'مدرسة الاختبار', step:4, completed:true, resource:null, teachingPairs:['grade-08/science'],
  }});
  expect(profile.ok(), await profile.text()).toBe(true);
  let artifact: Artifact;
  if (resumeId) {
    artifact = (await (await page.request.get('/api/grounding/artifacts')).json() as Artifact[]).find(item=>item.id===resumeId)!;
    expect(artifact?.type).toBe('lesson_plan');
    await page.goto(`/app?review=${artifact.id}`);
  } else {
    await page.goto('/app/create/lesson-plan');
    const flow = page.locator('[data-source-section="tool-lesson_plan"]');
    for (const name of ['class_select','subject_select','book_select']) {
      const button = flow.locator(`[data-tool-action="${name}"]`).first();
      if (await button.isVisible() && await button.getAttribute('aria-pressed') !== 'true') await button.click();
    }
    await flow.getByRole('button',{name:'المجاهر',exact:true}).click();
    const readiness = page.waitForResponse(response => response.url().endsWith('/api/grounding/readiness'));
    await flow.locator('[data-tool-action="step_next"]').click();
    const ready = await (await readiness).json();
    writeFileSync(info.outputPath('readiness.json'), JSON.stringify(ready,null,2));
    expect(ready).toMatchObject({ready:true, state:'READY', sourceReviewStatus:'REVIEWED',devOverride:false});
    const generate = flow.locator('[data-tool-action="generate"]');
    const usageBefore = await (await page.request.get('/api/local/usage')).json();
    await expect(generate).toBeEnabled();
    const completed = page.waitForResponse(response => response.url().endsWith('/api/grounding/generate'));
    await generate.click();
    const response = await completed;
    const raw = await response.text();
    writeFileSync(info.outputPath('generation-response.json'), raw);
    const usageAfter = await (await page.request.get('/api/local/usage')).json();
    writeFileSync(info.outputPath('quota.json'), JSON.stringify({ before: usageBefore.used, after: usageAfter.used }));
    if (!response.ok()) expect(usageAfter.used).toBe(usageBefore.used);
    expect(response.ok(),raw).toBe(true);
    artifact = JSON.parse(raw);
    expect(artifact.type).toBe('lesson_plan');
    expect(artifact.generationMeta?.mode).toBe('real');
    expect(artifact.generationMeta?.cachedGrounding?.groundingCacheHit).toBe(true);
    expect(artifact.scope.lessonIds).toEqual(['lesson-01-01']);
    expect(artifact.generationMeta?.visualGrounding?.physicalPages).toEqual([8,9,10,11,12,13,14]);
    expect(artifact.sections.map(section=>section.type).sort()).toEqual([...sectionTypes].sort());
    for (const section of artifact.sections) expect(section.sourceEvidence?.length).toBeGreaterThan(0);
    expect(usageAfter.used).toBe(usageBefore.used+1);

  }
  const historyPath = `/api/grounding/artifacts/${artifact.id}/history`;
  const history = async () => (await (await page.request.get(historyPath)).json() as DocumentHistory).versions.at(-1)!;
  const result = page.locator('[data-lesson-plan-result]');
  const section = result.locator('[data-plan-section-id]').first().locator('[data-edit-field="text"]');
  const title = result.locator('h1.context-title');
  if (artifact.generationMeta?.artifactState !== 'FINAL') {
    await result.getByRole('button',{name:'إظهار أدوات التحرير'}).click();
    const original = await section.innerText();
    const edited = original + ' اطلب من الطلبة توضيح ملاحظاتهم.';
    await section.fill(edited);
    await title.click();
    const saved = page.waitForResponse(r => r.url().endsWith('/history') && r.request().method()==='POST');
    await result.getByRole('button',{name:'حفظ كمسودة'}).click();
    expect((await saved).ok()).toBe(true);
    const draft = await history();
    expect(draft.snapshot.sections[0].text).toBe(edited);
    await page.goto(`/app?review=${artifact.id}`);
    await expect(section).toHaveText(edited);

    await result.getByRole('button',{name:'اعتماد نهائي'}).click();
    const approval = page.getByRole('dialog',{name:'اعتماد النسخة النهائية'});
    for(const checkbox of await approval.getByRole('checkbox').all()) await checkbox.check();
    const finalized = page.waitForResponse(r => r.url().endsWith('/history') && r.request().method()==='POST');
    await approval.getByRole('button',{name:'تحقق واعتمد نسخة نهائية للطباعة'}).click();
    const finalResponse = await finalized;
    expect(finalResponse.ok(),await finalResponse.text()).toBe(true);
    const final = await history();
    expect(final.number).toBeGreaterThan(draft.number);
    expect(final.snapshot.generationMeta).toMatchObject({artifactState:'FINAL',reviewStatus:'APPROVED',finalApproval:expect.any(Object)});
    expect(isPrintReady(final.snapshot)).toBe(true);
  }
  const approvedText = (await history()).snapshot.sections[0].text;
  await page.reload();
  await expect(result.locator('.document-result-state')).toHaveText('معتمد');
  const pdf = info.outputPath('lesson-plan-approved.pdf');
  const downloaded = page.waitForEvent('download');
  await result.getByRole('button',{name:'تنزيل PDF'}).click();
  await (await downloaded).saveAs(pdf);
  await expect(page.getByRole('dialog',{name:'معاينة الطباعة'})).toHaveCount(0);
  expect(execFileSync('pdfinfo',[pdf],{encoding:'utf8'})).toMatch(/^Page size:.*\(A4\)$/m);
  const content = execFileSync('pdftotext',['-raw',pdf,'-'],{encoding:'utf8'}).replace(/\p{Cf}/gu,'');
  expect(content).toContain('المجاهر');
  expect(content).toContain('توضيح');
  expect(content).not.toMatch(/تفاصيل فحوص الجودة|grounding|fingerprint/iu);
  const draftAgain = page.waitForResponse(r=>r.url().endsWith(`/artifacts/${artifact.id}`)&&r.request().method()==='POST');
  await result.getByRole('button',{name:'إظهار أدوات التحرير'}).click();
  await section.fill(approvedText+' سجّل الإجابات.');
  await title.click();
  expect((await draftAgain).ok()).toBe(true);
  await expect(result.getByRole('button',{name:'تنزيل PDF'})).toBeDisabled();
  expect((await history()).snapshot.generationMeta).toMatchObject({artifactState:'DRAFT',reviewStatus:'HUMAN_REVIEW_REQUIRED'});
});

test('Lesson Plan rejects the unreviewed World of the Cell source before contacting a provider',async({page})=>{
  test.skip(!url,'Requires the configured reviewed-source catalog.');
  const headers={Origin:new URL(url!).origin};
  await page.goto('/app/create/lesson-plan');
  await page.getByRole('button',{name:'المتابعة بالحساب المحلي'}).click();
  expect((await page.request.post('/api/local/profile',{headers,data:{
    role:'school_teacher',school:'مدرسة الاختبار',step:4,completed:true,resource:null,teachingPairs:['grade-08/science'],
  }})).ok()).toBe(true);
  await page.goto('/app/create/lesson-plan');
  const flow=page.locator('[data-source-section="tool-lesson_plan"]');
  for(const name of ['class_select','subject_select','book_select']){
    const choice=flow.locator(`[data-tool-action="${name}"]`).first();
    if(await choice.isVisible()&&await choice.getAttribute('aria-pressed')!=='true')await choice.click();
  }
  await expect(flow.getByRole('button',{name:'عالم الخلية',exact:true})).toHaveCount(0);
  await flow.getByRole('button',{name:'المجاهر',exact:true}).click();
  const preflight=page.waitForResponse(r=>r.url().endsWith('/api/grounding/readiness'));
  await flow.locator('[data-tool-action="step_next"]').click();
  const readiness=await preflight;
  const base=readiness.request().postDataJSON();
  const unreviewedLesson='lesson-01-02';
  const data={...base,selection:{...base.selection,lessonId:unreviewedLesson,lessonIds:[unreviewedLesson]},config:{...base.config,lessonIds:[unreviewedLesson]}};
  const blockedPreflight=await page.request.post('/api/grounding/readiness',{headers,data});
  expect(await blockedPreflight.json()).toMatchObject({ready:false,state:'SOURCE_UNREVIEWED',devOverride:false});
  const before=await (await page.request.get('/api/local/usage')).json();
  const blocked=await page.request.post('/api/grounding/generate',{
    headers:{...headers,'X-Generation-Request-Id':randomUUID()},data,
  });
  expect(await blocked.json()).toMatchObject({error:'source_unreviewed'});
  expect((await (await page.request.get('/api/local/usage')).json()).used).toBe(before.used);
});
