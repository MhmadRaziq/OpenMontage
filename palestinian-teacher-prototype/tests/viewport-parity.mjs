/**
 * Cross-engine viewport parity check (Chromium vs WebKit).
 *
 * Runs both engines against the production dashboard at an identical CSS
 * viewport (deviceScaleFactor: 1, no device presets) and dumps the geometry
 * that determines macro layout: window/visual viewport, document client box,
 * and the computed box of every layout-critical wrapper.
 *
 * Usage:
 *   node tests/viewport-parity.mjs              # 1440x900, both engines
 *   node tests/viewport-parity.mjs 1280x800 ... # extra sizes
 */
import { chromium, webkit } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = "http://127.0.0.1:5173/app";
const OUT = "artifacts";
mkdirSync(OUT, { recursive: true });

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

const sizes = process.argv.slice(2).length
  ? process.argv.slice(2).map((s) => {
      const [w, h] = s.split("x").map(Number);
      return { width: w, height: h };
    })
  : [{ width: 1440, height: 900 }];

function probe() {
  const box = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return {
      sel,
      w: +r.width.toFixed(2),
      h: +r.height.toFixed(2),
      x: +r.x.toFixed(2),
      y: +r.y.toFixed(2),
      cssWidth: s.width,
      cssMaxWidth: s.maxWidth,
      cssMinWidth: s.minWidth,
      fontSize: s.fontSize,
      transform: s.transform,
      zoom: s.zoom,
      paddingInline: `${s.paddingInlineStart} / ${s.paddingInlineEnd}`,
      marginInline: `${s.marginInlineStart} / ${s.marginInlineEnd}`,
      position: s.position,
      overflowX: s.overflowX,
    };
  };

  return {
    viewport: {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      clientWidth: document.documentElement.clientWidth,
      clientHeight: document.documentElement.clientHeight,
      visualWidth: window.visualViewport?.width ?? null,
      visualHeight: window.visualViewport?.height ?? null,
      visualScale: window.visualViewport?.scale ?? null,
      dpr: window.devicePixelRatio,
      screenWidth: window.screen.width,
      screenHeight: window.screen.height,
      bodyWidth: +document.body.getBoundingClientRect().width.toFixed(2),
      htmlWidth: +document.documentElement.getBoundingClientRect().width.toFixed(2),
      scrollWidth: document.documentElement.scrollWidth,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    },
    rootFontSize: getComputedStyle(document.documentElement).fontSize,
    bodyFontSize: getComputedStyle(document.body).fontSize,
    textSizeAdjust:
      getComputedStyle(document.documentElement).webkitTextSizeAdjust ||
      getComputedStyle(document.documentElement).textSizeAdjust,
    boxes: [
      box("html"),
      box("body"),
      box("#root"),
      box("main.workspace"),
      box(".tp-home"),
      box(".tp-greeting"),
      box(".tp-ask-bar"),
      box(".tp-stats"),
      box(".tp-stat-card"),
      box(".tp-recent"),
      box(".tp-recent .resource-row"),
      box(".tp-quick-grid"),
      box(".tp-quick-card"),
      box(".tp-rail"),
      box(".tp-header"),
    ].filter(Boolean),
    media: {
      min1024: matchMedia("(min-width: 1024px)").matches,
      min1200: matchMedia("(min-width: 1200px)").matches,
      min1400: matchMedia("(min-width: 1400px)").matches,
      pointerFine: matchMedia("(pointer: fine)").matches,
    },
    fonts: {
      family: getComputedStyle(document.querySelector(".tp-home") || document.body).fontFamily,
      alexandria: document.fonts.check('16px Alexandria'),
      system: document.fonts.check('16px system-ui'),
      loaded: document.fonts.status,
      count: document.fonts.size,
    },
    textMetrics: (() => {
      // measure the same Arabic string with the dashboard's resolved font stack
      const stack = getComputedStyle(document.querySelector(".tp-home") || document.body).fontFamily;
      const make = (font, text) => {
        const el = document.createElement("span");
        el.textContent = text;
        el.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${font};`;
        document.body.appendChild(el);
        const r = el.getBoundingClientRect();
        el.remove();
        return { w: +r.width.toFixed(2), h: +r.height.toFixed(2) };
      };
      const sample = "مرحباً أحمد، منصة المعلم";
      const h1 = document.querySelector(".tp-greeting h1");
      const h1cs = h1 ? getComputedStyle(h1) : null;
      return {
        stack,
        at16: make(`16px ${stack}`, sample),
        at36: make(`800 36px ${stack}`, sample),
        h1Family: h1cs?.fontFamily ?? null,
        h1Size: h1cs?.fontSize ?? null,
        h1Rect: h1 ? { w: +h1.getBoundingClientRect().width.toFixed(2), h: +h1.getBoundingClientRect().height.toFixed(2) } : null,
        candidates: {
          sfArabic: document.fonts.check('16px "SF Arabic"'),
          geeza: document.fonts.check('16px "Geeza Pro"'),
          notoArabic: document.fonts.check('16px "Noto Sans Arabic"'),
          alexandria: document.fonts.check('16px Alexandria'),
        },
      };
    })(),
  };
}

const results = {};
const failures = [];

for (const size of sizes) {
  for (const [name, engine] of [
    ["chromium", chromium],
    ["webkit", webkit],
  ]) {
    const browser = await engine.launch();
    const ctx = await browser.newContext({
      viewport: size,
      deviceScaleFactor: 1,
      locale: "ar",
      isMobile: false,
      hasTouch: false,
    });
    await ctx.addInitScript((v) => {
      localStorage.setItem("teacher-auth-fixture", v);
    }, fixture);

    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(`console: ${m.text()}`);
    });

    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(900);

    const data = await page.evaluate(probe);
    const tag = `${name}-${size.width}x${size.height}`;
    results[tag] = { ...data, errors };

    const assert = (label, actual, expected) => {
      if (actual !== expected) {
        failures.push(`${tag}: ${label} = ${actual} (expected ${expected})`);
      }
    };
    assert("innerWidth", data.viewport.innerWidth, size.width);
    assert("innerHeight", data.viewport.innerHeight, size.height);
    assert("devicePixelRatio", data.viewport.dpr, 1);

    await page.screenshot({ path: `${OUT}/dashboard-${tag}.png`, fullPage: false });
    await browser.close();
  }
}

writeFileSync(`${OUT}/viewport-parity.json`, JSON.stringify(results, null, 2));

// ---- compact comparison table -------------------------------------------
const keys = [
  "innerWidth",
  "innerHeight",
  "clientWidth",
  "clientHeight",
  "visualWidth",
  "visualHeight",
  "visualScale",
  "dpr",
  "scrollWidth",
  "overflowX",
];

for (const size of sizes) {
  const a = results[`chromium-${size.width}x${size.height}`];
  const b = results[`webkit-${size.width}x${size.height}`];
  if (!a || !b) continue;
  console.log(`\n=== ${size.width}x${size.height} ===`);
  console.log("metric".padEnd(16), "chromium".padStart(12), "webkit".padStart(12));
  for (const k of keys) {
    const av = a.viewport[k];
    const bv = b.viewport[k];
    const flag = av !== bv ? "  <-- DIFF" : "";
    console.log(String(k).padEnd(16), String(av).padStart(12), String(bv).padStart(12) + flag);
  }
  console.log("rootFontSize".padEnd(16), String(a.rootFontSize).padStart(12), String(b.rootFontSize).padStart(12));
  console.log("textSizeAdjust".padEnd(16), String(a.textSizeAdjust).padStart(12), String(b.textSizeAdjust).padStart(12));
  console.log("\nbox".padEnd(30), "chromium w/h/x/y".padStart(24), "webkit w/h/x/y".padStart(24));
  for (const box of a.boxes) {
    const other = b.boxes.find((x) => x.sel === box.sel);
    if (!other) continue;
    const fmt = (o) => `${o.w}x${o.h} @${o.x},${o.y}`;
    const same = fmt(box) === fmt(other);
    console.log(box.sel.padEnd(30), fmt(box).padStart(24), fmt(other).padStart(24) + (same ? "" : "  <-- DIFF"));
  }
  const diffs = a.boxes.filter((box) => {
    const o = b.boxes.find((x) => x.sel === box.sel);
    return o && (Math.abs(box.w - o.w) > 1 || Math.abs(box.h - o.h) > 1 || Math.abs(box.x - o.x) > 1);
  });
  console.log("\nboxes with >1px geometry difference:", diffs.length ? diffs.map((d) => d.sel).join(", ") : "none");
  console.log("pageerrors:", a.errors.length + b.errors.length ? [...a.errors, ...b.errors] : "none");
}

if (failures.length) {
  console.log("\nASSERTION FAILURES:\n" + failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log("\nViewport assertions passed for all engines/sizes.");
}
