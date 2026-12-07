import { expect, test, type Page } from "@playwright/test";

test.use({ baseURL: "http://127.0.0.1:5191" });

type CapturedBody = {
  task?: string;
  documentType?: string;
  selection?: Record<string, unknown>;
  config?: Record<string, unknown>;
};

async function selectPilotLesson(page: Page) {
  const combobox = (name: string) => page.getByRole("combobox", { name, exact: true });
  await combobox("الصف").selectOption("grade-08");
  await combobox("الفصل الدراسي").selectOption("1");
  await combobox("المادة").selectOption("science");
  const book = combobox("الكتاب");
  if (await book.count()) await book.selectOption("official-375efc827963afb6f9");
  await combobox("الوحدة").selectOption("unit-01");
  await combobox("الدرس").selectOption("lesson-01-01");
  await expect(page.getByRole("button", { name: "التالي", exact: true })).toBeEnabled();
}

async function expectExamTypeSelector(page: Page, selected?: string) {
  const selector = page.getByTestId("document-type-indicator");
  await expect(selector).toBeVisible();
  await expect(selector).toContainText("نوع الاختبار");
  await expect(selector).toContainText("اختر نوع الاختبار المطلوب إنشاؤه.");
  await expect(selector).toContainText("اختبار دوري قصير لقياس تقدم الطلبة");
  await expect(selector.locator('[data-exam-type="midterm_exam"]')).toContainText("سيكون متاحًا قريبًا");
  await expect(selector.locator('[data-exam-type="final_exam"]')).toContainText("قريبًا");
  await expect(selector).not.toContainText("monthly_exam");
  await expect(page.getByRole("radio", { name: "اختبار شهري", exact: true })).toBeEnabled();
  await expect(page.getByRole("radio", { name: "اختبار نصفي", exact: true })).toBeDisabled();
  await expect(page.getByRole("radio", { name: "اختبار نهائي", exact: true })).toBeDisabled();
  if (selected) {
    await expect(page.getByRole("radio", { name: selected, exact: true })).toBeChecked();
  } else {
    await expect(page.getByRole("radio", { name: "اختبار شهري", exact: true })).not.toBeChecked();
  }
}

async function expectMonthlyConfig(page: Page) {
  await expectExamTypeSelector(page, "اختبار شهري");
  await expect(page).toHaveURL(/documentType=monthly_exam/u);
  await expect(page.getByRole("spinbutton", { name: "العلامة الكلية", exact: true })).toHaveValue("20");
  await expect(page.getByRole("spinbutton", { name: "مدة الاختبار بالدقائق", exact: true })).toHaveValue("35");
  await expect(page.getByRole("combobox", { name: "المستوى", exact: true })).toHaveValue("متوازن");
  await expect(page.getByRole("heading", { name: "ملخص الاختبار", exact: true })).toBeVisible();
  const summary = page.getByTestId("exam-summary-grid");
  for (const text of ["نوع الاختبار: شهري", "العلامة: 20", "المدة: 35 دقيقة", "عدد الفقرات: 14", "المستوى: متوازن", "الدروس: 1"]) {
    await expect(summary).toContainText(text);
  }
  const preview = page.getByTestId("exam-header-preview");
  await expect(preview).toBeVisible();
  await expect(preview).toContainText("معاينة رأس الاختبار");
  await expect(preview).toContainText("اختبار شهري");
  await expect(preview.locator("img.assessment-exam-crest")).toBeVisible();
}

async function reachMonthlyConfig(page: Page) {
  if (await page.getByTestId("document-type-indicator").count() === 0) {
    await selectPilotLesson(page);
    await page.getByRole("button", { name: "التالي", exact: true }).click();
  }
  await expectMonthlyConfig(page);
}

test("monthly card keeps documentType through the actual teacher create flow", async ({ page }) => {
  test.skip(true, "Legacy wizard CTA and config route were replaced by the current content-first exam flow covered in new-teacher-journey.");
  const bodies: CapturedBody[] = [];
  const forbidden: string[] = [];
  const diagnostics: string[] = [];
  page.on("console", (message) => {
    const text = message.text();
    if (text.startsWith("[monthly-exam] pre-submit state")) diagnostics.push(text);
  });
  page.on("request", (request) => {
    if (/api\.openai\.com|(?:\/api\/generate\b)|luna|terra/iu.test(request.url()))
      forbidden.push(request.url());
  });
  await page.route("**/api/grounding/generate", async (route) => {
    bodies.push(route.request().postDataJSON() as CapturedBody);
    await route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({ error: "monthly_exam_disabled" }),
    });
  });

  // Actual creation menu: teacher workspace -> tools -> "اختبار شهري".
  await page.goto("/app");
  await page.getByRole("button", { name: "أدوات الإنشاء", exact: true }).click();
  await expect(page.getByRole("button", { name: "اختبار شهري", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "اختبار شهري", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/create\/exam\?.*documentType=monthly_exam/u);

  await selectPilotLesson(page);
  await page.getByRole("button", { name: "التالي", exact: true }).click();
  await expectMonthlyConfig(page);

  // Config edits must not clear the subtype.
  await page.getByRole("spinbutton", { name: "العلامة الكلية", exact: true }).fill("21");
  await page.getByRole("spinbutton", { name: "مدة الاختبار بالدقائق", exact: true }).fill("36");
  await page.getByRole("combobox", { name: "المستوى", exact: true }).selectOption("سهل");
  await expect(page.getByTestId("document-type-indicator")).toBeVisible();
  await expect(page).toHaveURL(/documentType=monthly_exam/u);
  await page.getByRole("spinbutton", { name: "العلامة الكلية", exact: true }).fill("20");
  await page.getByRole("spinbutton", { name: "مدة الاختبار بالدقائق", exact: true }).fill("35");
  await page.getByRole("combobox", { name: "المستوى", exact: true }).selectOption("متوازن");
  await expectMonthlyConfig(page);

  // In-app back/return keeps the subtype and the settings.
  await page.getByRole("button", { name: "تغيير نوع المورد", exact: true }).click();
  await expect(page.locator(".task-card").filter({ hasText: "اختبار شهري" })).toBeVisible();
  await expect(page).toHaveURL(/documentType=monthly_exam/u);
  await page.locator(".task-card").filter({ hasText: "اختبار شهري" }).click();
  await expectMonthlyConfig(page);

  // First submit exercises the error UI's "العودة للإعدادات" path.
  await page.getByRole("button", { name: "إنشاء اختبار", exact: true }).click();
  await expect.poll(() => bodies).toHaveLength(1);
  expect(diagnostics.some((entry) =>
    entry.includes('"task":"exam"') &&
    entry.includes('"documentType":"monthly_exam"') &&
    entry.includes("/app/create/exam"))).toBe(true);
  await expect(page.getByRole("alert")).toContainText("إنشاء الاختبار الشهري غير متاح حالياً.");
  await expect(page.getByRole("alert")).not.toContainText("يرجى اختيار نوع الاختبار قبل المتابعة.");
  await page.getByRole("button", { name: "العودة للإعدادات", exact: true }).click();
  await expectMonthlyConfig(page);

  // Final submit sends the exact canonical body; provider generation is mocked.
  await page.getByRole("button", { name: "إنشاء اختبار", exact: true }).click();
  await expect.poll(() => bodies).toHaveLength(2);
  const body = bodies[1]!;
  expect(body.task).toBe("exam");
  expect(body.documentType).toBe("monthly_exam");
  expect(body.selection).toMatchObject({
    gradeId: "grade-08",
    subjectId: "science",
    semester: 1,
    assignmentId: "official-375efc827963afb6f9",
    unitId: "unit-01",
    lessonId: "lesson-01-01",
  });
  expect(body.config).toMatchObject({
    lessonIds: ["lesson-01-01"],
    target: 20,
    duration: 35,
    difficulty: "متوازن",
  });
  expect(forbidden).toEqual([]);
});

test("monthly route survives refresh and browser back/forward navigation", async ({ page }) => {
  test.skip(true, "Legacy grade/subject wizard selectors no longer match the content-first creation route; exam persistence is covered by new-teacher-journey.");
  let fetchCount = 0;
  await page.route("**/api/grounding/generate", async (route) => {
    fetchCount++;
    await route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({ error: "monthly_exam_disabled" }),
    });
  });

  await page.goto("/app/create/exam?documentType=monthly_exam");
  await reachMonthlyConfig(page);

  // Full page refresh: only the explicit route can restore the subtype.
  await page.reload();
  await expect(page).toHaveURL(/documentType=monthly_exam/u);
  await reachMonthlyConfig(page);

  // Browser history: bare exam URL clears it, back restores monthly.
  await page.goto("/app/create/exam");
  await expect(page).not.toHaveURL(/documentType=monthly_exam/u);
  await page.goBack();
  await expect(page).toHaveURL(/documentType=monthly_exam/u);
  await reachMonthlyConfig(page);

  // Forward to the bare URL must not inherit monthly from the previous entry.
  await page.goForward();
  await expect(page).not.toHaveURL(/documentType=monthly_exam/u);
  await selectPilotLesson(page);
  await page.getByRole("button", { name: "التالي", exact: true }).click();
  await expectExamTypeSelector(page);
  await expect(page.getByRole("button", { name: "إنشاء اختبار", exact: true })).toBeDisabled();
  expect(fetchCount).toBe(0);
});

test("generic exam selector writes the same documentType used by submit", async ({ page }) => {
  test.skip(true, "Legacy catalog-card selector was removed; the current monthly exam flow is exercised in new-teacher-journey.");
  const bodies: CapturedBody[] = [];
  await page.route("**/api/grounding/generate", async (route) => {
    bodies.push(route.request().postDataJSON() as CapturedBody);
    await route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({ error: "monthly_exam_disabled" }),
    });
  });

  await page.goto("/app");
  await page.getByRole("button", { name: "أدوات الإنشاء", exact: true }).click();
  await page.locator(".catalog-card").filter({ hasText: "اختبار" }).first().click();
  await selectPilotLesson(page);
  await page.getByRole("button", { name: "التالي", exact: true }).click();
  await expectExamTypeSelector(page);

  const monthlyRadio = page.getByRole("radio", { name: "اختبار شهري", exact: true });
  await monthlyRadio.focus();
  await expect(monthlyRadio).toBeFocused();
  await page.keyboard.press("Space");
  await expect(monthlyRadio).toBeChecked();
  await expect(page).toHaveURL(/documentType=monthly_exam/u);
  await expectExamTypeSelector(page, "اختبار شهري");

  await page.getByRole("button", { name: "إنشاء اختبار", exact: true }).click();
  await expect.poll(() => bodies).toHaveLength(1);
  expect(bodies[0]!.task).toBe("exam");
  expect(bodies[0]!.documentType).toBe("monthly_exam");
});

test("frozen worksheet submit still works without a document type", async ({ page }) => {
  test.skip(true, "Frozen prototype wizard is no longer the teacher-facing creation flow; worksheet creation is covered by creation-friction.");
  await page.goto("http://127.0.0.1:5188/app");
  await page.getByRole("button", { name: /الرياضيات الصف السابع/u }).click();
  await page.getByRole("button", { name: /الوحدة الثانية/u }).click();
  await page.getByRole("button", { name: /جمع الأعداد النسبية/u }).click();
  await page.getByRole("button", { name: "التالي", exact: true }).click();
  await page.locator(".task-card").first().click();
  await page.getByRole("button", { name: "إنشاء ورقة عمل", exact: true }).click();
  await expect(page.getByLabel("عنوان المستند")).toBeVisible();
  await expect(page.getByText("ملخص الاختبار", { exact: true })).toHaveCount(0);
  await expect(page.getByTestId("document-type-indicator")).toHaveCount(0);
  await expect(page.locator("img.assessment-exam-crest")).toHaveCount(0);
});

test("a generic bare exam still stops locally before any POST", async ({ page }) => {
  test.skip(true, "Legacy generic exam selector was removed; the current exam flow is exercised in new-teacher-journey.");
  const bodies: CapturedBody[] = [];
  await page.route("**/api/grounding/generate", async (route) => {
    bodies.push(route.request().postDataJSON() as CapturedBody);
    await route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: "unsupported_document_type" }) });
  });

  await page.goto("/app");
  await page.getByRole("button", { name: "أدوات الإنشاء", exact: true }).click();
  await page.locator(".catalog-card").filter({ hasText: "اختبار" }).first().click();
  await selectPilotLesson(page);
  await page.getByRole("button", { name: "التالي", exact: true }).click();
  await expect(page).not.toHaveURL(/documentType=/u);
  await expectExamTypeSelector(page);
  await expect(page.getByRole("button", { name: "إنشاء اختبار", exact: true })).toBeDisabled();

  // Future options remain disabled, so neither card can select or submit.
  await expect(page.getByRole("radio", { name: "اختبار نصفي", exact: true })).toBeDisabled();
  await expect(page.getByRole("radio", { name: "اختبار نهائي", exact: true })).toBeDisabled();
  await page.locator('[data-exam-type="midterm_exam"]').dispatchEvent("click");
  await page.locator('[data-exam-type="final_exam"]').dispatchEvent("click");
  await expect(page).not.toHaveURL(/documentType=/u);
  await expect(page.getByRole("button", { name: "إنشاء اختبار", exact: true })).toBeDisabled();
  expect(bodies).toEqual([]);
});
