/**
 * Development-only viewport diagnostics.
 *
 * Logs the exact geometry the layout engine is working with, so a
 * "it looks different in browser X" report can be answered with numbers
 * instead of screenshots. Never runs in a production build.
 *
 * Read the output top-down:
 *   - innerWidth / clientWidth  → the CSS viewport the layout is using
 *   - visualWidth * visualScale → pinch-zoom (desktop should be scale 1)
 *   - dpr                       → device pixel ratio, NOT a layout input
 *   - boxes                     → each wrapper's real box + computed width
 *                                 rules, which exposes `zoom`/`scale`/caps
 */
const SELECTORS = [
  "html",
  "body",
  "#root",
  "main.workspace",
  ".tp-home",
  ".tp-greeting",
  ".tp-greeting h1",
  ".tp-ask-bar",
  ".tp-stats",
  ".tp-stat-card",
  ".tp-recent",
  ".tp-quick-grid",
  ".tp-rail",
  ".tp-header",
];

type BoxReport = {
  selector: string;
  found: boolean;
  width: number;
  height: number;
  x: number;
  y: number;
  cssWidth: string;
  cssMaxWidth: string;
  cssMinWidth: string;
  fontSize: string;
  transform: string;
  zoom: string;
  paddingInline: string;
  marginInline: string;
  position: string;
  overflowX: string;
};

function readBox(selector: string): BoxReport {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) {
    return {
      selector,
      found: false,
      width: 0,
      height: 0,
      x: 0,
      y: 0,
      cssWidth: "-",
      cssMaxWidth: "-",
      cssMinWidth: "-",
      fontSize: "-",
      transform: "-",
      zoom: "-",
      paddingInline: "-",
      marginInline: "-",
      position: "-",
      overflowX: "-",
    };
  }
  const rect = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  return {
    selector,
    found: true,
    width: Math.round(rect.width * 100) / 100,
    height: Math.round(rect.height * 100) / 100,
    x: Math.round(rect.x * 100) / 100,
    y: Math.round(rect.y * 100) / 100,
    cssWidth: style.width,
    cssMaxWidth: style.maxWidth,
    cssMinWidth: style.minWidth,
    fontSize: style.fontSize,
    transform: style.transform,
    zoom: style.zoom,
    paddingInline: `${style.paddingInlineStart} / ${style.paddingInlineEnd}`,
    marginInline: `${style.marginInlineStart} / ${style.marginInlineEnd}`,
    position: style.position,
    overflowX: style.overflowX,
  };
}

export function logViewportDiagnostics(): void {
  if (!import.meta.env.DEV) return;

  const doc = document.documentElement;
  const report = {
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,

    clientWidth: doc.clientWidth,
    clientHeight: doc.clientHeight,

    visualWidth: window.visualViewport?.width ?? null,
    visualHeight: window.visualViewport?.height ?? null,
    visualScale: window.visualViewport?.scale ?? null,

    dpr: window.devicePixelRatio,

    screenWidth: window.screen.width,
    screenHeight: window.screen.height,

    bodyWidth: Math.round(document.body.getBoundingClientRect().width * 100) / 100,
    htmlWidth: Math.round(doc.getBoundingClientRect().width * 100) / 100,

    rootFontSize: getComputedStyle(doc).fontSize,
    bodyFontSize: getComputedStyle(document.body).fontSize,
    textSizeAdjust:
      getComputedStyle(doc).getPropertyValue("-webkit-text-size-adjust") ||
      getComputedStyle(doc).getPropertyValue("text-size-adjust") ||
      "auto",
    fontFamily: getComputedStyle(document.querySelector(".tp-home") ?? document.body)
      .fontFamily,
    fontsReady: document.fonts.status,

    // Media queries the layout actually resolves — a mismatch between these
    // and the expected desktop set means the viewport (not the CSS) is wrong.
    media: {
      min1024: matchMedia("(min-width: 1024px)").matches,
      min1200: matchMedia("(min-width: 1200px)").matches,
      min1400: matchMedia("(min-width: 1400px)").matches,
      reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
      pointerFine: matchMedia("(pointer: fine)").matches,
    },

    boxes: SELECTORS.map(readBox),
  };

  // eslint-disable-next-line no-console
  console.groupCollapsed(
    `%c[viewport] ${window.innerWidth}×${window.innerHeight} · dpr ${window.devicePixelRatio} · visual ${window.visualViewport?.width ?? "?"}@${window.visualViewport?.scale ?? "?"}`,
    "color:#1677ff;font-weight:700",
  );
  // eslint-disable-next-line no-console
  console.table(report.boxes);
  // eslint-disable-next-line no-console
  console.log(report);
  // eslint-disable-next-line no-console
  console.groupEnd();
}
