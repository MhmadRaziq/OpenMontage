import { reviewOutput } from "../fixtures/review-output";
import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

test("mock product shell, shortcuts, books, fixtures and review captures", async ({
  page,
}) => {
  test.skip(true, "Legacy mock customization shell was replaced; current dashboard, books, and creation flows are covered by active mock E2E tests.");
  const directory = reviewOutput("../prototype-review-v2");
  mkdirSync(directory, { recursive: true });
  const errors: string[] = [];
  const requests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (req) => {
    if (/\/api\/generate|api\.openai\.com/.test(req.url()))
      requests.push(req.url());
  });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const nav = (name: string) =>
    page
      .getByRole("navigation", { name: "التنقل الرئيسي", exact: true })
      .getByRole("button", { name, exact: true })
      .click();
  const capture = (name: string, fullPage = true) =>
    page.screenshot({
      path: `${directory}/${name}.png`,
      fullPage,
      animations: "disabled",
    });
  const choose = async () => {
    await click("الصف السابع");
    await click("الرياضيات");
    await click("الفصل الأول");
    await page.getByRole("button", { name: /الوحدة الثانية/ }).click();
    await page.getByRole("button", { name: /جمع الأعداد النسبية/ }).click();
  };

  await page.goto("/app");
  await expect(
    page.getByRole("heading", { name: "مرحباً أحمد" }),
  ).toBeVisible();
  await capture("01-home", false);
  await click("تخصيص");
  const customization = page.getByRole("dialog");
  await expect(
    customization.getByRole("checkbox", { name: "ملاحظات", exact: true }),
  ).toBeDisabled();
  await customization
    .getByRole("checkbox", { name: "اختبار", exact: true })
    .uncheck();
  await customization
    .getByRole("checkbox", { name: "ملاحظات", exact: true })
    .check();
  await click("حفظ الاختصارات");
  await page.reload();
  await expect(page.locator(".shortcut-grid")).toContainText("ملاحظات");
  await expect(page.locator(".shortcut-grid")).not.toContainText("اختبار");

  await nav("أدوات المعلم");
  await expect(page.locator(".catalog-card")).toHaveCount(7);
  await capture("02-tools");
  for (const fixture of [
    "عرض تقديمي",
    "ملاحظات",
    "نشاط صفي",
    "مساعد الكتابة",
  ]) {
    await page.locator(".catalog-card").filter({ has: page.getByText(fixture, { exact: true }) }).click();
    await expect(
      page.getByRole("heading", { name: fixture, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "الإنشاء سيكون متاحاً قريباً" }),
    ).toBeDisabled();
    await click("العودة إلى أدوات المعلم");
  }
  await page.locator(".catalog-card").filter({ hasText: "ورقة عمل" }).click();
  await expect(
    page.getByRole("heading", { name: "إنشاء ورقة عمل" }),
  ).toBeVisible();
  await choose();
  await capture("03-worksheet-step1");
  await click("التالي");
  await capture("04-worksheet-step2");
  await click("إنشاء ورقة عمل");
  await expect(page.getByLabel("عنوان المستند")).toBeVisible();
  await capture("05-worksheet-output", false);
  await click("حفظ");

  await nav("أدوات المعلم");
  await page.locator(".catalog-card").filter({ hasText: "اختبار" }).click();
  await choose();
  await click("التالي");
  await expect(page.getByTestId("mix-total")).toContainText("20");
  await capture("06-exam");

  await nav("أدوات المعلم");
  await page.locator(".catalog-card").filter({ hasText: "تحضير درس" }).click();
  await choose();
  await click("التالي");
  await capture("07-lesson-plan");

  await nav("الكتب");
  const selects = page.locator(".portal-filters select");
  await selects.nth(0).selectOption("g7");
  await selects.nth(1).selectOption("math");
  await selects.nth(2).selectOption("s1");
  await page.locator(".book-card").click();
  await page.getByRole("button", { name: /الوحدة الثانية/ }).click();
  await click("جمع الأعداد النسبية");
  await capture("08-books");
  await page
    .locator(".library-source")
    .getByRole("button", { name: "إنشاء اختبار", exact: true })
    .click();
  await expect(page.locator(".breadcrumb")).toContainText(
    "جمع الأعداد النسبية",
  );

  await nav("آخر الأعمال");
  await expect(page.locator(".resource-row")).toHaveCount(4);
  await click("اختبار");
  await expect(page.locator(".resource-row")).toHaveCount(1);
  await click("الكل");
  await capture("09-recent");
  await nav("المحفوظات");
  await expect(page.locator(".resource-row")).toHaveCount(2);
  await capture("10-saved");

  await nav("المساعد الذكي");
  await click("أفكار للدرس");
  await click("إرسال");
  await expect(page.getByText(/سيكون متاحاً في المرحلة القادمة/)).toBeVisible();
  await capture("11-assistant");

  await nav("الاشتراك");
  await capture("12-billing");
  await page
    .locator(".plans-grid")
    .getByRole("button", { name: "الاشتراك", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("لن يتم تحصيل أي مبلغ");
  await page.keyboard.press("Escape");
  await nav("الإعدادات");
  await capture("13-settings");
  const profileMenu = page.getByRole("button", { name: "قائمة الملف الشخصي" });
  await profileMenu.click();
  await page
    .locator(".profile-popover")
    .getByRole("button", { name: "الإعدادات", exact: true })
    .click();
  await expect(profileMenu).toHaveAttribute("aria-expanded", "false");
  const themeToggle = page.getByRole("button", { name: "الوضع الداكن" });
  await themeToggle.click();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await nav("الرئيسية");
  await capture("dark-home", false);
  await page.reload();
  await expect(themeToggle).toHaveAttribute("aria-pressed", "true");
  await themeToggle.click();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");

  await page.setViewportSize({ width: 768, height: 1024 });
  const bottom = page.getByRole("navigation", { name: "التنقل على الجوال" });
  await bottom.getByRole("button", { name: "الرئيسية" }).click();
  await capture("after-768", false);
  for (const [width, height] of [
    [768, 1024],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await bottom.getByRole("button", { name: "الرئيسية" }).click();
    if (width === 390) await capture("14-mobile-home", false);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await bottom.getByRole("button", { name: "الأدوات", exact: true }).click();
    if (width === 390) await capture("15-mobile-tools", false);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await bottom.getByRole("button", { name: "المزيد" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "المحفوظات", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "المحفوظات" }),
    ).toBeVisible();
  }
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});
