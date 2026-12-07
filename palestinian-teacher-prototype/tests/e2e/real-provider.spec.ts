import { expect, test } from "@playwright/test";
import type { State } from "../../src/types.ts";
const tasks = [
  { type: "worksheet", action: "إنشاء ورقة عمل", count: 10 },
  { type: "exam", action: "إنشاء اختبار", count: 14 },
  { type: "lesson_plan", action: "إنشاء تحضير درس", count: 0 },
] as const;

for (const [index, task] of tasks.entries()) {
  test(`HTTP generation with fixture model — ${task.type}`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("http://127.0.0.1:5189/app");
    await page.getByRole("button", { name: "متابعة", exact: true }).click();
    await page.locator(".task-card").nth(index).click();
    if (task.type === "exam")
      await page.getByLabel("طرح الأعداد النسبية", { exact: true }).check();
    await page.getByRole("button", { name: task.action, exact: true }).click();
    await expect(page.getByLabel("عنوان المستند")).toBeVisible();
    const state = await page.evaluate(
      (): State => JSON.parse(localStorage.getItem("teacher-prototype-v2")!),
    );
    const artifact = state.artifacts[0];
    expect(state.remaining).toBe(7);
    expect(artifact.generationMeta?.mode).toBe("real");
    expect(artifact.generationMeta?.sourceEditionIds).toEqual([
      "synthetic-math7-s1-u2-v1",
    ]);
    expect(artifact.generationMeta?.sourceLessonIds).toEqual(
      task.type === "exam" ? ["rational-0", "rational-1"] : ["rational-0"],
    );
    expect(artifact.questions).toHaveLength(task.count);
    if (task.count) {
      const first = page.locator(".question").first();
      const id = await first.getAttribute("data-question");
      await first.hover();
      await first.getByRole("button", { name: "تعديل", exact: true }).click();
      await page
        .getByLabel("نص السؤال", { exact: true })
        .fill("سؤال محرر للعرض");
      await page
        .getByRole("tab", { name: "نموذج الإجابة", exact: true })
        .click();
      await expect(first).toHaveAttribute("data-question", id!);
      await expect(first.locator(".teacher-answer")).toHaveText("5");
      await page
        .getByRole("button", { name: "طباعة / حفظ PDF", exact: true })
        .click();
      await expect(
        page.getByRole("dialog").getByRole("button", { name: /نسخة الطالب/ }),
      ).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".preview-sheet")).not.toContainText(
        "تحقق من الإشارة",
      );
    } else
      await expect(
        page.getByLabel("الأهداف التعليمية", { exact: true }),
      ).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test("HTTP rejects a lesson outside the pilot without saving or charging", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:5189/app");
  await page.getByRole("button", { name: /العلوم الصف الثامن/ }).click();
  await page.getByRole("button", { name: /الوحدة الأولى/ }).click();
  await page.getByRole("button", { name: /أجزاء الخلية/ }).click();
  await page.getByRole("button", { name: "التالي", exact: true }).click();
  await page.locator(".task-card").first().click();
  await page.getByLabel("عدد اختيار من متعدد", { exact: true }).fill("6");
  await page
    .getByRole("button", { name: "إنشاء ورقة عمل", exact: true })
    .click();
  await expect(
    page.getByText("هذا الدرس خارج نطاق التجربة، أو أن مصدره غير متاح."),
  ).toBeVisible();
  await expect(
    page.getByLabel("عدد اختيار من متعدد", { exact: true }),
  ).toHaveValue("6");
  await expect(
    page.getByRole("button", { name: "إعادة المحاولة", exact: true }),
  ).toBeVisible();
  const state = await page.evaluate(
    (): State => JSON.parse(localStorage.getItem("teacher-prototype-v2")!),
  );
  expect(state.remaining).toBe(8);
  expect(state.artifacts).toHaveLength(3);
});
