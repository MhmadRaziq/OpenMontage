import { expect, test } from "@playwright/test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { textbookRepository } from "../../server/curriculum/textbook.ts";
import { defaultLimits, generateVisualArtifact, resolveVisualGrounding } from "../../server/curriculum/visual-pilot.ts";
import { mockAIProvider } from "../fixtures/visual-provider.ts";

test.use({ baseURL: "http://127.0.0.1:5243" });

test("visual draft opens in the existing editor from the scoped book and queues edits", async ({ page }) => {
  test.skip(true, "Legacy visual-draft wizard is not part of the current teacher creation flow; current document editing is covered by new-teacher-journey.");
  const repo = textbookRepository();
  const privateCache = mkdtempSync(join(tmpdir(), "visual-browser-"));
  let generationPosts = 0;
  let draftPosts = 0;
  let providerRequests = 0;
  page.on("request", (request) => { if (/api\.openai\.com/.test(request.url())) providerRequests++; });
  try {
    await page.route("**/api/curriculum/my-books", async (route) => {
      const response = await route.fetch();
      if (!response.ok()) return route.fulfill({ response });
      const body = await response.json();
      await route.fulfill({ status: 200, json: { ...body, pilot: { ...repo.index(true), visualPilot: true } } });
    });
    await page.route("**/api/curriculum/books/*/details", async (route) => {
      const response = await route.fetch();
      if (!response.ok() || !route.request().url().includes(repo.source.assignmentId)) return route.fulfill({ response });
      const body = await response.json();
      body.units[0].lessons[0].groundingReady = true;
      await route.fulfill({ status: 200, json: body });
    });
    await page.route("**/api/grounding/generate", async (route) => {
      const input = route.request().postDataJSON();
      expect(input.selection).toMatchObject({ assignmentId: repo.source.assignmentId, unitId: "unit-01", lessonId: "lesson-01-01" });
      expect(input.pages).toBeUndefined();
      const grounding = resolveVisualGrounding(input, true, repo);
      expect(grounding.provenance.physicalPages).toEqual([8, 9, 10, 11, 12, 13, 14]);
      const artifact = await generateVisualArtifact(grounding, mockAIProvider(), defaultLimits, () => {}, repo, {
        cache: privateCache, render: async (_pdf, number, folder) => join(folder, "stub-" + number),
      });
      generationPosts++;
      await route.fulfill({ json: artifact });
    });
    await page.route("**/api/grounding/artifacts/*", async (route) => {
      draftPosts++;
      const body = route.request().postDataJSON();
      expect(body.title).toBe("عنوان محرر");
      await route.fulfill({ json: { ok: true } });
    });
    await page.goto("/app/books");
    await page.getByRole("button", { name: "المتابعة بالحساب المحلي" }).click();
    await expect(page.getByRole("heading", { name: "كتبي", exact: true })).toBeVisible();
    const sessionResponse = await page.request.get("/api/local/session");
    expect(sessionResponse.status()).toBe(200);
    const session = await sessionResponse.json();
    const seeded = await page.request.post("/api/local/profile", {
      headers: { Origin: "http://127.0.0.1:5243" },
      data: { ...session.account.setup, teachingPairs: ["grade-08/science"] },
    });
    expect(seeded.status()).toBe(200);
    await page.reload();
    await page.locator(`.library-card[href*="${repo.source.assignmentId}"]`).click();
    const lessonActions = page.locator(".library-create").first();
    await lessonActions.locator("summary").click({ timeout: 8000 });
    await lessonActions.getByRole("button", { name: "إنشاء ورقة عمل" }).click();
    await expect(page.getByRole("heading", { name: "تخصيص ورقة العمل" })).toBeVisible();
    await page.getByRole("button", { name: "إنشاء ورقة عمل", exact: true }).click();
    await expect(page.getByText("مسودة بالذكاء الاصطناعي", { exact: true })).toBeVisible();
    await expect(page.locator(".teacher-notice")).toContainText(/صور الصفحات/);
    await page.getByRole("textbox", { name: "عنوان المستند" }).fill("عنوان محرر");
    await expect.poll(() => draftPosts).toBe(1);
    await expect(page.locator(".save-status")).toHaveText("تم الحفظ");
    expect(generationPosts).toBe(1);
    expect(providerRequests).toBe(0);
  } finally {
    rmSync(privateCache, { recursive: true, force: true });
  }
});
