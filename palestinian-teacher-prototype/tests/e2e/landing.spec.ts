import { expect, test, type Page } from "@playwright/test";
import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve, basename } from "node:path";
const evidence = resolve("reference/teachpad-exact");
const originalHtml = readFileSync(resolve("reference/teachpad-literal/downloaded-source.html"), "utf8");
const originalAssets = resolve("public/teachpad-original");
const widths = [390, 412, 768, 1024, 1440];

async function originalPage(page: Page) {
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.hostname === "teachpad-original.test" && url.pathname === "/")
      return route.fulfill({contentType: "text/html", body: originalHtml});
    let name = basename(decodeURIComponent(url.pathname));
    if (url.pathname === "/_next/image") name = basename(url.searchParams.get("url") ?? "");
    const filename = resolve(originalAssets, name);
    if (/\.(css|webp)$/.test(name) && existsSync(filename))
      return route.fulfill({path: filename, contentType: name.endsWith("css") ? "text/css" : "image/webp"});
    // Saved Next routing, analytics and absent remote resources never execute.
    return route.abort();
  });
  await page.goto("http://teachpad-original.test/");
  await page.evaluate(async () => {
    for (const image of document.images) image.loading = "eager";
    await Promise.all([...document.images].map(image => image.decode().catch(() => {})));
  });
}
async function settle(page: Page) {
  await page.locator("main footer").waitFor({state:"attached"});
  await page.evaluate(async () => {
    for (const image of document.images) image.loading = "eager";
    await document.fonts.ready;
    await Promise.all([...document.images].map(image => image.decode().catch(() => {})));
  });
  await expect.poll(() => page.locator("img").evaluateAll(images => images.length === 16 && images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
}
async function geometry(page: Page) {
  return page.evaluate(() => {
    const rect = (element: Element) => {
      const box = element.getBoundingClientRect();
      return { x: box.x, y: box.y + scrollY, width: box.width, height: box.height };
    };
    return {
      header: rect(document.querySelector("header")!),
      sections: [...document.querySelectorAll("#main-content > section")].map(rect),
      images: [...document.querySelectorAll("#main-content img")].map(rect),
      footer: rect(document.querySelector("footer")!),
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
}
test("downloaded CSS is byte-identical and layout DOM/classes are preserved", async ({ page, context }) => {
  const manifest = JSON.parse(readFileSync(resolve("reference/teachpad-literal/port-manifest.json"), "utf8"));
  for (const [name, sha] of Object.entries(manifest.css))
    expect(createHash("sha256").update(readFileSync(resolve(originalAssets, name))).digest("hex")).toBe(sha);
  const source = await context.newPage();
  await originalPage(source);
  await page.goto("/");
  const fingerprint = (target: Page) => target.locator("main").evaluate(main =>
    [main, ...main.querySelectorAll("*")].filter(element => element.tagName !== "SCRIPT")
      .map(element => {
        // Only the two logo images carry the local brand classes.
        const wordmark = element.matches(".landing-wordmark, .landing-footer-wordmark");
        return [wordmark ? "IMG" : element.tagName,
          (element.getAttribute("class") ?? "").replace(/landing-(?:footer-)?wordmark\s*/g, ""), element.id];
      }));
  expect(await fingerprint(page)).toEqual(await fingerprint(source));
  expect(await page.locator("#main-content > section").count()).toBe(8);
  await source.close();
});
test("Arabic copy, original assets, original blue and public CTA destinations", async ({ page }) => {
  const external: string[] = [];
  page.on("request", request => { if (!request.url().startsWith("http://127.0.0.1:")) external.push(request.url()); });
  await page.goto("/"); await settle(page);
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("h1")).toHaveText("حضّر درسك من كتابك.ودع الذكاء الاصطناعي يتولى التحضير.");
  await expect(page.locator("h1 + p")).toHaveText("أنشئ تحضير الدروس وأوراق العمل والاختبارات مباشرة من الدرس الذي تدرّسه.");
  expect(await page.locator("h1 span").first().evaluate(element => getComputedStyle(element).color)).toBe("rgb(9, 105, 232)");
  expect(await page.locator("body").evaluate(element => getComputedStyle(element).fontFamily)).toContain("Alexandria");
  expect(await page.locator("img").evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await expect(page.getByRole("link", {name:"ابدأ مجانًا"}).first()).toHaveAttribute("href", "/login");
  await expect(page.getByRole("link", {name:"شاهد كيف تعمل"})).toHaveAttribute("href", "#features");
  expect(external).toEqual([]);
});
test("desktop and all responsive widths retain original geometry", async ({ page, context }) => {
  const source = await context.newPage(); await originalPage(source);
  await page.goto("/"); await settle(page);
  const comparison: unknown[] = [];
  mkdirSync(evidence, {recursive:true});
  for (const width of widths) {
    await source.setViewportSize({width,height:1000}); await page.setViewportSize({width,height:1000});
    await settle(source); await settle(page);
    await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    await source.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    const original = await geometry(source), port = await geometry(page);
    expect(port.scrollWidth).toBe(width);
    expect(port.header.height).toBe(original.header.height);
    for (const [index, image] of port.images.entries()) {
      expect(Math.abs(image.width - original.images[index].width), `image ${index} at ${width}`).toBeLessThan(1);
      expect(Math.abs(image.height - original.images[index].height), `image height ${index} at ${width}`).toBeLessThan(1);
    }
    comparison.push({width,original,port,footerDrift:port.footer.y-original.footer.y});
    writeFileSync(resolve(evidence,"geometry-comparison.json"), JSON.stringify(comparison,null,2)+"\n");
    // Arabic + Alexandria reflow is measured separately from unchanged geometry.
    // No spacer, width, height, padding or breakpoint is added to mask that reflow.
    const footerDrift = port.footer.y - original.footer.y;
    expect.soft(Math.abs(footerDrift) / original.footer.y, `text reflow at ${width}px`).toBeLessThan(.03);
    if (width === 1440) {
      for (const index of [0,1,2,3]) expect.soft(Math.abs(port.sections[index].y - original.sections[index].y), `section ${index} at 1440px`).toBeLessThan(1);
      expect.soft(Math.abs(footerDrift), "1440px footer drift").toBeLessThan(40);
    }

    // Visit the page as a person would so original once-in-view SVG strokes
    // have completed before the full-page proof is captured.
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 800) {
      await page.evaluate(y => scrollTo({top:y,behavior:"instant"}), y);
      await page.waitForTimeout(40);
    }
    await page.waitForTimeout(700);
    await page.evaluate(() => scrollTo({top:0,behavior:"instant"}));
    if (width === 1440) {
      await source.screenshot({path:resolve(evidence,"original-1440x1000.png")});
      await page.screenshot({path:resolve(evidence,"port-1440x1000.png")});
    }
    await source.screenshot({path:resolve(evidence,`original-${width}.png`),fullPage:true});
    await page.screenshot({path:resolve(evidence,`port-${width}.png`),fullPage:true});
  }
  writeFileSync(resolve(evidence,"geometry-comparison.json"), JSON.stringify(comparison,null,2)+"\n");
  await source.close();
});
test("original dropdown, mobile menu, tabs and theme remain interactive", async ({ page }) => {
  await page.goto("/");
  const nav = page.locator('header nav[aria-label="Main navigation"]');
  await nav.getByRole("link", {name:"أدوات المعلم",exact:true}).hover();
  await expect(nav.getByRole("link", {name:"كل أدوات المعلم كتاب واحد. كل موارد درسك."})).toBeVisible();
  await page.setViewportSize({width:390,height:1000});
  const toggle = page.locator("header button[aria-expanded]");
  await toggle.click(); await expect(toggle).toHaveAttribute("aria-expanded","true");
  await page.getByRole("navigation", {name:"التنقل على الهاتف"}).getByRole("link", {name:"أدوات المعلم",exact:true}).click();
  await expect(page).toHaveURL(/#features$/);
  await expect(toggle).toHaveAttribute("aria-expanded","false");
  await toggle.click(); await page.keyboard.press("Escape"); await expect(toggle).toHaveAttribute("aria-expanded","false");
  await page.locator('section button').filter({hasText:"تحضير درس"}).click();
  await expect(page.locator('img[src*="beautiful-content-lesson-plan"]')).toHaveCount(2);
  await page.locator('section button').filter({hasText:"ورقة عمل"}).click();
  await expect(page.locator('section button').filter({hasText:"ورقة عمل"})).toHaveAttribute("aria-pressed","true");
  await page.setViewportSize({width:1440,height:1000});
  await page.evaluate(()=>scrollTo(0,0));
  await page.getByRole("switch", {name:"الوضع الداكن"}).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveClass(/dark/);
});
test("original animation runtime handles reveal, parallax and card tilt", async ({ page }) => {
  await page.emulateMedia({reducedMotion:"no-preference"});
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  await page.goto("/"); await settle(page);
  await expect(page.locator("h1")).toHaveCSS("opacity","1");
  const tilt = page.locator('[style*="perspective(1000px)"]');
  const box = (await tilt.boundingBox())!;
  await page.mouse.move(box.x+box.width*.7, Math.min(box.y+20,950));
  await expect.poll(()=>tilt.getAttribute("style")).toMatch(/rotate[XY]\(-?[1-9.]/);
  await page.locator("#features").scrollIntoViewIfNeeded();
  const card = page.locator('#features [style*="perspective(800px)"]').first();
  await card.scrollIntoViewIfNeeded(); const bounds=(await card.boundingBox())!;
  await page.mouse.move(bounds.x+bounds.width*.8,bounds.y+bounds.height*.3);
  await expect.poll(()=>card.getAttribute("style")).toMatch(/rotate[XY]\(-?[1-9.]/);
  await page.locator('#textbook-grounded').scrollIntoViewIfNeeded();
  await expect(page.locator('#textbook-grounded li svg path').first()).toHaveAttribute("stroke-dasharray", "1 1");
  await page.locator('#how-it-works').scrollIntoViewIfNeeded();
  await expect(page.locator('#how-it-works article').first()).toHaveCSS("opacity","1");
  expect(errors).toEqual([]);
});

test("landing dark mode preserves branding and survives reload", async ({page}) => {
  await page.goto("/"); await settle(page);
  const root = page.locator("html");
  const toggle = page.locator("header [data-theme-toggle]").first();
  const brand = async () => {
    expect(await page.locator("h1 span").first().evaluate(e => getComputedStyle(e).color)).toBe("rgb(9, 105, 232)");
    expect(await page.locator('header a[href="/login"]').evaluate(e => getComputedStyle(e).backgroundColor)).toBe("rgb(9, 105, 232)");
    await expect(page.locator(".landing-wordmark").first()).toHaveAttribute("src", "/brand/musanid-logo.png");
  };
  await brand(); await toggle.click(); await page.mouse.move(0, 0);
  await expect(root).toHaveClass(/dark/);
  await expect(root).toHaveCSS("color-scheme", "dark");
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await brand();
  await page.reload(); await settle(page);
  await expect(root).toHaveClass(/dark/);
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await page.setViewportSize({width:390,height:1000});
  await page.locator("header button[aria-expanded]").click();
  await page.getByRole("navigation", {name:"التنقل على الهاتف"}).locator("[data-theme-toggle]").click();
  await expect(root).not.toHaveClass(/dark/);
  await page.reload(); await settle(page);
  await expect(root).toHaveAttribute("data-theme", "light");
});

test("landing initially follows the system dark preference", async ({page}) => {
  await page.emulateMedia({colorScheme:"dark"});
  await page.goto("/"); await settle(page);
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.locator("header [data-theme-toggle]").first()).toHaveAttribute("aria-checked", "true");
});


test("مساند logo images and the entire footer remain unclipped at every requested width", async ({ page }) => {
  await page.goto("/"); await settle(page);
  for (const width of [390, 412, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => page.locator("footer").evaluate(e => e.getBoundingClientRect().bottom)).toBeLessThanOrEqual(1001);
    const result = await page.evaluate(() => {
      const footer = document.querySelector("footer")!;
      const box = footer.getBoundingClientRect();
      const previous = document.querySelector("#main-content")!.getBoundingClientRect();
      const marks = [...document.querySelectorAll<HTMLElement>(".landing-wordmark,.landing-footer-wordmark")];
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        gap: box.top - previous.bottom,
        bottom: box.bottom,
        childrenFit: [...footer.querySelectorAll("a,nav,p")].every(e => {
          const r = e.getBoundingClientRect();
          return r.top >= box.top && r.bottom <= box.bottom && r.left >= 0 && r.right <= innerWidth;
        }),
        oldBrand: document.querySelector("main")!.textContent!.includes("منصة المعلم"),
        marks: marks.map(e => ({ text: e.getAttribute("alt"), source: e.getAttribute("src"), color: getComputedStyle(e).color,
          font: getComputedStyle(e).fontFamily, weight: getComputedStyle(e).fontWeight,
          width: e.getBoundingClientRect().width, height: e.getBoundingClientRect().height })),
      };
    });
    expect(result.overflow).toBe(0); expect(Math.abs(result.gap)).toBeLessThan(1);
    expect(result.childrenFit).toBe(true); expect(result.oldBrand).toBe(false);
    expect(result.marks).toHaveLength(2);
    for (const mark of result.marks) {
      expect(mark.text).toBe("مساند"); expect(mark.source).toBe("/brand/musanid-logo.png");
    }
    const nav = result.marks[0], footer = result.marks[1];
    expect(nav.width).toBe(width < 640 ? 128 : 176);
    expect(Math.abs(nav.height - nav.width * 279 / 1385)).toBeLessThan(.02);
    expect(Math.abs(footer.height - footer.width * 252 / 1261)).toBeLessThan(.02);
    await page.screenshot({ path: `reference/teachpad-exact/masand-footer-${width}.png` });
  }
});
