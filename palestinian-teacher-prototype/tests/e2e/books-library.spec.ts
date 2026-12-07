import { reviewOutput } from "../fixtures/review-output";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import type { TeacherTree } from "../../src/data/teacher-curriculum";
import { getBooksForTeacher } from "../../server/curriculum/teacher-access";

test.use({ baseURL: "http://127.0.0.1:5191" });
const pilot = "official-375efc827963afb6f9";
const recovered = "official-ac75066b3d5d76c9b0";
const directory = reviewOutput("books-library/screenshots");
const national = JSON.parse(readFileSync("curriculum-final/TEACHER-LIBRARY-TREE.json", "utf8")) as TeacherTree;
const science = ["g8/science"];
const headersFor = (teachingPairs: string[]) => ({
  "x-local-teacher-fixture": encodeURIComponent(JSON.stringify({ id: "fixture-existing", teachingPairs })),
});

async function setProfile(page: Page, teachingPairs: string[]) {
  await page.goto("/");
  await page.evaluate((pairs) => {
    const key = "teacher-auth-fixture";
    const account = JSON.parse(localStorage.getItem(key)!);
    account.setup.teachingPairs = pairs;
    localStorage.setItem(key, JSON.stringify(account));
  }, teachingPairs);
}

async function capture(page: Page, filename: string) {
  mkdirSync(directory, { recursive: true });
  await page.screenshot({ path: directory + "/" + filename + ".png", animations: "disabled" });
}

test("Grade 8 Science bookshelf, lesson actions and reader are scoped to the teacher", async ({ page }) => {
  await setProfile(page, science);
  const pdfRequests: string[] = [];
  page.on("request", (request) => { if (/\/api\/curriculum\/books\/[^/]+\/(page|pdf)/.test(request.url())) pdfRequests.push(request.url()); });
  await page.goto("/books");
  await expect(page.getByRole("heading", { name: "كتبي", exact: true })).toBeVisible();
  await expect(page.getByRole("combobox")).toHaveCount(0);
  const cards = page.locator(".library-card");
  await expect(cards).toHaveCount(2);
  await expect.poll(() => cards.first().evaluate(async (element) => {
    await document.fonts.ready;
    return getComputedStyle(element).fontFamily;
  })).toContain("system-ui");
  await cards.first().focus();
  await expect(cards.first()).toHaveCSS("outline-width", "2px");

  const periods = page.getByRole("group", { name: "الفصل الدراسي" });
  await periods.getByRole("button", { name: "الفصل الثاني" }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("الفصل الثاني");
  await periods.getByRole("button", { name: "كل الفصول" }).click();
  await expect(cards).toHaveCount(2);
  for (const text of ["الرياضيات", "الصف السابع", "الصف التاسع", "الصف الحادي عشر"])
    await expect(cards.filter({ hasText: text })).toHaveCount(0);
  const cover = cards.first().locator("img");
  await expect.poll(() => cover.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  await capture(page, "01-my-books-single-grade");
  const search = page.getByRole("searchbox", { name: "البحث في كتبي" });
  await search.fill("رياضيات");
  await expect(page.getByText("لا توجد نتائج مطابقة.")).toBeVisible();
  await search.fill("علوم");
  await expect(cards).toHaveCount(2);
  await cards.first().click();
  await expect(page).toHaveURL(new RegExp(pilot));
  await expect(page.getByText("108 صفحة")).toBeVisible();
  expect(pdfRequests).toHaveLength(0);
  await capture(page, "02-book-details");
  const unit = page.locator(".library-unit").first();
  await expect(unit).toHaveAttribute("open", "");
  const secondUnit = page.locator(".library-unit").nth(1);
  await secondUnit.locator("summary").first().press("Enter");
  await expect(secondUnit).toHaveAttribute("open", "");
  await expect(unit).not.toHaveAttribute("open");
  await unit.locator("summary").first().press("Enter");
  await expect(unit).toHaveAttribute("open", "");
  const lesson = unit.locator("li").first();
  await expect(lesson.getByRole("button", { name: "فتح في الكتاب" })).toBeVisible();
  await capture(page, "03-units-lessons");
  await lesson.locator(".library-create summary").click();
  await lesson.getByRole("button", { name: "إنشاء ورقة عمل" }).click();
  await expect(page).toHaveURL(/\/app\/create\/worksheet/);
  await expect(page.locator('[data-workspace-page="config"]')).toBeVisible();
  await page.goto('/app/books/' + pilot);
  await expect(lesson.getByRole('button', { name: 'فتح في الكتاب' })).toBeVisible();
  await lesson.scrollIntoViewIfNeeded();
  await capture(page, "04-quick-create");
  await lesson.getByRole("button", { name: "فتح في الكتاب" }).click();
  await expect(page).toHaveURL(/page=8$/);
  await expect.poll(() => page.getByAltText("صفحة الكتاب 8", { exact: true })
    .evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "الصفحة التالية" }).click();
  await expect(page.getByAltText("صفحة الكتاب 9", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "الصفحة السابقة" }).click();
  await page.getByRole("button", { name: "تكبير" }).click();
  await expect(page.getByAltText("صفحة الكتاب 8", { exact: true })).toHaveCSS("max-width", "none");
  await page.getByRole("button", { name: "ملاءمة العرض" }).click();
  await page.getByRole("spinbutton", { name: "الصفحة" }).fill("3");
  await page.getByRole("button", { name: "انتقال" }).click();
  await expect(page).toHaveURL(/page=3$/);

  const pdf = await page.request.get(`/api/curriculum/books/${pilot}/pdf`, { headers: { ...headersFor(science), Range: "bytes=0-4" } });
  expect(pdf.status()).toBe(206);
  expect((await pdf.body()).toString()).toBe("%PDF-");
  expect((await page.request.get(`/api/curriculum/books/${pilot}/pdf`)).status()).toBe(401);
  expect((await page.request.get(`/api/curriculum/books/${pilot}/page?number=109`, { headers: headersFor(science) })).status()).toBe(404);
  const grade8 = national.grades.find((grade) => grade.grade === 8)!;
  const math = grade8.branches[0].semesters[0].subjects.find((subject) => subject.id === "mathematics")!.assignmentIds[0];
  for (const id of [math, recovered]) {
    await page.goto("/app/books/" + id);
    await expect(page.getByRole("heading", { name: "الكتاب غير متوفر حاليا" })).toBeVisible();
    for (const action of ["pdf", "cover", "details", "page?number=1"]) {
      const result = await page.request.get(`/api/curriculum/books/${id}/${action}`, { headers: headersFor(science) });
      expect(result.status()).toBe(404);
    }
  }
  const unauthorized = await page.request.post("/api/grounding/generate", {
    headers: headersFor(science), data: { selection: { assignmentId: math, gradeId: "8", semester: 1, subjectId: "mathematics" } },
  });
  expect(unauthorized.status()).toBe(403);

  for (const width of [768, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1024 });
    await page.goto("/app/books");
    await expect(cards.first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const tracks = await page.locator(".library-grid").evaluate((element) =>
      getComputedStyle(element).gridTemplateColumns.split(/\s+/).length);
    expect(tracks).toBe(width === 390 ? 2 : 4);
    expect(await page.locator(".library").first().evaluate((element) => getComputedStyle(element).direction)).toBe("rtl");
  }
  await capture(page, "08-mobile-my-books");
  await cards.first().click();
  await expect(page.locator(".library-unit").first()).toHaveAttribute("open", "");
  await page.locator(".library-create summary").first().click();
  await expect(page.getByRole("button", { name: "تحضير درس" }).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("multiple saved grades only, remembered switcher, and an empty profile routed to Settings", async ({ page }) => {
  await setProfile(page, ["g7/science", "g8/science"]);
  await page.goto("/app/books");
  const grades = page.getByRole("combobox", { name: "صفوفي" });
  await expect(grades.locator("option")).toHaveText(["الصف السابع", "الصف الثامن"]);
  await grades.selectOption({ label: "الصف الثامن" });
  await expect(page.locator(".library-card").first()).toContainText("الصف الثامن");
  await page.reload();
  await expect(page.locator(".library-card").first()).toContainText("الصف الثامن");
  await capture(page, "05-multiple-grades");
  await page.setViewportSize({ width: 390, height: 844 });
  await grades.selectOption({ label: "الصف السابع" });
  await expect(page.locator(".library-card").first()).toContainText("الصف السابع");
  await page.setViewportSize({ width: 1440, height: 900 });
  await setProfile(page, []);
  await page.goto("/app/books");
  await expect(page.getByRole("heading", { name: "لنجهز كتبك أولا" })).toBeVisible();
  await expect(page.locator(".library-card")).toHaveCount(0);
  await capture(page, "07-empty-profile");
  await page.getByRole("button", { name: "إعداد موادي" }).click();
  await page.getByRole("button", { name: "الصف الثامن", exact: true }).click();
  await page.getByRole("button", { name: "العلوم والحياة", exact: true }).click();
  await page.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(page.getByText("تم حفظ التغييرات")).toBeVisible();
  await page.locator(".tp-rail").getByRole("button", { name: "كتبي", exact: true }).click();
  await expect(page.locator(".library-card")).toHaveCount(2);
});

test("a specialty shelf never shows neighboring specialties in an isolated vocational fixture", async ({ page }) => {
  await setProfile(page, []);
  const tree = structuredClone(national);
  const branch = tree.grades[10].branches.find((item) => item.key === "industrial")!;
  const [term] = branch.semesters;
  const [mobile, automotive, hvac] = term.subjects;
  branch.semesters = [];
  branch.specializations = [
    { id: "mobile-applications", labelAr: "تطبيقات الهواتف الذكية", semesters: [{ ...term, subjects: [mobile] }] },
    { id: "automotive", labelAr: "كهرباء السيارات", semesters: [{ ...term, subjects: [automotive] }] },
    { id: "hvac", labelAr: "التبريد والتكييف", semesters: [{ ...term, subjects: [hvac] }] },
  ];
  for (const id of mobile.bookIds) tree.books[id] = { ...tree.books[id], title: "تطبيقات الهواتف الذكية (اختبار)" };
  const shelf = getBooksForTeacher(tree, [`grade-11/${mobile.id}/${branch.id}/mobile-applications`]);
  await page.route("**/api/curriculum/my-books", (route) => route.fulfill({ json: shelf }));
  await page.goto("/app/books");
  await expect(page.locator(".library-card").first()).toContainText("تطبيقات الهواتف الذكية (اختبار)");
  await expect(page.locator(".library-card").filter({ hasText: /كهرباء السيارات|التبريد والتكييف/ })).toHaveCount(0);
  await capture(page, "06-grade11-vocational");
});
