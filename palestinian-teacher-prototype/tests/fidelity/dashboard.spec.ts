import { test, expect } from '@playwright/test';
import { prepareFidelity, capture } from './helpers';
test('dashboard baseline: deterministic viewport, geometry and safe render',async({page},info)=>{
  const audit=await prepareFidelity(page);
  await page.goto('/app'); await expect(page.locator('.tp-home')).toBeVisible();
  await capture(page,info,'dashboard');
  expect(audit.fatal).toEqual([]);expect(audit.blocked).toEqual([]);
});
