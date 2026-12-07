# Global fidelity token audit

Audit source: `reconstruction-tokens.json`, `live/dashboard/css-custom-properties.json`, `layout-summary.json`, and production `src/teachpad-dashboard.css` (loaded last by main.tsx). No production token changes in this pass.

GLOBAL VERIFIED means evidence establishes a shared reference value, not that every production screen already uses it. PAGE SPECIFIC means keep scoped; UNKNOWN means no matching evidence or acceptance not run.

| Role | Reference | Production finding | Classification |
|---|---|---|---|
| action / hover / soft | #1677ff / #0969e8 / #e3efff | --tp-blue / --tp-blue-hover / --tp-blue-soft match | GLOBAL VERIFIED |
| ink / strong / muted | #25262b / #0f172a / #6d6f78 | --tp-ink / --tp-ink-strong / --tp-muted match | GLOBAL VERIFIED |
| canvas / panel / border | #f7f8fb / #fff / #eceef3 | --tp-canvas / --tp-panel / --tp-border match | GLOBAL VERIFIED |
| header / rail glass | white .8 / white .92 | --tp-glass #ffffffcc; --tp-glass-strong #fffffff2 rounded representation | GLOBAL VERIFIED |
| radius | cards 12, rail 16, pills 999 | scoped rules in teachpad-dashboard.css | GLOBAL VERIFIED role categories; per-control applicability UNKNOWN |
| shadow | e1/e2/card/header/rail/hover values in JSON | --tp-shadow-* match literals | GLOBAL VERIFIED |
| typography family | system sans, no UI webfont | .tp-* system-ui,-apple-system,Segoe UI,Tahoma,Arial,sans-serif; Arabic fallback adaptation | GLOBAL VERIFIED reference stack; fallback rasterization differs |
| weights / line heights | 400/500/700/800/900; 14/20 body; 12/16 micro | scoped; probe runtime cascade per element | GLOBAL VERIFIED roles; PAGE SPECIFIC greeting 36/40 and 22/28 |
| spacing | 12/16/24 rhythm, not universal 4/8 | retain component-specific rules | GLOBAL VERIFIED rhythm only |
| header / rail | 64 / 72→280; gutter12 | --tp-header-h, --tp-rail-* match | GLOBAL VERIFIED |
| max column | 1480 | capped at1480 | GLOBAL VERIFIED |
| column gutter | kit content inset96; observed grid1208 at1440 | baseline --tp-shell-gutter132 gives1176 at1440; expansion subtracts208 | PAGE SPECIFIC baseline discrepancy; NOT verified equal. Do not change baseline here |
| motion | micro .2 / fast .26 / panel .38 / reveal .65 / rail .56 | shared --duration-* and --tp-ease-rail match | GLOBAL VERIFIED token values; component application must be probed |
| control geometry | rail hit48²; theme58×44; Upgrade76×32 | dimensions scoped, not universal field sizes | PAGE SPECIFIC |
| focus | rail outline2 blue offset2 | .tp-rail-link:focus-visible | GLOBAL VERIFIED rail only; other controls UNKNOWN |
| hover | icon glow; card -6/-4 and shadows | scoped tp selectors | PAGE SPECIFIC |
| disabled | page-specific CSS needed | old shared design system still styles non-dashboard controls | UNKNOWN globally |
| dark | no full dark reference | production contains dark adaptation | UNKNOWN reference fidelity |

Earlier `src/design-system/tokens.css`, `workspace-system.css`, `design-reference/DESIGN-SYSTEM-FROZEN.md` do not override newer reconstruction evidence. They still affect unreconstructed screens; do not refactor them until a specific screen is audited. `assessment.css`, print typography, payloads and business logic stay protected. Dashboard is BASELINE, not newly LOCKED. No Alexandria forced over captured system UI typography.

## Runtime verification 2026-12-02

`comparison/dashboard/production/chromium-1440x1000/dashboard-production-1440x1000-default.json` records header height64, glass rgba(255,255,255,.8), shadow rgba(30,80,90,.08) 0 10px 28px; rail width72, radius16, border1, duration .56s with rail easing. These match reference roles. Runtime rail background is .95 white (reference .92); inherited header/rail color rgb(22,35,58) and line-height23.8px differ from generic reference ink/body20px. Main inherits Alexandria but scoped home/header/rail use system UI. These are recorded discrepancies, not authorization to alter the baseline. Source equality of custom-property literals alone is insufficient to certify the computed cascade.

All16 viewport runs passed no horizontal overflow and no fatal page errors. This does not certify touch/focus/occlusion or state/motion fidelity. Dashboard baseline therefore remains PARTIAL for full certification, untouched in this infrastructure pass.
