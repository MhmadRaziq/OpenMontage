import { test } from '@playwright/test';

test('measure layout', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');

  const measurements = await page.evaluate(() => {
    return {
      header: document.querySelector('.lp-header')?.getBoundingClientRect(),
      hero: document.querySelector('.lp-hero')?.getBoundingClientRect(),
      heroCopy: document.querySelector('.lp-hero-copy')?.getBoundingClientRect(),
      heroShot: document.querySelector('.lp-hero-shot')?.getBoundingClientRect(),
      toolsSection: document.querySelector('#tools')?.getBoundingClientRect(),
      toolsGrid: document.querySelector('.lp-tools-grid')?.getBoundingClientRect(),
      toolCard: document.querySelector('.lp-tool-card')?.getBoundingClientRect(),
      textbookSection: document.querySelector('#textbook-grounded')?.getBoundingClientRect(),
      textbookSplit: document.querySelector('.lp-split')?.getBoundingClientRect(),
      textbookArt: document.querySelector('.lp-textbook-art')?.getBoundingClientRect(),
      workflowSection: document.querySelector('#workflow')?.getBoundingClientRect(),
      steps: document.querySelector('.lp-steps')?.getBoundingClientRect(),
      step: document.querySelector('.lp-step')?.getBoundingClientRect(),
      stepWell: document.querySelector('.lp-step-well')?.getBoundingClientRect(),
      outputSection: document.querySelector('#output')?.getBoundingClientRect(),
      schoolsSection: document.querySelector('#schools')?.getBoundingClientRect(),
      finalCta: document.querySelector('[data-section="final-cta"]')?.getBoundingClientRect(),
      footer: document.querySelector('.lp-footer')?.getBoundingClientRect(),
    };
  });

  console.log(JSON.stringify(measurements, null, 2));
});
