#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { AssetCollector } from './lib/assets.mjs';
import { attachCdp } from './lib/cdp.mjs';
import { captureState, getWebAnimations } from './lib/page-capture.mjs';
import { ensureDir, nowIso, safeName, writeJson } from './lib/utils.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../..');
const outputRoot = path.resolve(repoRoot, process.env.TEACHPAD_OUTPUT || 'reference/teachpad/live');
const authStatePath = path.resolve(repoRoot, process.env.TEACHPAD_AUTH_STATE || 'playwright/.auth/teachpad.json');
const startUrl = process.env.TEACHPAD_URL || 'https://teachpad.in';
const [vw, vh] = (process.env.TEACHPAD_VIEWPORT || '1440x1000').split('x').map(Number);
const viewport = { width: Number.isFinite(vw) ? vw : 1440, height: Number.isFinite(vh) ? vh : 1000 };
const sessionDir = path.join(outputRoot, '_session');
const harPath = path.join(sessionDir, 'session.har.zip');
const tracePath = path.join(sessionDir, 'trace.zip');

await ensureDir(sessionDir);
await ensureDir(path.dirname(authStatePath));

let pw;
try {
  pw = await import('playwright');
} catch {
  try {
    pw = await import('@playwright/test');
  } catch {
    console.error('Playwright is not installed. Run: npm install -D playwright && npx playwright install chromium');
    process.exit(1);
  }
}
const { chromium } = pw;

let storageState;
try {
  await fs.access(authStatePath);
  storageState = authStatePath;
} catch {}

const browser = await chromium.launch({ headless: false });
const context = await browser.newContext({
  viewport,
  storageState,
  recordHar: { path: harPath, content: 'attach', mode: 'full' }
});
await context.tracing.start({ screenshots: true, snapshots: true, sources: false });

const assetCollector = new AssetCollector(sessionDir);
await assetCollector.init();
const cdpByPage = new WeakMap();
let activePage = null;
let activeAnimation = null;
let activeTraceChunk = null;

async function preparePage(page) {
  if (!page || cdpByPage.has(page)) return;
  activePage = page;
  assetCollector.bindPage(page);
  const cdpState = await attachCdp(page);
  cdpByPage.set(page, cdpState);
  page.on('domcontentloaded', () => { activePage = page; });
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) activePage = page; });
}

context.on('page', page => void preparePage(page));
let page = await context.newPage();
await preparePage(page);
await page.goto(startUrl, { waitUntil: 'domcontentloaded' }).catch(() => {});

console.log(`\nTeachPad Forensic Recorder\n`);
console.log(`Browser is open. Explore TeachPad manually.`);
console.log(`Start URL: ${startUrl}`);
console.log(`Output: ${outputRoot}`);
console.log(`Auth state (gitignore this): ${authStatePath}\n`);
printHelp();

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
let busy = false;

rl.on('line', async line => {
  const cmd = line.trim().toLowerCase();
  if (!cmd) return printPrompt();
  if (busy) { console.log('Capture in progress…'); return printPrompt(); }
  busy = true;
  try {
    if (cmd === 'c') await doCapture();
    else if (cmd === 'a') await toggleAnimation();
    else if (cmd === 't') await toggleTraceChunk();
    else if (cmd === 'i') await showInfo();
    else if (cmd === 'p') await selectPage();
    else if (cmd === 'h' || cmd === '?') printHelp();
    else if (cmd === 'q') { await shutdown(); return; }
    else console.log('Unknown command. Type h for help.');
  } catch (e) {
    console.error('Error:', e?.stack || e);
  } finally {
    busy = false;
    if (rl && !rl.closed) printPrompt();
  }
});
printPrompt();

function ask(question) {
  return new Promise(resolve => rl.question(question, answer => resolve(answer.trim())));
}

function currentPage() {
  const pages = context.pages().filter(p => !p.isClosed());
  if (activePage && !activePage.isClosed()) return activePage;
  return pages.at(-1) || null;
}

async function doCapture() {
  const p = currentPage();
  if (!p) return console.log('No open page.');
  await preparePage(p);
  const name = await ask('State name: ');
  if (!name) return console.log('Capture canceled.');
  console.log(`Capturing ${name}…`);
  const result = await captureState({
    page: p,
    cdpState: cdpByPage.get(p),
    outputRoot,
    requestedName: name,
    assetCollector,
    authStatePath
  });
  console.log(`Saved: ${result.stateDir}`);
}

async function showInfo() {
  const p = currentPage();
  if (!p) return console.log('No open page.');
  console.log({ url: p.url(), title: await p.title().catch(() => ''), viewport: p.viewportSize() });
}

async function selectPage() {
  const pages = context.pages().filter(p => !p.isClosed());
  pages.forEach((p, i) => console.log(`[${i}] ${p.url()}`));
  const answer = await ask('Page number: ');
  const idx = Number(answer);
  if (!Number.isInteger(idx) || !pages[idx]) return console.log('Invalid page number.');
  activePage = pages[idx];
  await activePage.bringToFront();
  await preparePage(activePage);
  console.log(`Active page: ${activePage.url()}`);
}

async function toggleAnimation() {
  const p = currentPage();
  if (!p) return console.log('No open page.');
  await preparePage(p);
  const cdp = cdpByPage.get(p);
  if (!activeAnimation) {
    const before = path.join(sessionDir, '_animation-before.png');
    await p.screenshot({ path: before, fullPage: false });
    activeAnimation = {
      page: p,
      cdp,
      startedAt: Date.now(),
      eventStart: cdp.animationEvents.length,
      before
    };
    console.log('Animation recording STARTED. Interact with the page, then type a again.');
    return;
  }

  const name = safeName(await ask('Animation state name: '), 'animation');
  const dir = path.join(outputRoot, '_animations', `${name}-${Date.now()}`);
  await ensureDir(dir);
  await fs.copyFile(activeAnimation.before, path.join(dir, 'before.png')).catch(() => {});
  await p.screenshot({ path: path.join(dir, 'after.png'), fullPage: false });
  const events = activeAnimation.cdp.animationEvents.slice(activeAnimation.eventStart);
  await writeJson(path.join(dir, 'animation-events.json'), events);
  await writeJson(path.join(dir, 'web-animations.json'), await getWebAnimations(p));
  await writeJson(path.join(dir, 'metadata.json'), {
    name,
    url: p.url(),
    startedAt: new Date(activeAnimation.startedAt).toISOString(),
    stoppedAt: nowIso(),
    eventCount: events.length
  });
  await fs.rm(activeAnimation.before, { force: true }).catch(() => {});
  activeAnimation = null;
  console.log(`Animation recording saved: ${dir}`);
}

async function toggleTraceChunk() {
  if (!activeTraceChunk) {
    const name = safeName(await ask('Trace chunk name: '), 'trace');
    await context.tracing.startChunk({ title: name });
    activeTraceChunk = name;
    console.log(`Trace chunk STARTED: ${name}`);
    return;
  }
  const dir = path.join(sessionDir, 'traces');
  await ensureDir(dir);
  const out = path.join(dir, `${activeTraceChunk}-${Date.now()}.zip`);
  await context.tracing.stopChunk({ path: out });
  console.log(`Trace chunk saved: ${out}`);
  activeTraceChunk = null;
}

async function shutdown() {
  console.log('Saving session…');
  if (activeTraceChunk) {
    const dir = path.join(sessionDir, 'traces');
    await ensureDir(dir);
    await context.tracing.stopChunk({ path: path.join(dir, `${activeTraceChunk}-${Date.now()}.zip`) }).catch(() => {});
    activeTraceChunk = null;
  }
  await context.storageState({ path: authStatePath }).catch(() => {});
  await assetCollector.flushIndex().catch(() => {});
  await context.tracing.stop({ path: tracePath }).catch(() => {});
  await context.close().catch(() => {}); // flushes HAR
  await browser.close().catch(() => {});
  rl.close();
  console.log('Saved. Bye.');
}

function printHelp() {
  console.log(`Commands:\n  c  Capture current state\n  a  Start/stop animation recording\n  t  Start/stop trace chunk\n  i  Show current URL/title\n  p  Select active browser tab\n  h  Help\n  q  Save and quit\n`);
}
function printPrompt() { process.stdout.write('teachpad> '); }

process.on('SIGINT', async () => { if (!busy) { busy = true; await shutdown(); } });
