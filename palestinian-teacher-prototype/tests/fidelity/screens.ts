import type { Page } from '@playwright/test';
/** State entry uses real production navigation. Never invent /app/saved or /app/editor routes. */
export async function openWorkspaceScreen(page: Page, screen: 'dashboard'|'tools'|'books'|'recent'|'saved'|'settings'|'assistant'|'billing') {
  await page.goto('/app'); await page.locator('.tp-home').waitFor();
  if (screen === 'dashboard') return;
  // Captured TeachPad template uses Arabic labels for mobile bottom nav
  const labels = {tools:'أدوات الإنشاء',books:'الكتب',recent:'أحدث الأعمال',saved:'المحفوظات',settings:'الإعدادات',assistant:'المساعد الذكي',billing:'الفواتير'};
  if ((page.viewportSize()?.width ?? 1440) < 1024 && screen === 'tools') {
    await page.locator('.mobile-bottom-nav').getByRole('link',{name:labels.tools,exact:true}).click(); return;
  }
  const label = labels[screen];
  const link = page.getByRole('link',{name:label,exact:true});
  if (await link.count()) await link.first().click();
  else throw Error(`Production navigation unavailable for ${screen}; do not fabricate a route`);
}
