import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test.beforeEach(async ({ page }) => {
  await page.route(/api\.openai\.com|\/api\/generat/, (route) => route.abort());
});

async function finishOnboarding(page: import('@playwright/test').Page) {
  const fields=page.locator('fieldset.onboard-fields');
  await page.getByRole('button',{name:'الصف السابع',exact:true}).click();
  await page.getByRole('button',{name:'متابعة',exact:true}).click();
  const branch=fields.locator('.onboard-option').first();
  if(await branch.count())await branch.click();
  const specialization=fields.locator('.onboard-chip').first();
  if(await specialization.count())await specialization.click();
  await page.getByRole('button',{name:'متابعة',exact:true}).click();
  await fields.getByRole('group',{name:'المواد'}).locator('.onboard-chip').first().click();
  await page.getByRole('button',{name:'متابعة',exact:true}).click();
  await page.getByRole('button',{name:'سنوي (الفصلان)',exact:true}).click();
  await page.getByRole('button',{name:'متابعة',exact:true}).click();
  await page.getByRole('button',{name:'ابدأ الآن',exact:true}).click();
}

test("landing links and unauthenticated routes use login", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "تسجيل الدخول" })).toHaveAttribute("href", "/login");
  await expect(page.getByRole("link", { name: "ابدأ مجاناً" }).first()).toHaveAttribute("href", "/login");
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/app/create/exam");
  await expect(page).toHaveURL(/\/login\?next=%2Fapp%2Fcreate%2Fexam$/);
  await expect(page.getByRole("button", { name: "المتابعة باستخدام Google" })).toBeEnabled();
  await expect(page.getByRole("heading", { name: "مرحبا بك" })).toBeVisible();
});

test("new Google fixture account, saved steps, deep link, Account, logout and returning login", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "المتابعة باستخدام Google" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await expect(page.getByRole("heading",{name:"ما الصف الذي تدرسه؟"})).toBeVisible();
  await finishOnboarding(page);
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "مرحباً محمد أحمد" })).toBeVisible();
  await page.getByRole("button", { name: "قائمة الملف الشخصي" }).click();
  await page.getByRole("button", { name: "الحساب", exact: true }).click();
  await expect(page.getByText("teacher@example.test")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "طبيعة العمل" })).toHaveValue("school_teacher");
  await expect(page.getByRole("textbox", { name: /اسم المدرسة/ })).toHaveValue("");
  await page.getByRole("textbox", { name: /اسم المدرسة/ }).fill("مدرسة الزيتون");
  await page.getByRole("combobox", { name: "طبيعة العمل" }).selectOption("private_teacher");
  await page.getByRole("textbox", { name: /اسم المدرسة/ }).fill("مدرسة الأمل");
  await page.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(page.getByRole("status").filter({ hasText: "تم حفظ التغييرات" })).toBeVisible();
  await page.getByRole("button", { name: "تسجيل الخروج", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole("button", { name: "المتابعة باستخدام Google" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/app$/);
  await page.reload();
  await expect(page.getByRole("heading", { name: "مرحباً محمد أحمد" })).toBeVisible();
  await page.getByRole("button", { name: "قائمة الملف الشخصي" }).click();
  await page.getByRole("button", { name: "الحساب", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "طبيعة العمل" })).toHaveValue("private_teacher");
  await expect(page.getByRole("textbox", { name: /اسم المدرسة/ })).toHaveValue("مدرسة الأمل");
});

test("email code, invalid OTP, resend cooldown, all skips, returning email session", async ({ page }) => {
  await page.clock.install();
  await page.goto("/auth/callback?error=denied&error_description=private-detail");
  await expect(page.getByRole("alert")).toContainText("تعذر تسجيل الدخول باستخدام Google");
  await expect(page).not.toHaveURL(/private-detail/);
  const enterEmail = async () => {
    await page.getByRole("textbox", { name: "البريد الإلكتروني" }).fill("new@example.test");
    await page.getByRole("button", { name: "أرسل رمز الدخول" }).click();
  };
  await enterEmail();
  await expect(page.getByRole("status")).toContainText("أرسلنا رمز الدخول");
  const resend = page.getByRole("button", { name: /إعادة إرسال الرمز/ });
  await expect(resend).toBeDisabled();
  await page.clock.fastForward(61_000);
  await expect(resend).toBeEnabled();
  await resend.click();
  await expect(resend).toBeDisabled();
  const otp = page.getByRole("textbox", { name: "رمز الدخول" });
  await otp.fill("000000");
  await page.getByRole("button", { name: "تأكيد" }).click();
  await expect(page.getByRole("alert")).toContainText("الرمز غير صحيح");
  await otp.fill("١٢٣٤٥٦");
  await expect(otp).toHaveValue("123456");
  await page.getByRole("button", { name: "تأكيد" }).click();
  await finishOnboarding(page);
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: /مرحب/ })).toBeVisible();
  await page.getByRole("button", { name: "قائمة الملف الشخصي" }).click();
  await page.getByRole("button", { name: "تسجيل الخروج" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await enterEmail();
  await otp.fill("123456");
  await page.getByRole("button", { name: "تأكيد" }).click();
  await expect(page).toHaveURL(/\/app$/);
});

for (const [width, height] of [[390, 844], [412, 915], [1440, 900]]) {
  test(`auth screens fit ${width} × ${height} in RTL`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const fit = async () => expect(await page.evaluate(() => ({
      rtl: document.documentElement.dir, fits: document.documentElement.scrollWidth <= innerWidth,
      shadda: document.body.innerText.includes("\u0651"),
    }))).toEqual({ rtl: "rtl", fits: true, shadda: false });
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "مرحبا بك" })).toBeVisible();
    await fit();
    await page.getByRole("button", { name: "المتابعة باستخدام Google" }).click();
    await expect(page.getByRole("heading", { name: "ما الصف الذي تدرسه؟" })).toBeVisible();
    await fit();
    await finishOnboarding(page);
    await fit();
    await expect(page).toHaveURL(/\/app$/);
    expect(errors).toEqual([]);
  });
}
