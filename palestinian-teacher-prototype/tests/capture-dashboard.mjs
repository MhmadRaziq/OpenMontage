import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const fixture = JSON.stringify({
  id: "fixture-existing",
  email: "teacher@example.test",
  name: "أحمد",
  avatar: "",
  provider: "google",
  setup: {
    role: "school_teacher",
    school: "",
    step: 4,
    completed: true,
    resource: null,
    teachingPairs: ["g7/math", "g8/science"],
  },
});

const out = process.argv[2] || "reference/teachpad/comparison/palestinian-dashboard-1440.png";
mkdirSync("reference/teachpad/comparison", { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 2,
  locale: "ar",
});
await ctx.addInitScript((value) => {
  localStorage.setItem("teacher-auth-fixture", value);
}, fixture);
const page = await ctx.newPage();

const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`console: ${m.text()}`);
});

await page.goto("http://127.0.0.1:5173/app", { waitUntil: "networkidle" });
await page.waitForTimeout(1400);

const metrics = await page.evaluate(() => {
  const rect = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      w: Math.round(r.width),
      h: Math.round(r.height),
      x: Math.round(r.x),
      y: Math.round(r.y),
      radius: cs.borderRadius,
      position: cs.position,
    };
  };
  const rail = document.querySelector(".tp-rail");
  return {
    dir: document.documentElement.dir,
    title: document.title,
    page: document.querySelector(".workspace")?.getAttribute("data-workspace-page"),
    rail: rect(".tp-rail"),
    railCollapsed: rail ? Math.round(rail.getBoundingClientRect().width) : null,
    header: rect(".tp-header"),
    banner: rect(".tp-plan-banner"),
    greeting: rect(".tp-greeting"),
    h1: (() => {
      const el = document.querySelector(".tp-greeting h1");
      if (!el) return null;
      const cs = getComputedStyle(el);
      return { text: el.textContent?.trim().slice(0, 40), size: cs.fontSize, weight: cs.fontWeight, align: cs.textAlign };
    })(),
    mascot: rect(".tp-mascot"),
    ask: rect(".tp-ask-bar"),
    cardCount: document.querySelectorAll(".tp-stat-card").length,
    card: rect(".tp-stat-card"),
    recentRows: document.querySelectorAll(".tp-recent .resource-row").length,
    recentRow: rect(".tp-recent .resource-row"),
    quickCount: document.querySelectorAll(".tp-quick-card").length,
    quickCard: rect(".tp-quick-card"),
    order: [...document.querySelectorAll(".tp-home > *")].map((n) => n.className).slice(0, 10),
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});

await page.screenshot({ path: out, fullPage: false });
console.log(JSON.stringify({ metrics, errors }, null, 2));
await browser.close();
