import { expect, test, type Page } from "@playwright/test";
import { initialState } from "../../src/lib/storage";

const base = "http://127.0.0.1:5243";
const pilot = "official-375efc827963afb6f9";
const teacherA = "local-teacher-1";
const teacherB = "local-teacher-2";
const science8 = "grade-08/science";
test.use({ baseURL: base });

async function switchTo(page: Page, id: string) {
  await page.locator(".local-account-switcher summary").click();
  await page.getByRole("button", { name: id, exact: true }).click();
  await expect(page.locator(".local-account-switcher summary")).toContainText(id);
  await expect(page.getByRole("heading", { name: "كتبي", exact: true })).toBeVisible();
}

test("SQLite profile, protected reader, user switching and active scope are independent of browser storage", async ({ page, context }) => {
  const cards = page.locator(".library-card");
  const requests: string[] = [];
  page.on("request", (request) => {
    if (/api\.openai\.com|supabase\./.test(request.url())) requests.push(request.url());
  });
  await page.goto("/books");
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByRole("button", { name: "المتابعة بالحساب المحلي" }).click();
  await expect(page.getByRole("heading", { name: "كتبي", exact: true })).toBeVisible();
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText("الصف الثامن");
  await expect(page.getByRole("combobox", { name: "صفوفي" })).toHaveCount(0);
  await expect(cards.filter({ hasText: "الرياضيات" })).toHaveCount(0);

  const cookieA = (await context.cookies()).find((cookie) => cookie.name === "teacher_local_session")!;
  expect(cookieA.httpOnly).toBe(true);
  expect(cookieA.sameSite).toBe("Strict");
  await cards.first().click();
  await expect(page).toHaveURL(new RegExp(pilot));
  await expect(page.locator(".library-unit").first()).toHaveAttribute("open", "");
  await page.getByRole("button", { name: "فتح في الكتاب" }).first().click();
  await expect(page.getByAltText("صفحة الكتاب 8", { exact: true })).toBeVisible();
  const details = await page.request.get(`/api/curriculum/books/${pilot}/details`);
  const metadata = await details.json();
  expect(metadata.units).toHaveLength(4);
  expect(metadata.units.flatMap((unit: { lessons: unknown[] }) => unit.lessons)).toHaveLength(13);
  const pdf = await page.request.get(`/api/curriculum/books/${pilot}/pdf`, { headers: { Range: "bytes=0-4" } });
  expect(pdf.status()).toBe(206);
  expect(await pdf.text()).toBe("%PDF-");
  const generation = { selection: { assignmentId: pilot, gradeId: "8", subjectId: "science", semester: 1 } };
  expect((await page.request.post("/api/grounding/generate", { data: generation })).status()).toBe(403);

  const oldTab = await context.newPage();
  await oldTab.goto("/app/books/" + pilot + "?page=8");
  await expect(oldTab.getByAltText("صفحة الكتاب 8", { exact: true })).toBeVisible();
  await switchTo(page, teacherB);
  await expect(cards.first()).toContainText("الصف السابع");
  await expect(cards.filter({ hasText: "الصف الثامن" })).toHaveCount(0);
  await expect(oldTab.getByRole("heading", { name: "الكتاب غير متوفر حاليا" })).toBeVisible();
  await expect(oldTab.getByAltText("صفحة الكتاب 8", { exact: true })).toHaveCount(0);
  await oldTab.close();
  expect((await page.request.get("/api/local/session", { headers: { "X-Teacher-Context": teacherA } })).status()).toBe(401);
  expect((await page.request.get("/api/local/session", { headers: { Cookie: cookieA.name + "=" + cookieA.value } })).status()).toBe(401);
  for (const action of ["details", "page?number=8", "pdf", "cover"]) {
    const denied = await page.request.get(`/api/curriculum/books/${pilot}/${action}`);
    expect(denied.status()).toBe(404);
  }
  expect((await page.request.post("/api/grounding/generate", { data: generation })).status()).toBe(403);
  await page.goto("/app/books/" + pilot);
  await expect(page.getByRole("heading", { name: "الكتاب غير متوفر حاليا" })).toBeVisible();

  await switchTo(page, "local-teacher-3");
  await expect(cards.first()).toContainText("تطبيقات الهواتف الذكية (اختبار)");
  await expect(cards).toHaveCount(1);
  await expect(cards.filter({ hasText: /كهرباء السيارات|التبريد والتكييف/ })).toHaveCount(0);
  await switchTo(page, "local-teacher-empty");
  await expect(page.getByRole("heading", { name: "لنجهز كتبك أولا" })).toBeVisible();
  await expect(cards).toHaveCount(0);
  await page.getByRole("button", { name: "إعداد موادي" }).click();
  await expect(page).toHaveURL(/\/onboarding\?teaching=1$/);
  await expect(page.getByRole("heading", { name: "ما الصف الذي تدرسه؟" })).toBeVisible();

  await switchTo(page, teacherA);
  const current = (await (await page.request.get("/api/local/session")).json()).account.setup;
  const edit = (pairs: string[]) => page.request.post("/api/local/profile", {
    headers: { Origin: base }, data: { ...current, teachingPairs: pairs },
  });
  expect((await edit([science8, "grade-08/invalid-subject"])).status()).toBe(400);

  const fixture = initialState();
  fixture.artifacts = [{ ...fixture.artifacts[0], title: "مورد سابق محفوظ", saved: true }];
  await page.evaluate((state) => localStorage.setItem("teacher-prototype-v2:local-teacher-1", JSON.stringify(state)), fixture);
  expect((await edit([science8, "grade-07/science", "grade-08/technology"])).status()).toBe(200);
  await page.reload();
  const grades = page.getByRole("combobox", { name: "صفوفي" });
  await expect(grades.locator("option")).toHaveText(["الصف السابع", "الصف الثامن"]);
  const selected = page.waitForResponse((response) => response.url().endsWith("/api/local/active-scope") && response.status() === 200);
  await grades.selectOption({ label: "الصف الثامن" });
  await selected;
  await page.evaluate(() => localStorage.removeItem("teacher-last-books-scope:local-teacher-1"));
  await page.reload();
  await expect(grades.locator("option:checked")).toHaveText("الصف الثامن");
  await expect(page.getByRole("group", { name: "موادي" }).getByRole("button", { name: "التكنولوجيا" })).toBeVisible();
  expect((await (await page.request.get("/api/local/session")).json()).activeScope).toBe(JSON.stringify(["grade-08", null, null]));

  expect((await edit(["grade-07/science"])).status()).toBe(200);
  await page.reload();
  await expect(cards.first()).toContainText("الصف السابع");
  expect((await page.request.get(`/api/curriculum/books/${pilot}/pdf`)).status()).toBe(404);
  await page.getByRole("complementary", { name: "التنقل الرئيسي" }).getByRole("button", { name: "المحفوظات" }).click();
  await expect(page.getByText("مورد سابق محفوظ", { exact: true })).toHaveCount(0);
  const ownedArtifacts = await (await page.request.get("/api/grounding/artifacts")).json();
  expect(ownedArtifacts.some((artifact: { title?: string }) => artifact.title === "مورد سابق محفوظ")).toBe(false);
  expect(requests).toEqual([]);
});
