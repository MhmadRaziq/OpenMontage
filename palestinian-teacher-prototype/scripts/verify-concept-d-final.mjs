import { chromium } from "playwright-core";
import fs from "fs";

const BASE = "http://127.0.0.1:5188";
const OUT = "/Users/mac/OpenMontage/palestinian-teacher-prototype/screenshots";

fs.mkdirSync(OUT, { recursive: true });

const errors = { pageerrors: 0, consoleErrors: [] };

const box = (b) =>
  b
    ? { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), right: +(b.x + b.width).toFixed(1) }
    : null;

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });

  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") {
      errors.consoleErrors.push(`[${msg.type()}] ${msg.text()}`);
    }
  });
  page.on("pageerror", (err) => {
    errors.pageerrors++;
    errors.consoleErrors.push(`[pageerror] ${err.message}`);
  });

  await page.goto(`${BASE}/dev/dashboard-concept-d`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  await page.mouse.move(20, 20);

  const rail = page.locator(".concept-d-rail");
  const hero = page.locator(".concept-d-hero-surface");
  const recent = page.locator(".concept-d-recent-list");
  const materials = page.locator(".concept-d-materials");
  const topbar = page.locator(".concept-d-topbar");
  const main = page.locator(".concept-main");

  const railBox = box(await rail.boundingBox());
  const heroBox = box(await hero.boundingBox());
  const recentBox = box(await recent.boundingBox());
  const materialsBox = box(await materials.boundingBox());
  const topbarBox = box(await topbar.boundingBox());
  const mainBox = box(await main.boundingBox());
  const vw = 1440;

  const navCount = await page.locator(".concept-d-rail .concept-nav-item-d").count();
  const navSizes = [];
  for (let i = 0; i < navCount; i++) {
    const b = await page.locator(".concept-d-rail .concept-nav-item-d").nth(i).boundingBox();
    navSizes.push(box(b));
  }
  const avatarBox = box(await page.locator(".concept-d-rail .concept-avatar-d").boundingBox());
  const brandBox = box(await page.locator(".concept-d-brand-btn").boundingBox());
  const iconBox = box(await page.locator(".concept-d-rail .concept-nav-glyph-d svg").first().boundingBox());

  const collapsedLabels =
    (await page.locator(".concept-d-rail .concept-nav-label").count()) +
    (await page.locator(".concept-d-rail .concept-nav-tooltip").count());

  console.log("RAIL", railBox, "width", railBox?.w, "railLeft", railBox?.x);
  console.log("MAIN", mainBox);
  console.log("TOPBAR", topbarBox);
  console.log("HERO", heroBox);
  console.log("RECENT", recentBox);
  console.log("MATERIALS", materialsBox);
  console.log("NAV COUNT", navCount, navSizes);
  console.log("AVATAR", avatarBox, "BRAND", brandBox, "ICON", iconBox);
  console.log("COLLAPSED LABELS/TIP", collapsedLabels);

  // rows right edge
  const rowCount = await page.locator(".concept-d-recent-row").count();
  for (let i = 0; i < rowCount; i++) {
    console.log("ROW", i, box(await page.locator(".concept-d-recent-row").nth(i).boundingBox()));
  }

  // materials cards edges
  const matCount = await page.locator(".concept-d-material").count();
  for (let i = 0; i < matCount; i++) {
    console.log("MATERIAL", i, box(await page.locator(".concept-d-material").nth(i).boundingBox()));
  }

  // Screen 1: 1440 collapsed
  await page.screenshot({ path: `${OUT}/concept-d-final-1440.png` });

  // 1600
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.mouse.move(20, 20);
  await page.waitForTimeout(400);
  const hero1600 = box(await hero.boundingBox());
  const rail1600 = box(await rail.boundingBox());
  console.log("1600 HERO", hero1600, "RAIL", rail1600);
  await page.screenshot({ path: `${OUT}/concept-d-final-1600.png` });

  // 1280
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.mouse.move(20, 20);
  await page.waitForTimeout(400);
  const hero1280 = box(await hero.boundingBox());
  const rail1280 = box(await rail.boundingBox());
  const materials1280 = box(await materials.boundingBox());
  console.log("1280 HERO", hero1280, "RAIL", rail1280, "MATERIALS", materials1280);
  await page.screenshot({ path: `${OUT}/concept-d-final-1280.png` });

  // Back to 1440, expand overlay
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.waitForTimeout(400);
  const heroBefore = box(await hero.boundingBox());
  const recentBefore = box(await recent.boundingBox());
  const mainBefore = box(await main.boundingBox());

  await page.locator('button[aria-label="توسيع الشريط الجانبي"]').click({ force: true });
  await page.waitForTimeout(700);
  await page.mouse.move(20, 20);

  const overlayOpen = await page.locator(".concept-overlay.open").count();
  const overlayBox = box(await page.locator(".concept-overlay.open").boundingBox());
  const heroAfter = box(await hero.boundingBox());
  const recentAfter = box(await recent.boundingBox());
  const mainAfter = box(await main.boundingBox());

  // Which layer is on top at the rail's center point?
  const topAtRail = await page.evaluate(() => {
    const el = document.elementFromPoint(window.innerWidth - 36, 300);
    return el ? `${el.tagName}.${el.className}`.slice(0, 120) : "none";
  });

  console.log("OVERLAY", overlayOpen, overlayBox);
  console.log("HERO before/after", heroBefore, heroAfter);
  console.log("RECENT before/after", recentBefore, recentAfter);
  console.log("MAIN before/after", mainBefore, mainAfter);
  console.log("ELEMENT AT RAIL CENTER WHEN OPEN", topAtRail);

  await page.screenshot({ path: `${OUT}/concept-d-final-expanded-1440.png` });

  console.log("\n=== REPORT ===");
  console.log("viewport right:", vw);
  console.log("rail left:", railBox?.x, "rail width:", railBox?.w, "rail right:", railBox?.right);
  console.log("workspace content right edge:", heroBox?.right);
  console.log("hero right edge:", heroBox?.right);
  console.log("recent right edge:", recentBox?.right);
  console.log("materials right edge:", materialsBox?.right);
  console.log("hero height:", heroBox?.h);
  console.log("pageerrors:", errors.pageerrors, "console issues:", errors.consoleErrors.length);
  for (const e of errors.consoleErrors.slice(0, 8)) console.log("  -", e);

  await browser.close();
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
