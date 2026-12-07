import { expect, test } from "@playwright/test";

test.use({ baseURL: "http://127.0.0.1:5191" });

test("all creation routes use the official selection before generation and fail closed for the broken book", async ({ page }) => {
  test.skip(true, "Legacy cascading-selector flow was replaced by content-first selection; current curriculum scoping is covered in books-library and new-teacher-journey.");
  const generation: string[] = [];
  page.on("request", (request) => {
    if (/\/api\/generate|api\.openai\.com/.test(request.url())) generation.push(request.url());
  });
  for (const route of ["worksheet", "exam", "lesson-plan"]) {
    await page.goto("/app/create/" + route + "?grade=7&subject=mathematics");
    await expect(page.getByRole("combobox", { name: "الصف", exact: true })).toHaveValue("grade-07");
    await expect(page.getByRole("combobox", { name: "الفرع", exact: true })).toHaveCount(0);
    const term = page.getByRole("combobox", { name: "الفصل الدراسي" });
    await term.selectOption("1");
    await expect(page.getByRole("combobox", { name: "المادة", exact: true })).toHaveValue("mathematics");
    await expect(page.getByRole("link", { name: "فتح الكتاب", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "التالي" })).toBeDisabled();
    const first = await page.getByRole("link", { name: "فتح الكتاب", exact: true }).getAttribute("href");
    await term.selectOption("2");
    await expect(page.getByRole("link", { name: "فتح الكتاب", exact: true })).not.toHaveAttribute("href", first!);
  }
  await page.goto("/app/create/exam?grade=11&branch=sharia&semester=2&subject=subject-4bb6a54ccc64b39d16ea");
  await expect(page.getByRole("combobox", { name: "الفرع", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "فتح الكتاب", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "التالي" })).toBeDisabled();
  expect(generation).toEqual([]);
});

test("onboarding and Settings save official branch paths; Home opens those paths; Books searches verified entries", async ({ page }) => {
  test.skip(true, "Legacy onboarding/settings selectors were replaced by OnboardingV1; current account persistence is covered by auth and new-teacher-journey.");
  await page.goto("/");
  await page.evaluate(() => {
    const key = "teacher-auth-fixture";
    const account = JSON.parse(localStorage.getItem(key)!);
    account.setup = { ...account.setup, step: 2, completed: false, teachingPairs: [] };
    localStorage.setItem(key, JSON.stringify(account));
  });
  await page.goto("/onboarding");
  await page.getByRole("button", { name: "الصف الحادي عشر", exact: true }).click();
  await page.getByRole("combobox", { name: "الفرع", exact: true }).selectOption({label:"علمي"});
  await page.getByRole("button", { name: "الفيزياء", exact: true }).click();
  await page.getByRole("button", { name: "متابعة", exact: true }).click();
  await page.getByRole("button", { name: "متابعة", exact: true }).click();
  await page.getByRole("button", { name: "سأفعل ذلك لاحقا" }).click();
  await page.getByRole("button", { name: /الفيزياء.*الصف الحادي عشر.*علمي/ }).click();
  await expect(page.getByRole("combobox", { name: "الفرع", exact: true })).toHaveValue(/path-/);
  await page.getByRole("combobox", { name: "الفصل الدراسي" }).selectOption("1");
  await expect(page.getByRole("combobox", { name: "المادة", exact: true })).toHaveValue("physics");
  await page.getByRole("navigation", { name: "التنقل الرئيسي" }).getByRole("button", { name: "الإعدادات" }).click();
  await page.getByRole("button", { name: "الصف السابع", exact: true }).click();
  await page.getByRole("button", { name: "الرياضيات", exact: true }).click();
  await page.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(page.getByText("تم حفظ التغييرات")).toBeVisible();
  await page.goto("/app/books");
  const search = page.getByRole("searchbox", { name: "البحث في كتبي" });
  await search.fill("تطبيقات الهواتف");
  await expect(page.getByText("لا توجد نتائج مطابقة.")).toBeVisible();
  await search.fill("رياضيات السابع");
  await page.locator(".library-card").first().click();
  await expect(page.getByRole("button", { name: "فتح الكتاب", exact: true })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "الكتاب", exact: true })).toHaveCount(0);
});
