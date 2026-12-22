import { readFile, realpath } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { isPrintReady } from "../../src/lib/quick-edit.ts";
import type { Artifact } from "../../src/types.ts";

export function approvedDocumentPrint(artifact: Artifact, type: "worksheet" | "lesson_plan" | "exam", version: number, fingerprint: string) {
  const meta = artifact.generationMeta;
  return artifact.type === type && meta?.artifactState === "FINAL" && meta.reviewStatus === "APPROVED"
    && meta.finalApproval?.version === version && artifact.printReadiness?.fingerprint === fingerprint
    && isPrintReady(artifact);
}

const stylesheets = [
  "document-engine/assessment.css",
  "document-engine/question-formatting.css",
  "features/document-presentation.css",
  "design-system/tokens.css",
  "style.css",
  "polish.css",
  "workspace-system.css",
];
const assetOrigin = "https://worksheet-print.invalid";
const publicDirectory = fileURLToPath(new URL("../../public", import.meta.url));
const documentFonts = new Set(["/assets/fonts/alexandria-arabic.woff2", "/assets/fonts/alexandria-latin.woff2"]);
const mediaTypes: Record<string, string> = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".gif": "image/gif", ".svg": "image/svg+xml", ".woff2": "font/woff2",
};
let activeRenders = 0;

export async function renderApprovedDocumentPdf(document: ReactElement) {
  if (activeRenders >= 2) return;
  activeRenders++;
  try {
    const [publicRoot, ...styles] = await Promise.all([
      realpath(publicDirectory),
      ...stylesheets.map(path => readFile(new URL(`../../src/${path}`, import.meta.url), "utf8")),
    ]);
    const browser = await chromium.launch({ chromiumSandbox: true, timeout: 10_000 });
    try {
      const page = await browser.newPage({
        javaScriptEnabled: false,
        serviceWorkers: "block",
        viewport: { width: 794, height: 1123 },
      });
      const body = renderToStaticMarkup(document);
      const html = `<!doctype html><html dir="rtl" lang="ar" data-theme="light" data-teachpad-app>
        <head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'">
        <style>${styles.join("\n")}</style></head>
        <body><div class="print-only" data-worksheet-print>${body}</div></body></html>`;
      // The renderer can only see this document and approved public assets. It has no teacher session or network access.
      await page.route("**/*", async route => {
        const url = new URL(route.request().url());
        if (url.origin !== assetOrigin) return route.abort();
        if (url.pathname === "/") return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
        if (documentFonts.has(url.pathname)) {
          const path = fileURLToPath(new URL(`../../src${url.pathname}`, import.meta.url));
          return route.fulfill({ path, contentType: "font/woff2" });
        }
        try {
          const path = await realpath(resolve(publicRoot, "." + decodeURIComponent(url.pathname)));
          const contentType = mediaTypes[extname(path).toLowerCase()];
          if (path.startsWith(publicRoot + sep) && contentType) return await route.fulfill({ path, contentType });
        } catch {
          // Treat missing or inaccessible public assets as a failed load.
        }
        return route.abort();
      });
      await page.emulateMedia({ media: "print" });
      await page.goto(assetOrigin, { waitUntil: "load", timeout: 10_000 });
      const missingImage = await page.locator("img").evaluateAll(images =>
        images.some(image => image instanceof HTMLImageElement && (!image.complete || image.naturalWidth === 0)),
      );
      if (missingImage) throw new Error("PDF document image unavailable");
      return await page.pdf({ preferCSSPageSize: true, printBackground: true });
    } finally {
      await browser.close();
    }
  } finally {
    activeRenders--;
  }
}
