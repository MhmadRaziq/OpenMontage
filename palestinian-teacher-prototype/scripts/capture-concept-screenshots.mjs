import { chromium } from "playwright-core";
import fs from "fs";

const BASE = "http://127.0.0.1:5188";
const OUT = "/Users/mac/OpenMontage/palestinian-teacher-prototype/screenshots";

const CONCEPTS = ["dashboard-concept-a", "dashboard-concept-b", "dashboard-concept-c", "dashboard-concept-d"];

const VIEWPORTS = [
  { name: "1440", width: 1440, height: 1000 },
  { name: "1600", width: 1600, height: 1000 },
  { name: "1280", width: 1280, height: 900 },
];

fs.mkdirSync(OUT, { recursive: true });

const errors = {};

async function main() {
  const browser = await chromium.launch({
    headless: true,
  });

  for (const concept of CONCEPTS) {
    errors[concept] = { pageerrors: 0, consoleErrors: [] };
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
      deviceScaleFactor: 1,
      ignoreHTTPSErrors: true,
    });

    page.on("console", (msg) => {
      if (msg.type() === "error" || msg.type() === "warning") {
        errors[concept].consoleErrors.push(`[${msg.type()}] ${msg.text()}`);
      }
    });
    page.on("pageerror", (err) => {
      errors[concept].pageerrors++;
      errors[concept].consoleErrors.push(`[pageerror] ${err.message}`);
    });

    const url = `${BASE}/dev/${concept}`;
    console.log(`\n=== ${concept} ===`);
    console.log(`Navigating to ${url}`);

    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForTimeout(2000);

    const hasConceptContent = await page.locator(".concept-shell").count() > 0;
    console.log(`  concept-shell present: ${hasConceptContent}`);

    const title = await page.title();
    const bodyText = await page.locator("body").innerText().catch(() => "N/A");
    console.log(`  title: ${title}`);
    console.log(`  body preview: ${bodyText.slice(0, 200)}`);

    // Capture standard viewports
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(500);
      const path = `${OUT}/${concept}-${vp.name}.png`;
      await page.screenshot({ path, fullPage: false });
      console.log(`  ${vp.name}x${vp.height} -> ${path}`);
    }

    // Capture expanded state at 1440
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.waitForTimeout(500);

    let toggleFound = false;
    const selectors = [
      'button[aria-label="توسيع الشريط الجانبي"]',
      'button[aria-expanded="false"]',
      '.concept-btn-quiet',
    ];
    for (const sel of selectors) {
      const count = await page.locator(sel).count();
      if (count > 0) {
        console.log(`  Found ${count} elements matching "${sel}"`);
        await page.locator(sel).first().click({ force: true });
        await page.waitForTimeout(800);
        toggleFound = true;
        break;
      }
    }

    if (toggleFound) {
      const expandedPath = `${OUT}/${concept}-expanded-1440.png`;
      await page.screenshot({ path: expandedPath, fullPage: false });
      console.log(`  expanded -> ${expandedPath}`);

      const overlay = page.locator(".concept-overlay.open");
      const isOpen = (await overlay.count()) > 0;
      console.log(`  overlay open: ${isOpen}`);
    } else {
      console.log(`  WARNING: no toggle button found`);
    }

    await page.close();
  }

  await browser.close();

  console.log("\n=== ERROR REPORT ===");
  for (const [concept, e] of Object.entries(errors)) {
    console.log(`${concept}: pageerrors=${e.pageerrors}, consoleErrors=${e.consoleErrors.length}`);
    for (const err of e.consoleErrors.slice(0, 5)) {
      console.log(`  - ${err}`);
    }
  }

  const files = fs.readdirSync(OUT).sort();
  console.log(`\nAll screenshots in ${OUT}:`);
  for (const f of files) {
    console.log(`  ${f}`);
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
