import { chromium } from "playwright-core";

const account = JSON.stringify({
  id: "fixture-existing", email: "teacher@example.test", name: "أحمد", avatar: "", provider: "google",
  setup: { role: "school_teacher", school: "", step: 4, completed: true, resource: null, teachingPairs: ["g7/math", "g8/science"] },
});

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await ctx.addInitScript((acc) => {
  localStorage.setItem("teacher-auth-fixture", acc);
}, account);
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
await page.goto("http://127.0.0.1:5173/app", { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.screenshot({ path: process.argv[2] || "/tmp/app-before.png" });
console.log("title:", await page.title());
console.log("errors:", errors.slice(0, 5));
console.log("nav items:", await page.locator(".navigation nav.desktop-nav button").allInnerTexts());
console.log("body preview:", (await page.locator("body").innerText()).slice(0, 500).replace(/\n/g, " | "));
await browser.close();
