import { expect, test } from "@playwright/test";

test("public landing routes into the existing mock workspace", async ({ page }) => {
  const attempts: string[] = [];
  await page.route(/api\.openai\.com|\/api\/generate/, async (route) => {
    attempts.push(route.request().url());
    await route.abort();
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".lp-hero h1")).toContainText("قدم درسك من كتابك المدرسي");
  const toggle = page.getByRole("button", { name: "فتح القائمة" });
  await toggle.click();
  await page.locator("#landing-nav").getByRole("link", { name: "أدوات المعلم" }).click();
  await expect(page).toHaveURL(/#tools$/);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("tab", { name: "تحضير درس" }).click();
  await expect(page.getByRole("tabpanel").locator(".showcase-lesson_plan")).toBeVisible();
  await page.locator('.lp-tool-card[href="/app?tool=worksheet"]').click();
  await expect(page.getByRole("heading", { name: "إنشاء ورقة عمل" })).toBeVisible();
  await page.goto("/login");
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "مرحباً أحمد" })).toBeVisible();
  expect(attempts).toEqual([]);
});
