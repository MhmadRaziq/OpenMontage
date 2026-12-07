import type { Page } from '@playwright/test';
/** State entry uses real production navigation. Never invent /app/saved or /app/editor routes. */
export async function openWorkspaceScreen(page: Page, screen: 'dashboard'|'tools'|'books'|'recent'|'saved'|'settings'|'assistant'|'billing') {
  await page.goto('/app'); await page.locator('.tp-home').waitFor();
  if (screen === 'dashboard') return;
  const labels = {tools:'أدوات الإنشاء',books:'كتبي',recent:'آخر الأعمال',saved:'المحفوظات',settings:'الإعدادات',assistant:'المساعد الذكي',billing:'الفواتير'};
  const alternate = { tools:'أدوات المعلم', books:'الكتب' };
  if ((page.viewportSize()?.width ?? 1440) < 1024 && screen === 'tools') {
    await page.locator('.tp-mobile-nav').getByRole('button',{name:'الأدوات',exact:true}).click(); return;
  }
  const label = labels[screen];
  const button = page.getByRole('button',{name:label,exact:true});
  if (await button.count()) await button.first().click();
  else if (screen in alternate) await page.getByRole('button',{name:alternate[screen as keyof typeof alternate],exact:true}).first().click();
  else throw Error(`Production navigation unavailable for ${screen}; do not fabricate a route`);
}
