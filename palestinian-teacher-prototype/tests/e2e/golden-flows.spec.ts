import { reviewOutput } from "../fixtures/review-output";
import { test } from "@playwright/test";
import { mkdirSync } from "node:fs";
test("teacher golden flows, print, persistence, quota and responsive", async ({
  page,
}) => {
  test.skip(true, "Legacy multi-step editor selectors are superseded by current creation-friction and new-teacher-journey coverage.");
  const directory = reviewOutput("../prototype-review");
  mkdirSync(directory, { recursive: true });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const check = (condition: boolean, label: string) => {
    if (!condition) throw new Error(label);
  };
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const nav = async (destination: string) => {
    const mobile = (page.viewportSize()?.width ?? 1440) <= 850;
    if (!mobile) {
      await page
        .getByRole("navigation", { name: "التنقل الرئيسي" })
        .getByRole("button", { name: destination, exact: true })
        .click();
      return;
    }
    const bottom = page.getByRole("navigation", { name: "التنقل على الجوال" });
    if (destination === "الرئيسية" || destination === "آخر الأعمال") {
      await bottom
        .getByRole("button", {
          name: destination === "آخر الأعمال" ? "أعمالي" : destination,
          exact: true,
        })
        .click();
    } else {
      await bottom.getByRole("button", { name: "المزيد", exact: true }).click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: destination, exact: true })
        .click();
    }
  };
  const snapshot = (name: string) =>
    page.screenshot({
      path: `${directory}/${name}.png`,
      fullPage: true,
    });
  const stored = () =>
    page.evaluate(() =>
      JSON.parse(localStorage.getItem("teacher-prototype-v2")!),
    );
  await page.goto("/app");
  await page.getByRole("heading", { name: "مرحباً أحمد" }).waitFor();
  await snapshot("01-home-desktop");
  await page.getByRole("button", { name: /الرياضيات الصف السابع/ }).click();
  await page.getByRole("button", { name: /الوحدة الثانية/ }).click();
  await page.getByRole("button", { name: /جمع الأعداد النسبية/ }).click();
  await snapshot("02-curriculum-selector");
  await button("التالي").click();
  await snapshot("03-task-selection");
  await page.locator(".task-card").first().click();
  await snapshot("04-worksheet-config");
  await button("إنشاء ورقة عمل").click();
  await page.getByLabel("عنوان المستند").waitFor();
  await page.locator(".question").first().hover();
  await page
    .locator(".question")
    .first()
    .getByRole("button", { name: "تعديل", exact: true })
    .click();
  await page
    .getByLabel("نص السؤال", { exact: true })
    .fill("احسب ثم وضح خطوات الحل المعدلة.");
  await page.getByLabel("العلامة", { exact: true }).fill("3");
  await button("تم التعديل").click();
  const worksheetTotal = await page.locator(".paper-divider").innerText();
  for (const name of ["نموذج الإجابة", "سلم التصحيح", "نسخة الطالب"]) {
    await page.getByRole("tab", { name, exact: true }).click();
    check(
      (await page.locator(".paper-divider").innerText()) === worksheetTotal,
      "Worksheet totals stay linked",
    );
  }
  check(
    !(await page
      .locator(".screen-only")
      .innerText()
      .then((t) => t.includes("حل صحيح مع تفسير"))),
    "Student DOM excludes rubrics",
  );
  await button("حفظ").click();
  await snapshot("05-worksheet-editor");
  await page.evaluate(() => {
    let calls = 0;
    document.body.dataset.printCalls = "0";
    window.print = () => {
      document.body.dataset.printCalls = String(++calls);
    };
  });
  await button("طباعة / حفظ PDF").click();
  await button("طباعة النسخة المحددة").click();
  check(
    (await page.locator("body").getAttribute("data-print-calls")) === "1",
    "Print invokes browser print",
  );
  await page.emulateMedia({ media: "print" });
  check(await page.locator(".navigation").isHidden(), "Print hides navigation");
  check(
    (await page.locator(".question-editor").count()) === 0,
    "No active editing fields before print",
  );
  check(
    !(await page
      .locator(".print-only .print-document")
      .innerText()
      .then((t) => t.includes("حل صحيح مع تفسير"))),
    "Student print excludes rubric",
  );
  await page.pdf({
    path: `${directory}/student-worksheet.pdf`,
    format: "A4",
  });
  await page.emulateMedia({ media: "screen" });
  await page.waitForTimeout(200);
  check((await stored()).remaining === 7, "New worksheet spends exactly once");
  await page.reload();
  await nav("المحفوظات");
  await page.locator(".resource-open").first().click();
  check(
    (await page.locator(".question").first().innerText()).includes("المعدلة"),
    "Question edits and Saved survive reload",
  );
  check(
    (await stored()).remaining === 7,
    "Opening and printing do not spend allowance",
  );
  await button("الرئيسية").click();
  await button("متابعة").click();
  await page.locator(".task-card").nth(1).click();
  await page.getByLabel("طرح الأعداد النسبية", { exact: true }).check();
  await page.getByLabel("عدد أسئلة قصيرة", { exact: true }).fill("1");
  check(await button("إنشاء اختبار").isDisabled(), "18/20 blocks generation");
  await snapshot("06-exam-config-mismatch");
  await page.getByLabel("عدد أسئلة قصيرة", { exact: true }).fill("2");
  check(await button("إنشاء اختبار").isEnabled(), "20/20 enables generation");
  await button("إنشاء اختبار").click();
  await page.getByLabel("عنوان المستند").waitFor();
  await snapshot("07-exam-editor");
  check(
    (await stored()).artifacts[0].scope.lessonIds.length === 2,
    "Multi-lesson exam scope is snapshotted",
  );
  await page.locator(".question").first().hover();
  await page
    .locator(".question")
    .first()
    .getByRole("button", { name: "تعديل", exact: true })
    .click();
  await page.getByLabel("العلامة", { exact: true }).fill("2");
  await button("تم التعديل").click();
  const examTotal = await page.locator(".paper-divider").innerText();
  for (const name of ["نموذج الإجابة", "سلم التصحيح", "نسخة الطالب"]) {
    await page.getByRole("tab", { name, exact: true }).click();
    check(
      (await page.locator(".paper-divider").innerText()) === examTotal,
      "Edited exam marks stay synchronized",
    );
  }
  await page.emulateMedia({ media: "print" });
  await page.pdf({
    path: `${directory}/student-exam.pdf`,
    format: "A4",
  });
  await page.emulateMedia({ media: "screen" });
  await button("الرئيسية").click();
  await button("متابعة").click();
  await page.locator(".task-card").nth(2).click();
  await page.locator("select").selectOption("تعلم تعاوني");
  await button("إنشاء تحضير درس").click();
  await page.getByLabel("الأهداف التعليمية", { exact: true }).waitFor();
  await page
    .getByLabel("الأهداف التعليمية", { exact: true })
    .fill("أن يفسر الطالب جمع الأعداد باستخدام خط الأعداد.");
  await snapshot("08-lesson-plan");
  await page.waitForTimeout(200);
  check(
    (await stored()).remaining === 5,
    "Three successes spend three creations",
  );
  await page.reload();
  await nav("آخر الأعمال");
  await snapshot("09-resources");
  await page.locator(".resource-open").first().click();
  check(
    (
      await page.getByLabel("الأهداف التعليمية", { exact: true }).inputValue()
    ).includes("خط الأعداد"),
    "Preparation edits survive reload",
  );
  await nav("الإعدادات");
  await snapshot("10-account");
  await nav("الاشتراك");
  const subscribe = page
    .locator(".plans-grid")
    .getByRole("button", { name: "الاشتراك", exact: true });
  await subscribe.click();
  await page.keyboard.press("Escape");
  check(
    await subscribe.evaluate((b) => b === document.activeElement),
    "Dialog restores focus",
  );
  for (const [width, height] of [
    [390, 844],
    [768, 1024],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    check(
      (await page.locator("html").getAttribute("dir")) === "rtl",
      "Root stays RTL",
    );
    for (const destination of ["الرئيسية", "آخر الأعمال", "الإعدادات"]) {
      await nav(destination);
      check(
        !(await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )),
        `${destination} overflow at ${width}`,
      );
    }
    await button("الرئيسية").click();
    if (width === 390) await snapshot("11-home-mobile");
    await nav("آخر الأعمال");
    await page
      .locator(".resource-open")
      .filter({ hasText: "ورقة عمل" })
      .first()
      .click();
    check(
      !(await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      )),
      `Editor overflow at ${width}`,
    );
    await snapshot(`${width}-editor`);
    if (width === 390) await snapshot("12-editor-mobile");
  }
  await button("الرئيسية").click();
  await button("متابعة").click();
  await page.locator(".task-card").first().click();
  await page.locator("summary").click();
  await page.getByLabel("محاكاة فشل الإنشاء للاختبار", { exact: true }).check();
  await button("إنشاء ورقة عمل").click();
  await button("إعادة المحاولة").waitFor();
  check((await stored()).remaining === 5, "Failure costs nothing");
  await snapshot("generation-failure");
  await button("إعادة المحاولة").click();
  await page.getByLabel("عنوان المستند").waitFor();
  check((await stored()).remaining === 4, "Retry spends once");
  const original = await page.evaluate(() =>
    localStorage.getItem("teacher-prototype-v2"),
  );
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("teacher-prototype-v2")!);
    s.remaining = 0;
    localStorage.setItem("teacher-prototype-v2", JSON.stringify(s));
  });
  await page.reload();
  await button("متابعة").click();
  await page.locator(".task-card").first().click();
  await page.getByLabel("عدد اختيار من متعدد", { exact: true }).fill("6");
  await button("إنشاء ورقة عمل").click();
  await page
    .getByRole("heading", {
      name: "انتهت عمليات الإنشاء المجانية",
      exact: true,
    })
    .waitFor();
  await snapshot("zero-allowance");
  await page.keyboard.press("Escape");
  check(
    (await page
      .getByLabel("عدد اختيار من متعدد", { exact: true })
      .inputValue()) === "6",
    "Paywall preserves config",
  );
  await nav("آخر الأعمال");
  check(
    (await page.locator(".resource-open").count()) > 0,
    "Previous resources unlocked at zero",
  );
  await page.evaluate(
    (value) => localStorage.setItem("teacher-prototype-v2", value!),
    original,
  );
  await page.reload();
  check(errors.length === 0, `Runtime errors: ${errors.join(", ")}`);
});
