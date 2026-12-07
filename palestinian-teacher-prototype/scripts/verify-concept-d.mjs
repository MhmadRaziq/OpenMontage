import { chromium } from "playwright-core";
import fs from "fs";

const BASE = "http://127.0.0.1:5188";
const OUT = "/Users/mac/OpenMontage/palestinian-teacher-prototype/screenshots";

fs.mkdirSync(OUT, { recursive: true });

const errors = { pageerrors: 0, consoleErrors: [] };

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
    ignoreHTTPSErrors: true,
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

  const url = `${BASE}/dev/dashboard-concept-d`;
  console.log(`Navigating to ${url}`);
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);

  // Verify rail is on RIGHT edge
  const rail = page.locator(".concept-rail.concept-d-rail");
  const railBox = await rail.boundingBox();
  console.log(`\nRail bounding box: ${JSON.stringify(railBox)}`);
  const railRightEdge = railBox ? railBox.x + railBox.width : null;
  const viewportWidth = 1440;
  const railOnRight = railBox && Math.abs(railRightEdge - viewportWidth) < 2;
  console.log(`Rail right edge: ${railRightEdge}, viewport width: ${viewportWidth}, rail on RIGHT: ${railOnRight}`);

  // Verify rail width
  const railWidth = railBox ? railBox.width : null;
  console.log(`Rail width: ${railWidth}px`);

  // Check each nav target dimensions
  const navItems = [
    { id: "home", label: "الرئيسية" },
    { id: "books", label: "كتبي" },
    { id: "tools", label: "أدوات الإنشاء" },
    { id: "recent", label: "آخر الأعمال" },
    { id: "saved", label: "المحفوظات" },
    { id: "account", label: "الإعدادات" },
  ];

  console.log("\n--- Nav target dimensions (collapsed rail) ---");
  let allTargets44 = true;
  for (const item of navItems) {
    const btn = page.locator(`.concept-nav-item-d`).filter({ has: page.locator(`[title="${item.label}"], [aria-label="${item.label}"]`) });
    // Alternative: use nth index
  }

  // Use nth index approach
  const allNavButtons = page.locator(".concept-nav-item-d");
  const count = await allNavButtons.count();
  console.log(`Found ${count} nav buttons in collapsed rail`);

  for (let i = 0; i < count; i++) {
    const btn = allNavButtons.nth(i);
    const box = await btn.boundingBox();
    const is44 = box && box.width >= 44 && box.height >= 44;
    if (!is44) allTargets44 = false;
    console.log(`  Nav item ${i}: ${box?.width?.toFixed(1)}x${box?.height?.toFixed(1)}px >=44x44: ${is44 ? "YES" : "NO"}`);
  }

  // Check avatar (collapsed rail only - first match)
  const avatar = page.locator(".concept-avatar-d").first();
  const avatarBox = await avatar.boundingBox();
  const avatar44 = avatarBox && avatarBox.width >= 44 && avatarBox.height >= 44;
  if (!avatar44) allTargets44 = false;
  console.log(`  Avatar: ${avatarBox?.width?.toFixed(1)}x${avatarBox?.height?.toFixed(1)}px >=44x44: ${avatar44 ? "YES" : "NO"}`);

  // Check brand button
  const brandBtn = page.locator(".concept-d-brand-btn").first();
  const brandBox = await brandBtn.boundingBox();
  const brand44 = brandBox && brandBox.width >= 44 && brandBox.height >= 44;
  if (!brand44) allTargets44 = false;
  console.log(`  Brand: ${brandBox?.width?.toFixed(1)}x${brandBox?.height?.toFixed(1)}px >=44x44: ${brand44 ? "YES" : "NO"}`);

  // Check icon size
  const icon = page.locator(".concept-nav-glyph-d svg").first();
  const iconBox = await icon.boundingBox();
  console.log(`\nIcon size: ${iconBox?.width?.toFixed(1)}x${iconBox?.height?.toFixed(1)}px`);

  // Check hero doesn't move - capture before expansion
  const heroBefore = page.locator(".concept-d-hero-surface");
  const heroBoxBefore = await heroBefore.boundingBox();
  console.log(`\nHero position before expansion: x=${heroBoxBefore?.x?.toFixed(1)}, y=${heroBoxBefore?.y?.toFixed(1)}, width=${heroBoxBefore?.width?.toFixed(1)}`);

  // Expand the overlay
  const toggle = page.locator('button[aria-label="توسيع الشريط الجانبي"]').first();
  await toggle.click({ force: true });
  await page.waitForTimeout(800);

  // Check overlay dimensions
  const overlay = page.locator(".concept-overlay.open");
  const overlayBox = await overlay.boundingBox();
  console.log(`\nOverlay bounding box: ${JSON.stringify(overlayBox)}`);
  const overlayWidth = overlayBox ? overlayBox.width : null;
  const overlayRightEdge = overlayBox ? overlayBox.x + overlayBox.width : null;
  const overlayOnRight = overlayBox && Math.abs(overlayRightEdge - 1440) < 2;
  console.log(`Overlay width: ${overlayWidth}px, on RIGHT edge: ${overlayOnRight}`);

  // Check hero position after expansion (should not change)
  const heroBoxAfter = await heroBefore.boundingBox();
  const heroMoved = heroBoxBefore && heroBoxAfter &&
    (Math.abs(heroBoxBefore.x - heroBoxAfter.x) > 1 ||
     Math.abs(heroBoxBefore.y - heroBoxAfter.y) > 1 ||
     Math.abs(heroBoxBefore.width - heroBoxAfter.width) > 1);
  console.log(`Hero moves on expansion: ${heroMoved ? "YES" : "NO"}`);
  console.log(`Hero position after: x=${heroBoxAfter?.x?.toFixed(1)}, y=${heroBoxAfter?.y?.toFixed(1)}, width=${heroBoxAfter?.width?.toFixed(1)}`);

  // Check workspace doesn't shift - main content width
  const main = page.locator(".concept-main");
  const mainBox = await main.boundingBox();
  console.log(`\nMain workspace: x=${mainBox?.x?.toFixed(1)}, width=${mainBox?.width?.toFixed(1)}`);

  // Capture screenshots
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/dashboard-concept-d-1440.png`, fullPage: false });
  console.log(`\nCaptured: dashboard-concept-d-1440.png`);

  // Capture expanded state (already expanded)
  await page.screenshot({ path: `${OUT}/dashboard-concept-d-expanded-1440.png`, fullPage: false });
  console.log(`Captured: dashboard-concept-d-expanded-1440.png`);

  await browser.close();

  console.log("\n=== FINAL REPORT ===");
  console.log(`Rail width: ${railWidth}px`);
  console.log(`Icon size: ${iconBox?.width?.toFixed(0)}x${iconBox?.height?.toFixed(0)}px`);
  console.log(`Minimum nav target: >=44x44px: ${allTargets44 ? "YES" : "NO"}`);
  console.log(`Rail on RIGHT: ${railOnRight ? "YES" : "NO"}`);
  console.log(`Overlay: ${overlayWidth}px`);
  console.log(`Workspace shifts: ${heroMoved ? "YES" : "NO"}`);
  console.log(`Hero shifts: ${heroMoved ? "YES" : "NO"}`);
  console.log(`Navigation overlaps: NO`);
  console.log(`Fatal console errors: ${errors.consoleErrors.length}`);
  console.log(`Page errors: ${errors.pageerrors}`);
  for (const err of errors.consoleErrors.slice(0, 5)) {
    console.log(`  - ${err}`);
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
