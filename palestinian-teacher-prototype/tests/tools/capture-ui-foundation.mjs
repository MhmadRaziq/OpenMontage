// Visual regression capture for the UI foundation (Phase 1).
// Usage: node tests/tools/capture-ui-foundation.mjs <outDir> [appBase] [monthlyBase]
// Requires the dev servers on 5188 (fixture curriculum) and 5191 (real curriculum).
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const out = process.argv[2];
const base = process.argv[3] || "http://127.0.0.1:5188";
const monthlyBase = process.argv[4] || "http://127.0.0.1:5191";
const fixture = {
  id: "fixture-existing", email: "teacher@example.test", name: "أحمد", avatar: "", provider: "google",
  setup: { role: "school_teacher", school: "", step: 4, completed: true, resource: null, teachingPairs: ["g7/math", "g8/science"] },
};

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  locale: "ar",
  storageState: {
    cookies: [],
    origins: [
      { origin: base, localStorage: [{ name: "teacher-auth-fixture", value: JSON.stringify(fixture) }] },
      { origin: monthlyBase, localStorage: [{ name: "teacher-auth-fixture", value: JSON.stringify(fixture) }] },
    ],
  },
});
const page = await context.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
const shot = async (name, fullPage = false) => {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: join(out, `${name}.png`), fullPage, animations: "disabled" });
  console.log("captured", name);
};
const nav = (name) =>
  page.getByRole("navigation", { name: "التنقل الرئيسي" }).getByRole("button", { name, exact: true }).click();
const click = (name) => page.getByRole("button", { name, exact: true }).click();
const openWorksheetFlow = async () => {
  await nav("أدوات المعلم");
  await page.locator(".catalog-card").filter({ has: page.getByText("ورقة عمل", { exact: true }) }).click();
  await click("الصف السابع");
  await click("الرياضيات");
  await click("الفصل الأول");
  await page.getByRole("button", { name: /الوحدة الثانية/ }).click();
  await page.getByRole("button", { name: /جمع الأعداد النسبية/ }).click();
  await page.waitForLoadState("networkidle");
  await click("التالي");
  await page.waitForLoadState("networkidle");
};

// 1. dashboard
await page.goto(base + "/app");
await page.waitForLoadState("networkidle");
await shot("01-dashboard");

// 2. كتبي — library portal, book detail with unit + lesson
await page.goto(base + "/app");
await nav("الكتب");
await page.waitForLoadState("networkidle");
const filters = page.locator(".portal-filters select");
for (const [index, value] of ["g7", "math", "s1"].entries()) await filters.nth(index).selectOption(value);
await page.waitForLoadState("networkidle");
await page.locator(".book-card").click();
await page.getByRole("button", { name: /الوحدة الثانية/ }).click();
await click("جمع الأعداد النسبية");
await page.waitForLoadState("networkidle");
await shot("02-books", true);

// 3. create worksheet (config step 2)
await page.goto(base + "/app");
await openWorksheetFlow();
await shot("03-create-worksheet", true);

// 4. create monthly exam (config with summary)
await page.goto(monthlyBase + "/app/create/exam?documentType=monthly_exam");
await page.waitForLoadState("networkidle");
const combo = (name) => page.getByRole("combobox", { name, exact: true });
await combo("الصف").selectOption("grade-08");
await combo("الفصل الدراسي").selectOption("1");
await combo("المادة").selectOption("science");
const book = combo("الكتاب");
if (await book.count()) await book.selectOption("official-375efc827963afb6f9");
await combo("الوحدة").selectOption("unit-01");
await combo("الدرس").selectOption("lesson-01-01");
await page.waitForTimeout(300);
await click("التالي");
await page.waitForLoadState("networkidle");
await page.waitForTimeout(700);
await shot("04-create-monthly-exam", true);

// 5. artifact editor (worksheet output)
await page.goto(base + "/app");
await openWorksheetFlow();
await click("إنشاء ورقة عمل");
await page.getByLabel("عنوان المستند").waitFor({ timeout: 30000 });
await page.waitForLoadState("networkidle");
await shot("05-artifact-editor");

// 6. dark mode sanity
await page.goto(base + "/app");
await page.waitForLoadState("networkidle");
await page.getByRole("button", { name: "الوضع الداكن", exact: true }).click();
await page.waitForTimeout(400);
await shot("06-dashboard-dark");
await page.getByRole("button", { name: "الوضع الفاتح", exact: true }).click().catch(() => {});

await browser.close();
