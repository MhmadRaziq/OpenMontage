import { expect, test } from "@playwright/test";

test.use({ baseURL: "http://127.0.0.1:5191" });

test("developer previews show exact spans, while teacher Books and artifacts show metadata only", async ({ page }) => {
  const modelRequests: string[] = [];
  page.on("request", (request) => {
    if (/\/api\/generate|api\.openai\.com/.test(request.url())) modelRequests.push(request.url());
  });

  await page.goto("/dev/curriculum");
  await expect(page.getByRole("heading", { name: "Curriculum Inspector" })).toBeVisible();
  await page.getByRole("button", { name: "Inspect source" }).click();
  await expect(page.getByText(/pilot-span-1 · Reviewed · Synthetic/)).toBeVisible();
  await expect(page.getByText(/تدريب إضافي: -3 \+ 7/)).toBeVisible();
  await expect(page.getByText(/نطرح عدداً بإضافة/)).toHaveCount(0);
  await page.getByRole("combobox", { name: "Lesson", exact: true }).selectOption("rational-1");
  await page.getByRole("button", { name: "Inspect source" }).click();
  await expect(page.getByText(/نطرح عدداً بإضافة/)).toBeVisible();
  await expect(page.getByText(/تدريب إضافي: -3 \+ 7/)).toHaveCount(0);

  await page.getByRole("link", { name: "Preview generation" }).click();
  await page.getByRole("button", { name: "Build preview" }).click();
  await expect(page.getByText(/Lessons included 1/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Expected output schema" })).toBeVisible();
  await page.getByRole("combobox", { name: "Task", exact: true }).selectOption("exam");
  await page.getByRole("checkbox", { name: "طرح الأعداد النسبية", exact: true }).check();
  await page.getByRole("button", { name: "Build preview" }).click();
  await expect(page.getByText(/Lessons included 2/)).toBeVisible();
  await expect(page.getByText(/pilot-span-2/)).toBeVisible();
  await expect(page.getByText(/pilot-span-3/)).toHaveCount(0);
  await page.getByRole("combobox", { name: "Task", exact: true }).selectOption("lesson_plan");
  await page.getByRole("button", { name: "Build preview" }).click();
  await expect(page.getByText(/Lessons included 1/)).toBeVisible();
  await expect(page.getByText(/"sectionCount": 9/)).toBeVisible();

  const privateFile = await page.request.get("/content/palestine/private-sources.json");
  expect(privateFile.status()).toBe(403);
  const rawFile = await page.request.get("/content/palestine/grade-07/mathematics/semester-01/sources/rational-0.txt");
  expect(rawFile.status()).toBe(403);

  await page.goto("/app/books");
  await expect(page.getByRole("heading",{name:"كتبي",exact:true})).toBeVisible();
  const cards=page.locator(".library-card");
  await expect(cards.first()).toBeVisible();
  const path=await cards.first().getAttribute("href");
  await cards.first().click();
  const bookId=decodeURIComponent(new URL(path!,page.url()).pathname.split("/").at(-1)!);
  await expect(page.getByRole("heading").filter({hasText:/رياضيات|علوم/}).first()).toBeVisible();
  const details=await page.request.get(`/api/curriculum/books/${encodeURIComponent(bookId)}/details`,{headers:{"x-local-teacher-fixture":encodeURIComponent(JSON.stringify({id:"fixture-existing",teachingPairs:["g7/math","g8/science"]}))}});
  expect(details.status()).toBe(200);
  expect(JSON.stringify(await details.json())).not.toContain('"text":');
  expect(modelRequests).toEqual([]);
});

test("master inspector preserves evidence and teacher catalog publishes metadata only", async ({ page }) => {
  await page.goto("/dev/curriculum");
  await page.getByRole("button", { name: "عرض الفهرس الرئيسي" }).click();
  const inspector = page.getByRole("region", { name: "فهرس المنهاج الفلسطيني" });
  await inspector.getByRole("combobox", { name: "الصف", exact: true }).selectOption("grade-12");
  await inspector.getByRole("combobox", { name: "الفرع", exact: true }).selectOption("scientific");
  await inspector.getByRole("combobox", { name: "الفصل الدراسي", exact: true }).selectOption("unknown");
  await inspector.getByRole("combobox", { name: "المادة", exact: true }).selectOption("physics");
  await expect(inspector.getByRole("heading", { name: "الفيزياء", exact: true })).toBeVisible();
  await expect(inspector.getByText("unverified_for_commercial_ai_use")).toBeVisible();
  await expect(inspector.getByText("SHA-256", { exact: true })).toBeVisible();

  for (const path of ["TEACHER-SELECTION-TREE.json", "CURRENT-CURRICULUM-TREE.json", "catalog.json"]) {
    const response = await page.request.get("/curriculum/" + path);
    expect(response.headers()["content-type"]).not.toContain("application/json");
  }
  expect((await page.request.get("/api/curriculum/my-books")).status()).toBe(401);
  expect((await page.request.get("/curriculum-production/ALL-KNOWN-CURRICULUM-TREE.json")).status()).toBe(403);
  const raw = await page.request.get("/curriculum-ingestion/curriculum-master.json");
  expect(raw.status()).toBe(403);
});

test("official map inspector shows the exact Industrial specialization and semester assignment", async ({ page }) => {
  await page.goto("/dev/curriculum");
  await page.getByRole("button", { name: "خريطة المنهاج الرسمية" }).click();
  const map = page.getByRole("region", { name: "فهرس المنهاج الفلسطيني" });
  await map.getByRole("combobox", { name: "الصف", exact: true }).selectOption("grade-11");
  await map.getByRole("combobox", { name: "الفرع", exact: true }).selectOption("industrial");
  await map.getByRole("combobox", { name: "التخصص", exact: true }).selectOption({ label: "تطبيقات الهواتف الذكية" });
  await map.getByRole("combobox", { name: "الفصل الدراسي", exact: true }).selectOption("1");
  await map.getByRole("combobox", { name: "المادة", exact: true }).selectOption({ label: "تطبيقات الهواتف الذكية" });
  await expect(map.getByText("CURRENT_UNCONFIRMED", { exact: true })).toBeVisible();
  await expect(map.getByRole("listitem").filter({ hasText: "تطبيقات الهواتف الذكية" })).toContainText("ملف متحقق منه");
  expect((await page.request.get("/curriculum-map/ALL-KNOWN-CURRICULUM-TREE.json")).status()).toBe(403);
});
