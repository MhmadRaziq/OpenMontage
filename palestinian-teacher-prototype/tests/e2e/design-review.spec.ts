import { reviewOutput } from "../fixtures/review-output";
import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

test("polished desktop and mobile journeys with review screenshots", async ({ page }) => {
  test.skip(true, "Legacy catalog-card UI flow is superseded by current auth, books, creation-friction, and new-teacher-journey coverage.");
  const screenshots = reviewOutput("design-review/screenshots");
  mkdirSync(screenshots, { recursive: true });
  const errors: string[] = [];
  const providerRequests: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    if (/\/api\/generate|api\.openai\.com/.test(request.url())) providerRequests.push(request.url());
  });
  const snapshot = async (name: string, fullPage = false) => {
    await page.evaluate(() => document.fonts.ready);
    if (await page.locator(".paper").count())
      await expect(page.locator(".save-status")).toHaveText("تم الحفظ");
    await page.evaluate(() => window.scrollTo(0, 0));
    expect(await page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.screenshot({ path: `${screenshots}/${name}.png`, fullPage, animations: "disabled" });
  };
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  const desktop = page.getByRole("navigation", { name: "التنقل الرئيسي" });
  const mobile = page.getByRole("navigation", { name: "التنقل على الجوال" });
  const nav = (name: string) => desktop.getByRole("button", { name, exact: true }).click();
  const tool = (name: string) => page.locator(".catalog-card").filter({ has: page.getByText(name, { exact: true }) }).click();
  const choose = async () => {
    await click("الصف السابع");
    await click("الرياضيات");
    await click("الفصل الأول");
    await page.getByRole("button", { name: /الوحدة الثانية/ }).click();
    await page.getByRole("button", { name: /جمع الأعداد النسبية/ }).click();
  };
  await page.goto("/app");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await snapshot("01-home");
  await nav("أدوات المعلم"); await snapshot("02-tools");
  await nav("الكتب");
  const filters = page.locator(".portal-filters select");
  for (const [index, value] of ["g7", "math", "s1"].entries()) await filters.nth(index).selectOption(value);
  await snapshot("03-books");
  await page.locator(".book-card").click();
  await page.getByRole("button", { name: /الوحدة الثانية/ }).click();
  await click("جمع الأعداد النسبية"); await snapshot("04-book-detail", true);
  await nav("أدوات المعلم"); await tool("ورقة عمل"); await choose();
  await snapshot("05-worksheet-step1", true);
  await click("التالي");
  await snapshot("06-worksheet-step2", true);
  await click("زيادة عدد اختيار من متعدد");
  await expect(page.getByRole("spinbutton", { name: "عدد اختيار من متعدد", exact: true })).toHaveValue("5");
  await click("إنقاص عدد اختيار من متعدد");
  await expect(page.getByTestId("mix-total")).toContainText("13");
  await click("إنشاء ورقة عمل");
  await expect(page.getByLabel("عنوان المستند")).toBeVisible();
  await snapshot("09-output-student");
  await page.getByRole("tab", { name: "نموذج الإجابة" }).click(); await snapshot("10-output-answer");
  await page.getByRole("tab", { name: "سلم التصحيح" }).click(); await snapshot("11-output-marking");
  await click("حفظ");
  await expect(page.getByRole("status").filter({ hasText: "تمت إضافة المورد" })).toBeVisible();

  await nav("أدوات المعلم"); await tool("اختبار"); await choose(); await click("التالي");
  await expect(page.getByTestId("mix-total")).toHaveClass(/total-valid/);
  await click("زيادة علامة اختيار من متعدد");
  await expect(page.getByTestId("mix-total")).toHaveClass(/total-warning/);
  await expect(page.getByRole("button", { name: "إنشاء اختبار" })).toBeDisabled();
  await click("إنقاص علامة اختيار من متعدد");
  await snapshot("07-exam-config", true);
  await nav("أدوات المعلم"); await tool("تحضير درس"); await choose(); await click("التالي");
  await snapshot("08-lesson-config");

  for (const [destination, screenshot] of [
    ["آخر الأعمال", "12-recent"],
    ["المحفوظات", "13-saved"],
    ["المساعد الذكي", "14-assistant"],
    ["الاشتراك", "15-subscription"],
    ["الإعدادات", "16-settings"],
  ]) {
    await nav(destination); await snapshot(screenshot);
  }

  await page.setViewportSize({ width: 768, height: 1024 });
  await mobile.getByRole("button", { name: "المناهج", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
  await page.setViewportSize({ width: 390, height: 844 });
  await mobile.getByRole("button", { name: "الرئيسية", exact: true }).click(); await snapshot("17-mobile-home");
  await mobile.getByRole("button", { name: "الأدوات", exact: true }).click(); await snapshot("18-mobile-tools");
  await tool("ورقة عمل"); await choose(); await click("التالي"); await snapshot("19-mobile-workflow");
  await click("إنشاء ورقة عمل");
  await expect(page.getByLabel("عنوان المستند")).toBeVisible();
  await snapshot("20-mobile-output");
  await click("طباعة / حفظ PDF");
  const print = page.getByRole("dialog");
  await expect(print.locator(".preview-sheet")).toBeVisible();
  await expect(print).toBeInViewport();
  await page.keyboard.press("Escape");
  const fitsMobile = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await mobile.getByRole("button", { name: "المناهج", exact: true }).click();
  for (const [index, value] of ["g7", "math", "s1"].entries()) await filters.nth(index).selectOption(value);
  await page.locator(".book-card").click();
  await page.getByRole("button", { name: /الوحدة الثانية/ }).click();
  await click("جمع الأعداد النسبية");
  await fitsMobile();
  await mobile.getByRole("button", { name: "أعمالي", exact: true }).click();
  await fitsMobile();
  for (const destination of ["المحفوظات", "المساعد الذكي", "الاشتراك", "الإعدادات"]) {
    await mobile.getByRole("button", { name: "المزيد", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: destination, exact: true }).click();
    await fitsMobile();
  }
  expect(errors).toEqual([]);
  expect(providerRequests).toEqual([]);
});
