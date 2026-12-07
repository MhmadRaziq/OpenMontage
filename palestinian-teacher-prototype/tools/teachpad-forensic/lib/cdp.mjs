import path from 'node:path';
import { ensureDir, writeJson, writeText } from './utils.mjs';

export const COMPUTED_STYLES = [
  'display','visibility','position','inset','top','right','bottom','left',
  'width','height','min-width','max-width','min-height','max-height',
  'margin-top','margin-right','margin-bottom','margin-left',
  'padding-top','padding-right','padding-bottom','padding-left',
  'gap','row-gap','column-gap',
  'grid-template-columns','grid-template-rows','grid-column','grid-row','grid-auto-flow',
  'flex-direction','flex-wrap','flex-grow','flex-shrink','flex-basis','justify-content','align-items','align-self','order',
  'background','background-color','color',
  'border-top-width','border-right-width','border-bottom-width','border-left-width',
  'border-top-color','border-right-color','border-bottom-color','border-left-color',
  'border-radius','box-shadow','opacity','transform','transform-origin',
  'transition-property','transition-duration','transition-delay','transition-timing-function',
  'animation-name','animation-duration','animation-delay','animation-timing-function','animation-iteration-count','animation-direction','animation-fill-mode',
  'font-family','font-size','font-style','font-weight','line-height','letter-spacing','text-align','direction','white-space',
  'overflow','overflow-x','overflow-y','z-index','cursor','pointer-events'
];

export async function attachCdp(page) {
  const client = await page.context().newCDPSession(page);
  await Promise.all([
    client.send('Page.enable').catch(() => {}),
    client.send('DOM.enable').catch(() => {}),
    client.send('CSS.enable').catch(() => {}),
    client.send('Animation.enable').catch(() => {}),
    client.send('Network.enable').catch(() => {})
  ]);

  const stylesheets = new Map();
  const animationEvents = [];
  client.on('CSS.styleSheetAdded', ({ header }) => stylesheets.set(header.styleSheetId, header));
  for (const name of ['Animation.animationCreated','Animation.animationStarted','Animation.animationUpdated','Animation.animationCanceled']) {
    client.on(name, payload => animationEvents.push({ event: name, at: Date.now(), payload }));
  }
  return { client, stylesheets, animationEvents };
}

export async function captureDomSnapshot(client, outFile) {
  const snapshot = await client.send('DOMSnapshot.captureSnapshot', {
    computedStyles: COMPUTED_STYLES,
    includePaintOrder: true,
    includeDOMRects: true,
    includeBlendedBackgroundColors: true,
    includeTextColorOpacities: true
  });
  await writeJson(outFile, snapshot);
  return snapshot;
}

export async function captureStylesheets(client, stylesheets, outDir) {
  await ensureDir(outDir);
  const index = [];
  let i = 1;
  for (const [styleSheetId, header] of stylesheets.entries()) {
    const name = `${String(i++).padStart(3, '0')}.css`;
    const file = path.join(outDir, name);
    let ok = false;
    let error = null;
    try {
      const { text } = await client.send('CSS.getStyleSheetText', { styleSheetId });
      await writeText(file, text);
      ok = true;
    } catch (e) {
      error = String(e?.message || e);
    }
    index.push({
      styleSheetId,
      sourceURL: header.sourceURL || '',
      origin: header.origin,
      title: header.title || '',
      disabled: header.disabled,
      isInline: header.isInline,
      isMutable: header.isMutable,
      file: ok ? name : null,
      error
    });
  }
  await writeJson(path.join(outDir, 'index.json'), index);
  return index;
}

export async function captureMhtml(client, outFile) {
  try {
    const { data } = await client.send('Page.captureSnapshot', { format: 'mhtml' });
    await writeText(outFile, data);
    return true;
  } catch {
    return false;
  }
}
