import { reviewOutput } from "../fixtures/review-output";
import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

test("separates premium mockups from working forms and captures the review set", async ({ page }) => {
  test.skip(true, "Legacy premium mockup DOM is absent from the current product shell; functional dashboard and creation paths are covered elsewhere.");
  const directory = reviewOutput("premium-design-review");
  mkdirSync(directory, { recursive: true });
  const requests: string[] = [];
  page.on("request", request => {
    if (/(\/api\/generate|api\.openai\.com)/.test(request.url())) requests.push(request.url());
  });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const capture = async (name: string, fullPage = false) => {
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.screenshot({ path: `${directory}/${name}.png`, fullPage, animations: "disabled" });
  };
  const desktop = page.getByRole("navigation", { name: "التنقل الرئيسي", exact: true });
  const mobile = page.getByRole("navigation", { name: "التنقل على الجوال", exact: true });
  const nav = (name: string) => desktop.getByRole("button", { name, exact: true }).click();
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  const openTool = (name: string) => page.locator(".catalog-card").filter({ has: page.getByText(name, { exact: true }) }).click();
  const chooseLesson = async () => {
    for (const label of ["الصف السابع", "الرياضيات", "الفصل الأول"]) await click(label);
    await page.getByRole("button", { name: /الوحدة الثانية/ }).click();
    await page.getByRole("button", { name: /جمع الأعداد النسبية/ }).click();
    await click("التالي");
  };
  await page.goto("/app");
  await expect(page.locator(".home-feature .mockup-frame")).toBeVisible();
  await expect(page.locator(".home-feature")).toHaveAttribute("class", "home-feature");
  await capture("01-home");
  await nav("أدوات المعلم");
  await expect(page.locator(".tool-cluster .dimensional-tile")).toHaveCount(3);
  await capture("02-tools");
  await openTool("ورقة عمل");
  await chooseLesson();
  await expect(page.locator(".tool-heading .accent-mint")).toBeVisible();
  await expect(page.locator(".config-fieldset")).toHaveCSS("transform", "none");
  await capture("03-worksheet", true);
  await click("إنشاء ورقة عمل");
  await expect(page.locator(".loading-visual")).toBeVisible();
  await capture("09-loading");
  await expect(page.getByLabel("عنوان المستند")).toBeVisible();
  await expect(page.locator(".save-status")).toHaveText("تم الحفظ");
  await expect(page.locator(".paper")).toHaveCSS("transform", "none");
  await capture("10-output");
  await nav("أدوات المعلم"); await openTool("اختبار"); await chooseLesson();
  await expect(page.locator(".tool-heading .accent-indigo")).toBeVisible();
  await capture("04-exam", true);
  await nav("أدوات المعلم"); await openTool("تحضير درس"); await chooseLesson();
  await expect(page.locator(".tool-heading .accent-violet")).toBeVisible();
  await capture("05-lesson-plan");
  await nav("الكتب");
  const filters = page.locator(".portal-filters select");
  for (const [index, value] of ["g7", "math", "s1"].entries()) await filters.nth(index).selectOption(value);
  await expect(page.locator(".cover-grade")).toHaveText("٧");
  await page.locator(".book-card").click();
  await page.getByRole("button", { name: /الوحدة الثانية/ }).click();
  await click("جمع الأعداد النسبية");
  await capture("06-books", true);
  await nav("آخر الأعمال"); await capture("07-recent");
  await nav("المحفوظات"); await capture("08-saved");
  await page.setViewportSize({ width: 390, height: 844 });
  await mobile.getByRole("button", { name: "الرئيسية", exact: true }).click();
  await expect(page.locator(".home-feature .product-showcase")).toBeHidden();
  await capture("11-home-mobile");
  await mobile.getByRole("button", { name: "الأدوات", exact: true }).click();
  await expect(page.locator(".tool-cluster")).toBeHidden();
  await capture("12-tools-mobile");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dev/design-showcase");
  await expect(page.getByRole("heading", { name: "معرض التصميم" })).toBeVisible();
  await expect(page.locator(".featured-art .mockup-frame")).toHaveCount(3);
  await capture("13-design-showcase", true);
  for (const [task, filename] of [["worksheet", "worksheet"], ["exam", "exam"], ["lesson_plan", "lesson-plan"]]) {
    await page.goto(`/dev/design-showcase?tool=${task}`);
    const frame = page.locator(".solo-art");
    await expect(frame.locator(".mockup-frame")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await frame.screenshot({ path: `${directory}/showcase-${filename}.png`, animations: "disabled" });
  }
  expect(errors).toEqual([]);
  expect(requests).toEqual([]);
});
