import { chromium } from "playwright-core";

const account = JSON.stringify({
  id: "fixture-existing", email: "teacher@example.test", name: "أحمد", avatar: "", provider: "google",
  setup: { role: "school_teacher", school: "", step: 4, completed: true, resource: null, teachingPairs: ["g7/math", "g8/science"] },
});

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await ctx.addInitScript((acc) => localStorage.setItem("teacher-auth-fixture", acc), account);
const page = await ctx.newPage();
await page.goto("http://127.0.0.1:5173/app", { waitUntil: "networkidle" });
await page.waitForTimeout(800);

const box = async (sel) => {
  const el = page.locator(sel).first();
  if (!(await el.count())) return null;
  return await el.evaluate((n) => {
    const r = n.getBoundingClientRect();
    const cs = getComputedStyle(n);
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      padStart: cs.paddingInlineStart, padEnd: cs.paddingInlineEnd, marginStart: cs.marginInlineStart, marginEnd: cs.marginInlineEnd,
      dir: cs.direction, display: cs.display, bg: cs.backgroundColor };
  });
};

const sels = [".navigation.luxury-rail", "main.workspace", ".workspace .topbar", ".home-feature.lux-today", ".lux-today-main", ".lux-new", ".lux-recent", ".lux-library", ".lux-quick"];
for (const s of sels) console.log(s, JSON.stringify(await box(s)));
console.log("scrollWidth", await page.evaluate(() => document.documentElement.scrollWidth));
console.log("body dir", await page.evaluate(() => getComputedStyle(document.body).direction));
console.log("nav buttons", await page.locator(".navigation.luxury-rail .desktop-nav button").count());
await browser.close();
