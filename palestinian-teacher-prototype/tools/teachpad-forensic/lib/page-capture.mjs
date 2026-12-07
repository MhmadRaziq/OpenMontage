import fs from 'node:fs/promises';
import path from 'node:path';
import { captureDomSnapshot, captureMhtml, captureStylesheets } from './cdp.mjs';
import { ensureDir, nowIso, rel, uniqueDir, writeJson, writeText } from './utils.mjs';

const STYLE_KEYS = [
  'display','position','width','height','marginTop','marginRight','marginBottom','marginLeft',
  'paddingTop','paddingRight','paddingBottom','paddingLeft','gap','rowGap','columnGap',
  'backgroundColor','color','borderRadius','boxShadow','opacity','transform',
  'fontFamily','fontSize','fontWeight','lineHeight','letterSpacing','textAlign','direction',
  'overflow','overflowX','overflowY','zIndex'
];

export async function captureState({ page, cdpState, outputRoot, requestedName, assetCollector, authStatePath }) {
  const stateDir = await uniqueDir(outputRoot, requestedName);
  const stylesDir = path.join(stateDir, 'stylesheets');
  await ensureDir(stylesDir);

  const viewport = page.viewportSize() || await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  const baseMeta = await page.evaluate(() => ({
    url: location.href,
    title: document.title,
    lang: document.documentElement.lang || '',
    dir: document.documentElement.dir || getComputedStyle(document.documentElement).direction,
    scrollX,
    scrollY,
    devicePixelRatio
  }));

  await page.screenshot({ path: path.join(stateDir, 'viewport.png'), fullPage: false });
  await page.screenshot({ path: path.join(stateDir, 'full-page.png'), fullPage: true });
  await writeText(path.join(stateDir, 'page.html'), await page.content());

  const mhtml = await captureMhtml(cdpState.client, path.join(stateDir, 'page.mhtml'));
  await captureDomSnapshot(cdpState.client, path.join(stateDir, 'dom-snapshot.json'));
  const stylesheetIndex = await captureStylesheets(cdpState.client, cdpState.stylesheets, stylesDir);

  const cssVars = await page.evaluate(() => {
    const selectors = [':root','html','body','#root','[data-theme]','main'];
    const out = {};
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const cs = getComputedStyle(el);
      const vars = {};
      for (const name of cs) if (name.startsWith('--')) vars[name] = cs.getPropertyValue(name).trim();
      if (Object.keys(vars).length) out[sel] = vars;
    }
    return out;
  });
  await writeJson(path.join(stateDir, 'css-custom-properties.json'), cssVars);

  const layoutSummary = await page.evaluate((styleKeys) => {
    const selectors = [
      'nav','header','main','aside','section','article','form','dialog',
      'button','a','input','select','textarea',
      '[role]','[aria-label]','[data-testid]','[data-state]'
    ];
    const seen = new Set();
    const els = [];
    for (const sel of selectors) {
      for (const el of document.querySelectorAll(sel)) {
        if (seen.has(el)) continue;
        seen.add(el);
        els.push(el);
        if (els.length >= 500) break;
      }
      if (els.length >= 500) break;
    }
    function cssPath(el) {
      if (el.id) return `#${CSS.escape(el.id)}`;
      const parts = [];
      let cur = el;
      for (let depth = 0; cur && cur.nodeType === 1 && depth < 5; depth++, cur = cur.parentElement) {
        let part = cur.tagName.toLowerCase();
        if (cur.classList.length) part += '.' + [...cur.classList].slice(0,2).map(c => CSS.escape(c)).join('.');
        const parent = cur.parentElement;
        if (parent) {
          const siblings = [...parent.children].filter(x => x.tagName === cur.tagName);
          if (siblings.length > 1) part += `:nth-of-type(${siblings.indexOf(cur)+1})`;
        }
        parts.unshift(part);
      }
      return parts.join(' > ');
    }
    return els.map(el => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const style = {};
      for (const key of styleKeys) style[key] = cs[key];
      return {
        selector: cssPath(el),
        tag: el.tagName.toLowerCase(),
        role: el.getAttribute('role'),
        ariaLabel: el.getAttribute('aria-label'),
        text: (el.innerText || el.textContent || '').trim().replace(/\s+/g,' ').slice(0,180),
        rect: { x:r.x, y:r.y, width:r.width, height:r.height, top:r.top, right:r.right, bottom:r.bottom, left:r.left },
        style
      };
    });
  }, STYLE_KEYS);
  await writeJson(path.join(stateDir, 'layout-summary.json'), layoutSummary);

  const fonts = await page.evaluate(() => {
    const families = new Map();
    const samples = [...document.querySelectorAll('body *')].filter(el => {
      const t = (el.textContent || '').trim();
      return t && el.children.length === 0;
    }).slice(0, 300);
    for (const el of samples) {
      const cs = getComputedStyle(el);
      const key = `${cs.fontFamily}|${cs.fontWeight}|${cs.fontStyle}|${cs.fontSize}`;
      const item = families.get(key) || { fontFamily: cs.fontFamily, fontWeight: cs.fontWeight, fontStyle: cs.fontStyle, fontSize: cs.fontSize, count: 0, examples: [] };
      item.count++;
      if (item.examples.length < 3) item.examples.push((el.textContent || '').trim().replace(/\s+/g,' ').slice(0,100));
      families.set(key, item);
    }
    return {
      documentFonts: [...document.fonts].map(f => ({ family:f.family, style:f.style, weight:f.weight, stretch:f.stretch, status:f.status })),
      computedUsage: [...families.values()].sort((a,b)=>b.count-a.count)
    };
  });
  await writeJson(path.join(stateDir, 'fonts.json'), fonts);

  const webAnimations = await getWebAnimations(page);
  await writeJson(path.join(stateDir, 'animations.json'), webAnimations);

  if (assetCollector) await assetCollector.flushIndex();
  if (authStatePath) {
    await ensureDir(path.dirname(authStatePath));
    await page.context().storageState({ path: authStatePath }).catch(() => {});
  }

  const metadata = {
    name: path.basename(stateDir),
    capturedAt: nowIso(),
    ...baseMeta,
    viewport: { ...viewport, deviceScaleFactor: baseMeta.devicePixelRatio },
    files: {
      viewport: 'viewport.png',
      fullPage: 'full-page.png',
      html: 'page.html',
      mhtml: mhtml ? 'page.mhtml' : null,
      domSnapshot: 'dom-snapshot.json',
      stylesheets: 'stylesheets/index.json',
      cssVariables: 'css-custom-properties.json',
      layoutSummary: 'layout-summary.json',
      fonts: 'fonts.json',
      animations: 'animations.json'
    },
    stylesheetCount: stylesheetIndex.length
  };
  await writeJson(path.join(stateDir, 'metadata.json'), metadata);
  await updateGlobalIndex(outputRoot, stateDir, metadata);
  return { stateDir, metadata };
}

export async function getWebAnimations(page) {
  return page.evaluate(() => {
    function cssPath(el) {
      if (!el || el.nodeType !== 1) return null;
      if (el.id) return `#${CSS.escape(el.id)}`;
      const cls = [...el.classList].slice(0,2).map(c => `.${CSS.escape(c)}`).join('');
      return `${el.tagName.toLowerCase()}${cls}`;
    }
    return document.getAnimations({ subtree: true }).map(a => {
      const effect = a.effect;
      const timing = effect?.getTiming ? effect.getTiming() : null;
      let keyframes = null;
      try { keyframes = effect?.getKeyframes?.() ?? null; } catch {}
      return {
        id: a.id || null,
        playState: a.playState,
        playbackRate: a.playbackRate,
        startTime: a.startTime,
        currentTime: a.currentTime,
        target: cssPath(effect?.target),
        pseudoElement: effect?.pseudoElement ?? null,
        timing,
        keyframes
      };
    });
  });
}

async function updateGlobalIndex(outputRoot, stateDir, metadata) {
  const indexFile = path.join(outputRoot, 'index.json');
  let index = [];
  try { index = JSON.parse(await fs.readFile(indexFile, 'utf8')); } catch {}
  const relDir = rel(outputRoot, stateDir);
  index.push({ name: metadata.name, dir: relDir, url: metadata.url, title: metadata.title, viewport: metadata.viewport, capturedAt: metadata.capturedAt });
  await writeJson(indexFile, index);
  const rows = index.map(x => `| ${x.name} | ${x.url} | ${x.viewport.width}×${x.viewport.height} | [viewport](${x.dir}/viewport.png) | [html](${x.dir}/page.html) | [metadata](${x.dir}/metadata.json) |`).join('\n');
  const md = `# TeachPad Live Forensic Captures\n\n| State | URL | Viewport | Screenshot | HTML | Metadata |\n|---|---|---:|---|---|---|\n${rows}\n`;
  await writeText(path.join(outputRoot, 'README.md'), md);
}
