import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { expect, test, type Locator } from '@playwright/test';
import type { Artifact } from '../../src/types';
import type { DocumentHistory } from '../../src/lib/document-history';
import { isPrintReady } from '../../src/lib/quick-edit';

const widths = [390, 412, 768, 1024, 1440];
const liveURL = process.env.WORKSHEET_LIVE_URL;
const resumeId = process.env.WORKSHEET_LIVE_ARTIFACT_ID;

test('reviewed Worksheet completes one live teacher workflow', async ({ page }, info) => {
  test.skip(!liveURL, 'Use the live Worksheet config against an isolated teacher workspace with a reviewed pack.');
  const origin = new URL(liveURL!).origin;
  const lesson = 'lesson-01-01';
  const usage = async () => (await (await page.request.get('/api/local/usage')).json()).used as number;
  const artifacts = async (): Promise<Artifact[]> => (await page.request.get('/api/grounding/artifacts')).json();
  const readHistory = async (id: string): Promise<DocumentHistory> => (await page.request.get(`/api/grounding/artifacts/${id}/history`)).json();
  const capture = async (name: string) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath(`${name}.png`), animations: 'disabled' });
  };
  const fitsViewport = async (control: Locator) => {
    await expect(control).toBeVisible();
    await control.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
    const box = (await control.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    const rail = page.locator('[data-extracted-rail]');
    if (await rail.isVisible()) expect(box.x + box.width).toBeLessThanOrEqual((await rail.boundingBox())!.x + 1);
  };

  await page.goto('/app/create/worksheet');
  await page.getByRole('button', { name: 'المتابعة بالحساب المحلي' }).click();
  const profile = await page.request.post('/api/local/profile', {
    headers: { Origin: origin },
    data: { role: 'school_teacher', school: 'مدرسة الاختبار', step: 4, completed: true, resource: null, teachingPairs: ['grade-08/science'] },
  });
  expect(profile.ok(), await profile.text()).toBe(true);
  await page.goto('/app/create/worksheet');
  const generateWorksheet = async (): Promise<Artifact> => {
    const flow = page.locator('[data-source-section="tool-worksheet"]');
    await expect(flow).toHaveCSS('direction', 'rtl');
    const next = flow.locator('[data-tool-action="step_next"]');
    await expect(next).toBeDisabled();
    for (const name of ['class_select', 'subject_select', 'book_select']) {
      const choice = flow.locator(`[data-tool-action="${name}"]`).first();
      await expect(choice).toBeVisible();
      if (await choice.getAttribute('aria-pressed') !== 'true') await choice.click();
      await expect(choice).toHaveAttribute('aria-pressed', 'true');
    }
    const choice = flow.getByRole('button', { name: 'المجاهر', exact: true });
    await choice.click();
    await expect(choice).toHaveAttribute('aria-pressed', 'true');
    await capture('worksheet-review-source');
    await next.click();
    const generate = flow.locator('[data-tool-action="generate"]');
    await expect(flow.getByRole('status')).toContainText('المحتوى المحدد جاهز للإنشاء.');
    await expect(generate).toBeEnabled();
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await fitsViewport(generate);
    }
    await page.setViewportSize({ width: 893, height: 648 });
    await capture('worksheet-config');

    const startUsage = await usage();
    const startArtifacts = (await artifacts()).length;
    const generationEndpoint = '**/api/grounding/generate';
    let retryKey: string | undefined;
    await page.route(generationEndpoint, route => {
      retryKey = route.request().headers()['x-generation-request-id'];
      return route.abort('failed');
    }, { times: 1 });
    await generate.click();
    await expect.poll(() => retryKey).toBeTruthy();
    await expect(generate).toBeEnabled();
    await expect(flow.getByRole('status')).toContainText('تعذر الاتصال بخدمة الإنشاء');
    await expect(flow.getByRole('status')).not.toContainText(/openai|luna|terra/i);
    expect(await usage()).toBe(startUsage);
    expect(await artifacts()).toHaveLength(startArtifacts);
    await capture('worksheet-retry');

    const submission = page.waitForResponse(response => response.url().endsWith('/api/grounding/generate'), { timeout: 120_000 });
    await generate.click();
    const loader = page.locator('.tool-generation-state');
    await expect(loader.getByRole('status')).toBeVisible();
    await expect(loader).toHaveAttribute('dir', 'rtl');
    await expect(loader).not.toContainText(/openai|luna|terra/i);
    await capture('worksheet-generating');

    const response = await submission;
    const body = await response.text();
    expect(response.ok(), body).toBe(true);
    const generated = JSON.parse(body) as Artifact;
    expect(generated.type).toBe('worksheet');
    expect(generated.scope.lessonIds).toEqual([lesson]);
    expect(generated.generationMeta?.mode).toBe('real');
    expect(generated.generationMeta?.visualGrounding?.physicalPages).toEqual([8, 9, 10, 11, 12, 13, 14]);
    expect(generated.generationMeta?.cachedGrounding?.groundingCacheHit).toBe(true);
    expect(generated.questions.length).toBeGreaterThan(0);
    expect(generated.questions.reduce((sum, q) => sum + q.marks, 0)).toBe(generated.target);
    expect(new Set(generated.questions.map(q => q.prompt.trim())).size).toBe(generated.questions.length);
    await info.attach('actual-worksheet', { body, contentType: 'application/json' });

    const submitted = response.request();
    const requestKey = submitted.headers()['x-generation-request-id'];
    expect(requestKey).toBe(retryKey);
    const replay = await page.request.post(submitted.url(), {
      headers: { Origin: origin, 'x-generation-request-id': requestKey },
      data: submitted.postDataJSON(),
    });
    expect(replay.ok(), await replay.text()).toBe(true);
    expect((await replay.json()).id).toBe(generated.id);
    expect(await usage()).toBe(startUsage + 1);
    expect(await artifacts()).toHaveLength(startArtifacts + 1);

    const invalid = submitted.postDataJSON();
    const unreviewed = 'lesson-01-02';
    const rejected = await page.request.post(submitted.url(), {
      headers: { Origin: origin, 'x-generation-request-id': randomUUID() },
      data: { ...invalid, selection: { ...invalid.selection, lessonId: unreviewed, lessonIds: [unreviewed] },
        config: { ...invalid.config, lessonIds: [unreviewed] } },
    });
    expect(rejected.status()).toBe(422);
    expect(await rejected.json()).toMatchObject({ error: 'source_unreviewed' });
    expect(await usage()).toBe(startUsage + 1);
    expect(await artifacts()).toHaveLength(startArtifacts + 1);
    return generated;
  };
  const generated = resumeId ? (await artifacts()).find(artifact => artifact.id === resumeId)! : await generateWorksheet();
  expect(generated?.generationMeta?.mode).toBe('real');
  expect(generated.scope.lessonIds).toEqual([lesson]);
  if (resumeId) await page.goto(`/app?review=${generated.id}`);

  const result = page.locator('[data-worksheet-result]');
  const canvas = result.getByRole('region', { name: 'محتوى المستند' });
  const views = canvas.getByRole('group', { name: 'نسخة الطباعة' });
  await expect(result.locator('.document-result-state')).toContainText(generated.generationMeta?.artifactState === 'FINAL' ? 'معتمد' : 'مسودة');
  await expect(canvas.locator('.print-teacher-answer,.assessment-teacher-answer')).toHaveCount(0);
  await capture('worksheet-student');
  for (const [label, selector, name] of [
    ['نموذج الإجابة', '.print-document--answer-key', 'worksheet-answer-key'],
    ['سلم التصحيح', '.print-document--marking-scheme', 'worksheet-marking-scheme'],
  ]) {
    await views.getByRole('button', { name: label, exact: true }).click();
    await expect(canvas.locator(selector)).toBeVisible();
    await capture(name);
  }
  await views.getByRole('button', { name: 'نسخة الطالب', exact: true }).click();
  const prompt = canvas.locator('[data-edit-field="prompt"]').first();
  const title = page.locator('.source-document-workspace .context-title');
  const originalPrompt = await prompt.innerText();
  if (generated.generationMeta?.artifactState !== 'FINAL') {
    const changed = (await prompt.innerText()).replace(/[.؟]$/u, '') + '؟';
    const edit = changed === (await prompt.innerText()) ? changed.slice(0, -1) + '.' : changed;
    await prompt.fill(edit);
    await title.click();
    await result.locator('.worksheet-question-details > summary').click();
    await result.locator('.question-properties > summary').click();
    await result.getByRole('checkbox', { name: /راجعت إجابة السؤال/ }).check();
    const saveResponse = page.waitForResponse(r => r.url().endsWith('/history') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'حفظ كمسودة', exact: true }).click();
    expect((await saveResponse).ok()).toBe(true);
    const draft = (await readHistory(generated.id)).versions.at(-1)!;
    expect(draft.snapshot.questions[0].prompt).toBe(edit);
    const reopen = () => page.goto(`/app?review=${generated.id}`);
    await reopen();
    await expect(prompt).toHaveText(edit);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      const preview = canvas.getByRole('region', { name: 'معاينة صفحات A4' });
      await fitsViewport(preview);
      await expect(prompt).toBeEditable();
      await prompt.scrollIntoViewIfNeeded();
      await expect(prompt).toBeInViewport();
    }
    const approval = page.getByRole('dialog', { name: 'اعتماد النسخة النهائية' });
    const approve = approval.getByRole('button', { name: 'تحقق واعتمد نسخة نهائية للطباعة' });
    await result.getByRole('button', { name: 'اعتماد نهائي', exact: true }).click();
    await expect(approve).toBeDisabled();
    for (const check of await approval.getByRole('checkbox').all()) await check.check();
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await fitsViewport(approve);
      await expect(approve).toBeEnabled();
    }
    const approvalResponse = page.waitForResponse(r => r.url().endsWith('/history') && r.request().method() === 'POST');
    await approve.click();
    const approvalResult = await approvalResponse;
    expect(approvalResult.ok(), await approvalResult.text()).toBe(true);
    const final = (await readHistory(generated.id)).versions.at(-1)!;
    expect(final.number).toBeGreaterThan(draft.number);
    expect(final.snapshot.generationMeta).toMatchObject({ artifactState: 'FINAL', reviewStatus: 'APPROVED', finalApproval: expect.any(Object) });
    expect(isPrintReady(final.snapshot)).toBe(true);
  }
  await page.reload();
  await expect(result.locator('.document-result-state')).toContainText('معتمد');
  expect(isPrintReady((await artifacts()).find(a => a.id === generated.id)!)).toBe(true);
  const downloadButton = result.getByRole('button', { name: 'تنزيل PDF', exact: true });
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await fitsViewport(downloadButton);
    await expect(downloadButton).toBeEnabled();
  }
  const downloadEvent = page.waitForEvent('download');
  await downloadButton.click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  await expect(page.getByRole('dialog', { name: 'معاينة الطباعة' })).toHaveCount(0);
  await expect(page.getByText('تم تجهيز ملف PDF', { exact: true })).toBeVisible();
  await capture('worksheet-pdf-downloaded');
  const pdfPath = info.outputPath('worksheet-approved.pdf');
  await download.saveAs(pdfPath);
  const printed = execFileSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' });
  expect(printed.replace(/\s+/g, '').length).toBeGreaterThan(300);
  expect(execFileSync('pdfinfo', [pdfPath], { encoding: 'utf8' })).toMatch(/^Page size:.*\(A4\)$/m);

  const afterFinal = page.waitForResponse(r => r.url().endsWith(`/artifacts/${generated.id}`) && r.request().method() === 'POST');
  await prompt.fill(originalPrompt + ' وضّح إجابتك.');
  await title.click();
  expect((await afterFinal).ok()).toBe(true);
  await expect(result.locator('.document-result-state')).toHaveText('مسودة');
  await expect(result.getByRole('button', { name: 'اعتماد نهائي', exact: true })).toBeVisible();
  await page.reload();
  await expect(result.locator('.document-result-state')).toHaveText('مسودة');
  const edited = (await readHistory(generated.id)).versions.at(-1)!.snapshot;
  expect(edited.generationMeta).toMatchObject({ artifactState: 'DRAFT', reviewStatus: 'HUMAN_REVIEW_REQUIRED' });
  expect(edited.generationMeta?.finalApproval).toBeUndefined();
  expect(isPrintReady(edited)).toBe(false);
  await expect(result.getByRole('button', { name: 'طباعة', exact: true })).toBeDisabled();
  if (!resumeId) {
    const rows = generated.creationConfig!.rows;
    for (const row of rows) {
      const questions = generated.questions.filter(question => question.type === row.type);
      expect.soft(questions, `configured Worksheet count for ${row.type}`).toHaveLength(row.enabled ? row.count : 0);
    }
  }
});
