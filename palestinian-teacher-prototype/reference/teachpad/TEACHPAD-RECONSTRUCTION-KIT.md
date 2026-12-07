# TEACHPAD RECONSTRUCTION KIT

**Authoritative evidence digest for rebuilding the TeachPad-visible design in our product.**
Every value carries a confidence label: `EXACT` (read directly from capture), `STRONG` (multiple consistent evidence sources), `INFERRED` (derived), `UNKNOWN` (not captured).

Machine-readable twin: `reconstruction-tokens.json` (same directory).

---

## 0. Evidence inventory (what this kit is built from)

| Evidence | Path | Status |
|---|---|---|
| Live forensic captures (5 pages, 1440×1000, LTR, en) | `reference/teachpad/live/{landing-page,login-page,dashboard,elif,ai-tools}/` | 154 files. Each page: `page.html`, `dom-snapshot.json`, `layout-summary.json` (element rects + computed styles), `css-custom-properties.json` (computed vars), `fonts.json`, `animations.json` (WAAPI), `viewport.png`, `full-page.png`, `page.mhtml` |
| Extracted stylesheets | `live/*/stylesheets/*.css` (~25 files) + `live/_session/assets/css/*.css` (11 hashed bundles) | Authored + Tailwind-compiled CSS |
| WACZ session archive | `wacz-analysis/my-archiving-session.wacz` → extracted to `wacz-analysis/extracted/` | 577 CDX records; 2 page-text records (`/dashboard`, `/print?document=…`); WARC 10.8MB |
| Session assets | `live/_session/assets/{images,fonts,css}` | 52 images (dims measured), 7 woff2, 11 css |
| Prior research (repo) | `teachpad-analysis/`, `teachpad-analysis-v2/`, `teachpad-analysis-final/` (OpenMontage root); `design-reference/teachpad/` + `output/teachpad.in/` + `design-review/TEACHPAD-DESIGN-COMPARISON.md` + `books-library/TEACHPAD-PARITY-REPORT.md` (prototype repo) | Screenshots (60+), PRODUCT-MAP, TOOL-INVENTORY, RTL-LANGUAGE, SPACING/TYPOGRAPHY audits, mirrored public HTML |

Captures taken 2026-12-01 (18:51–19:34Z) with Webrecorder ArchiveWeb.page 0.17.3 + project forensic tool `tools/teachpad-forensic/`.

---

## 1. Design system — colors

All values verified in computed CSS (`css-custom-properties.json`, 184 variables) and authored CSS. Full list in `reconstruction-tokens.json`.

### Core palette — EXACT

| Role | Value | TeachPad variable(s) |
|---|---|---|
| Primary blue | `#1677ff` | `--teachpad-blue`, `--elif-accent`, Tailwind `bg-brand` → `var(--theme-action-bg,#1677ff)`; also HSL `--primary: 213 100% 54%` |
| Primary hover / action | `#0969e8` | `--teachpad-hoverBlue`, `--elif-accent-strong`, `--theme-action-bg`, `--theme-link` |
| Accent soft wash | `#e3efff` | `--elif-accent-soft` (= Tailwind blue-100, hover gradient stop) |
| Focus ring | `#1677ff80` | `--tw-ring-color`; focus ring pattern = `outline-2px solid var(--teachpad-blue)` offset 2 on rail links |
| Ink (body) | `#25262b` | `--teachpad-ink`, `--elif-ink`; heading override `text-slate-900` |
| Ink strong | `#0f172a` | `--elif-ws-ink-strong`, `--elif-book-ink-strong` |
| Muted text | `#6d6f78` | `--teachpad-muted`, `--elif-muted`; secondary `#7b7e89` (`--teachpad-secondaryText`) |
| Placeholder | `#9ca0aa` | `--teachpad-placeholderText` |
| Card border | `#eceef3` | `--teachpad-cardBorder`, `--elif-line`, `--line-rgb: 236 238 243` |
| Page canvas | `#f7f8fb` | `--teachpad-inputBg`, `--elif-bg` |
| Panel | `#ffffff` | `--elif-panel`, `--theme-surface` |
| Soft panel (default card hover) | `#f8ffff` | `--teachpad-softPanel` |
| Tag bg | `#f5f7fb` | `--teachpad-tagBg` |
| Header glass | `bg-white/80` + `backdrop-blur-xl` | header classes — EXACT |
| Rail glass | `rgb(255 255 255/.92)` + `backdrop-blur(12px)` | `.rail-surface` — EXACT |
| Scrim | `#080e1a73` (theme) / `#25262b47` (elif) | `--theme-scrim`, `--elif-scrim` — EXACT |

### Status — EXACT

| Role | Value | Variable |
|---|---|---|
| Success | `#059669` (fill `#10b981`, ink `#065f46`, line `#a7f3d0`, soft `#ecfdf5`) | `--elif-ws-success*` |
| Warning | `#d97706` (text `#b54708`) | `--elif-ws-warn`, `--elif-warn` |
| Danger | `#ef4444` (`#eb3b5a` accent red; soft `#fef3f2`) | `--elif-ws-danger`, `--teachpad-errorRed`, `--elif-danger` |

### Pastel tool-tile palette — EXACT (the signature TeachPad washes)

`--teachpad-aqua #dffafa` · `aquaAccent #16a9b6` · `green #e5ffc6` · `lavender #e9e1ff` · `lilac #f2dcff` · `mint #c7f7ed` · `peach #ffe1d2` · `pink #ffdce8` · `red #ffd9de` · `sky #c9f7fb` · `yellow #fff0bf`

Usage patterns (EXACT classes): streak pill = `from-orange-50 to-amber-50` gradient + `border-orange-200` + `text-orange-700`; plan banner = `from-teachpad-tag to-white` gradient; clickable-card hovers = `linear-gradient(135deg, <pastel> 0%, #fff 74%)` with washes `#dbeafe`/`#dffafa`/`#e6fbf4`/`#e3efff`.

### Book-reader palette (elif / print) — EXACT
Full slate+paper system in tokens JSON (`color.elif_reader`): paper `#fff`, canvas `#f8fafc`, ink `#1f2937`, line `#e5e7eb`, navy `#1e3a8a`, book-blue `#0369a1`, teal `#0d9488`, gold `#d97706`, table tones `#f5ba82/#fde9d2/#fff3e5/#f9b977`, reader nav (warm gray) `#ede8e1/#e5dfd6/#f3eee7/#e2ddd5`, quote bg `#f1f7ff`, gutter `44px`, measure `min(720px, 100%)`.

**Dark mode**: `html.dark` overrides exist (e.g. `.rail-nav-link:hover .rail-label{text-shadow:0 0 16px #73aeff40}`), theme toggle drives `data-dark` attr — but a dark capture was NOT taken. Dark values: UNKNOWN beyond these scattered rules.

---

## 2. Design system — typography

- **Font stack — EXACT**: `ui-sans-serif, system-ui, sans-serif, Apple Color Emoji, Segoe UI Emoji, Segoe UI Symbol, Noto Color Emoji`. No custom UI webfont is declared anywhere in the extracted CSS; only KaTeX families (`KaTeX_Main` etc.) are registered for math, unloaded until rendered. Prior `TYPOGRAPHY-AUDIT.md` independently reached the same conclusion — verified, now confirmed against `fonts.json` (0 loaded UI fonts) and font-family greps.
- Monospace — EXACT: `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace`.

### Roles

| Role | Value | Confidence |
|---|---|---|
| Dashboard greeting h1 | `sm:text-4xl` = 36/40px, `font-extrabold` (800), `tracking-tight`, `text-slate-900`; base `text-h3` = 22/28px | EXACT |
| `.text-h3` utility | 1.375rem/1.75rem (22/28px) | EXACT |
| Body | `text-sm` = 14/20px | EXACT |
| Greeting subtitle | `text-sm font-medium text-slate-500` | EXACT |
| Micro | `.text-micro` = 12/16px (streak pill text) | EXACT |
| Buttons (small) | `text-xs` (12px) `font-bold` (Upgrade); `font-extrabold` (800) plan banner | EXACT |
| Rail labels | `text-xl font-medium` (20px), floating at `left:56px` | EXACT |
| Card titles (books) | computed 14/20 weight 900 | STRONG (prior audit, consistent with token scale) |
| Shelf heading (books) | computed 36/40 weight 800; tablet 28/36; phone 22/27.5 | STRONG (prior audit) |
| Chapter row | inherits 16/24 | STRONG (prior audit) |
| Weights used | 400/500/700/800/900 (font-medium, font-bold, font-extrabold + 900 computed) | EXACT classes, 900 STRONG |

---

## 3. Design system — shape

| Shape | Value | Used by | Confidence |
|---|---|---|---|
| `.rounded-card` | 12px | Upgrade button, stat icon tile, generic cards | EXACT |
| `.rounded-2xl` | 16px | mobile menu button, cards | EXACT |
| Rail surface | 16px | `.rail-surface` | EXACT |
| Nav link | 12px (`rounded-xl`) | `a.rail-nav-link` 48×48 | EXACT |
| Pill | 999px (`rounded-full`) | streak pill, avatar, theme-toggle track | EXACT |
| Ask bar (expanded) | 24px | `.gemini-search-bar[data-has-content=true]` | EXACT |
| Plan banner | 18px (`rounded-[18px]`) | quota banner | EXACT |
| Stat icon tile | 12px | `.dashboard-stat-icon` 36×40 | EXACT |

Borders: 1px `--teachpad-cardBorder` on cards/rail/header; avatar ring `ring-4 ring-blue-100`; streak border `orange-200`.

Shadows (all EXACT):
- `--teachpad-shadowCard #1e505a14` → header `0 10px 28px`
- `--teachpad-shadowToolCard #1e325012`
- `--teachpad-shadowBlue #1677ff38` (icon glow `drop-shadow(0 0 5px)`)
- stat card `0 5px 18px #1e40640d`
- rail `0 12px 32px #1018281f`
- `.shadow-e1` `0 1px 2px #1018280f`, `.shadow-e2` `0 4px 12px #10182814` (Upgrade hover)
- premium hover `0 24px 58px #271e5b21` (lg) / `0 18px 42px #271e5b1f` (sm)
- drawer `--elif-drawer-shadow: -16px 0 48px #0f172a29, -4px 0 16px #0f172a14`
- toggle thumb `0 1px 4px #0f172a29`

---

## 4. Design system — spacing rhythm

Derived from measured rects (1440×1000) + CSS. Do **not** assume a generic 4/8 grid: observed rhythm is **12 / 16 / 24** with specific component dims.

| Measure | Value | Evidence | Confidence |
|---|---|---|---|
| Rail gutter | 12px (`left-3`, `--rail-gutter`) | aside x=12 | EXACT |
| Rail peek width | 72px (`--rail-peek-w`; `--app-rail-w:72px` computed on `main`) | aside w=72 | EXACT |
| Rail expanded | 280px (`--rail-w`); hold = 238px (`.rail-hold`) | CSS | EXACT |
| Rail inner nav | 60px wide (aside px-1.5 py-2) | nav rect w=60 | EXACT |
| Rail link | 48×48, 52px rhythm (4px gap) | 9 links y=268→684 | EXACT |
| Rail vertical position | `fixed left-3 top-1/2 -translate-y-1/2` — floating, vertically centered | aside y=258..742 | EXACT |
| Header height | 64px (`h-16`) | main pt-16 | EXACT |
| Content max width | 1480px (`.app-content max-w-[1480px]`) | CSS | EXACT |
| Content padding | `px-4 sm:px-5 lg:px-6 py-4 xl:py-5`; left = `calc(rail + gutter*2)` = 96px collapsed | CSS | EXACT |
| Observed content grid | 1208px wide at x=152 (sections `mx-auto` inside max-1480) | sections x=136..1376 | EXACT |
| Stat card | 290×126 (min-h 116, p-12px, gap-8px inner), grid gap 16px | 4 cards x=152/458/764/1070 | EXACT |
| Quick-access card | 232×89, gap 12px | 5 cards x=153→1127 | EXACT |
| Tool card (ai-tools) | 596×126, 2-col, gap 12px | 6 cards | EXACT |
| Workshop card image | 389×176 | artLink rects | EXACT |
| Recent row | 1174×60 full-width clickable row | rect | EXACT |
| Section gap | `gap-6` (24px) between top-level blocks; observed inter-section whitespace 38–90px (incl. headings) | DOM | EXACT/STRONG |
| Ask bar | max-w 760px, h=64 collapsed | rect | EXACT |
| Greeting mascot | h-20 (80px) base / sm:h-24 (96px) | classes | EXACT |
| Plan banner | px-4 py-2.5 mb-3; icon tile 32×32; Upgrade h-8 | classes + rect 76×32 | EXACT |
| Mobile bottom nav space | `calc(72px + env(safe-area-inset-bottom,0px))` | `--mobile-nav-space` | EXACT |
| Book-reader gutter/measure | 44px / min(720px,100%) | `--elif-gutter/--elif-measure` | EXACT |

Prior `SPACING-AUDIT.md` cross-check: books grid 1208px from x=152, covers 229×350, track gap 16, rail 72px — **consistent** with our captures (verified, no corrections needed).

---

## 5. TEACHPAD SHELL

```
Desktop (≥lg, captured at 1440×1000)
┌──────────────────────────────────────────────────────────────┐
│ header fixed inset-x-0 top-0 z-40 h-16                       │  bg-white/80 + blur-xl
│  right cluster: AI Tools · Books · 🔥streak pill · theme · ⓐ  │  border-b cardBorder
├──────────────────────────────────────────────────────────────┤
│ aside.rail-expand-motion fixed left-3 top-1/2 z-40 w-72      │  floating glass pill,
│  (vertically centered, 9 × 48×48 rail-nav-link)              │  radius 16, shadow rail
│                                                              │
│   main.min-h-screen > .app-content max-w-1480 mx-auto        │  padding-left calc(72+24)
│   [plan banner] [greeting] [ask-bar] [stats] [workshops]     │
│   [recent] [quick access]                                    │
└──────────────────────────────────────────────────────────────┘
Mobile (<lg): header h-16 w/ hamburger + logo 154px; bottom nav
(Home Workshops Elif AI Tools More) fixed; content pb-20 pt-16.
```

- **Positioning — EXACT**: header `fixed inset-x-0 top-0 z-40`; rail `fixed left-3 top-1/2 -translate-y-1/2 z-40`; rail label floats `z-60`; FAB `fixed bottom-28 right-*` (48×48, elif quick-ask). `main` = `min-h-screen pb-20 pt-16 lg:pb-0 lg:pt-0`.
- **Header contents — EXACT (classes)**: logo `a > img /assets/teachpad-logo.webp max-h-8 w-[154px]`; theme toggle module 58×44 track-pill; streak pill `h-8 rounded-full border-orange-200 from-orange-50 to-amber-50 text-orange-700 font-extrabold` with 🔥, opens streak dialog (`aria-haspopup="dialog"`); avatar `h-10 w-10 rounded-full border-2 border-white ring-4 ring-blue-100` → `/dashboard/profile`, `aria-haspopup="menu"`; desktop-only extra links `AI Tools` (122×40) and `Books` (90×40) h-10.
- **Expand behavior — EXACT**: width/padding transitions `.56s cubic-bezier(.22,1,.36,1)`; labels `max-width 0→190px .38s` + `opacity .26s` + `translate(-8px→0)`, staggered `--rail-label-delay` (observed 28–80ms); two modes: `.rail-label-floating` (peek) and in-flow expanded; `.rail-narrow` pads 14px and fades content (`.rail-fade`).
- **Max-width behavior — EXACT**: content `max-w-[1480px] mx-auto`; inner dashboard blocks also `max-w-[1480px] gap-6`; observed grid 1208px.
- **Overlay**: scrim `--theme-scrim #080e1a73`; drawer shadow defined for elif side panel. Modals: streak dialog, share dialog, account menu (popover). z-index: header/rail 40, floating labels 60, drawers unmeasured (UNKNOWN).
- **Capture state**: rail was collapsed (`--app-rail-w:72px` on main); expanded 280px value comes from the token, not a captured screenshot — expanded-state visuals are STRONG/inferred from CSS.

---

## 6. Navigation anatomy

**Items (order, desktop rail) — EXACT** (rail DOM text + WACZ page text agree):
`Home · Elif · AI Tools · Books · Workshops · Recent · Saved · Billing · Settings`

| Property | Value | Confidence |
|---|---|---|
| Collapsed (peek) | 72px glass pill, vertically centered; icon-only 48×48 `rounded-xl`; label hidden (`max-width:0`, opacity 0) | EXACT |
| Expanded | 280px; labels slide in (190px max-w); same 48×48 row height | EXACT (CSS), visual STRONG |
| Active item | blue icon + glow `drop-shadow(0 0 5px #1677ff38)` (hover/active rule); EXACT active-bg class not captured → UNKNOWN; INFERRED soft blue wash consistent with `--elif-accent-soft` | see label |
| Hover | icon → `--teachpad-blue` + glow; label → ink + soft text-shadow `0 0 16px #25262b24` | EXACT |
| Focus-visible | `outline: 2px solid var(--teachpad-blue); outline-offset: 2px` | EXACT |
| Icon | Lucide 24×24, stroke-width 2, in 48×48 hit area | EXACT |
| Label typography | `text-xl font-medium`, floating variant at `left:56px`, vertically centered | EXACT |
| Footer/account | NOT in rail. Account lives in header avatar (menu popover); plan/quota in dashboard plan banner + billing page | EXACT (absence) |
| Transition | width/padding .56s `cubic-bezier(.22,1,.36,1)`; labels .38s same ease + .26s opacity, stagger 28–80ms | EXACT |
| Mobile | bottom nav: Home, Workshops, Elif, AI Tools, More (fixed, safe-area padded) | EXACT |

Plan/quota UI (from WACZ text + DOM): `Free plan — 1/3 generations this month` banner with zap tile + Upgrade button; settings page groups: Profile & account, Security, Teaching Preferences, Referral Program, Display & sound, Billing (WACZ text — EXACT for labels).

---

## 7. Dashboard anatomy (`/dashboard`, captured 1440×1000)

Measured region map (y = px from top; content grid x=136..1376, w=1240/1208):

```
Dashboard
├── Header (fixed, h=64) — logo, [AI Tools, Books], streak pill, theme toggle, avatar menu   y=0–64
├── Plan banner — rounded-18 gradient tag→white, zap tile 32², "Free plan — 1/3 generations
│   this month" + Upgrade (76×32)                                            y≈76–140
├── Greeting (centered) — elif mascot img h-20/24 (drop-shadow blue), h1 "Good evening,
│   mohammad" 36px/800 + greeting-evening icon h-14, subtitle "What are you teaching
│   today? Ask Elif, or pick a tool."                                        y≈150–360
├── Ask bar "Ask Elif 2.0" — max-w-760, h=64, pill input, 4-color animated aura
│   (blue/green/yellow/pink, 4400ms loops)                                   y=374–438
├── dashboard-stats — 4 × stat-card 290×126 (icon tile 36×40 r12, svg 22², title +
│   "N Total Created"): Lesson Planner · Worksheet Generator · Notes Generator ·
│   Presentation Generator; then centered "View All Tools" pill 116×34       y=502–702
├── Workshops section (1240×502) — heading + "View all" (88×44); 2 workshop cards
│   (image 389×176, title 22px, "View details" 90×44, "Ended" chip)          y=766–1268
├── Recent Generations (1240×136) — heading + "View All" (73×30); row 1174×60
│   "Relations and Functions Class 11 • Mathematics Lesson Plan"             y=1292–1428
├── Quick Access (desktop `hidden lg:block`, 1240×165) — heading + "Customize"
│   (113×30); 5 cards 232×89: Lesson Planner · Worksheet Generator · Notes
│   Generator · Saved Resources · Classroom Tools                            y=1516–1681
└── Elif FAB — 48×48 fixed bottom-right (above content, z high)              y≈928+
```

Region details:

| Region | Surface | Spacing | Interaction | Responsive |
|---|---|---|---|---|
| Plan banner | gradient `tag→white`, border cardBorder, r18 | px-4 py-2.5, mb-3 | Upgrade → billing | hidden pattern UNKNOWN (slot `#dashboard-plan-banner-slot`) |
| Greeting | transparent on canvas | mb-1..3; reveal 700ms | none | mascot h-20→h-24, h1 22→36px |
| Ask bar | white pill, aura behind | mb-6/mb-10 | typing expands (r24, wraps rows) | max-w-760 stays |
| Stats | white cards, shadow `0 5px 18px #1e40640d`, hover premium-sm | grid gap 16 | link cards; mobile 2-col gap 12 (`dashboard-stats` rule) | 4→2 cols |
| Workshops | white cards w/ 176px art | cards gap ~24 | art link + details link | 2→1 col (INFERRED) |
| Recent | row hover wash | row h=60 | whole row clickable (`clickable-card premium-hover-sm`) | full-width list |
| Quick Access | white cards 232×89, hover `#f8ffff`→pastel gradient | gap 12 | whole card link; Customize opens editor (nested state, prior PRODUCT-MAP) | desktop-only (lg:block) |

Interactive states observed: `premium-hover` (−6px lift + big soft shadow), `premium-hover-sm` (−4px), `clickable-card` hover bg swap, active `translate-y-px` on streak, `active:scale-95` on avatar.

---

## 8. Component inventory

| TeachPad component | Evidence | Geometry | Visual treatment | States | Our equivalent |
|---|---|---|---|---|---|
| Rail nav item | `a.rail-nav-link` DOM+CSS | 48×48, r12, icon 24² | transparent → blue icon on hover, glow | active(hover-style) / focus ring 2px blue / label slide | Sidebar nav item |
| Floating rail label | `.rail-label*` CSS | max-w 190, left 56 | 20px medium ink, text-shadow | hover/focus reveal, stagger | Sidebar label |
| Tool/creation card (ai-tools) | 6 `a` cards 596×126 | grid gap 12 | white card, title+desc, icon tile; hover pastel gradient + premium lift | hover/focus | ToolCards catalog-card |
| Quick-access card | 5 `a.clickable-card.premium-hover` 232×89 | gap 12 | white, r12, hover `#f8ffff`/gradient | hover, active −2px | Shortcut card |
| Stat card | `a.dashboard-stat-card` 290×126 | p12, gap8 | icon tile 36×40 r12 pastel, title 800, "N Total Created" muted | hover premium-sm | Dashboard stat/summary card |
| Book cover card | prior books audit + assets (294×417 covers) | 229×350 desktop | cover img, 14/20 w900 title, track gap 16 | hover lift 4px | Book card |
| Resource row | recent row 1174×60 | h60 | `clickable-card premium-hover-sm`, meta "Class 11 • Mathematics" | hover wash | Resource-row |
| Button primary | Upgrade (EXACT classes) | h-8/px-3/text-xs; `bg-brand text-white shadow-e1 hover:bg-blue-600 hover:shadow-e2 rounded-card` | brand blue, r12 | hover darker+shadow, active scale-95 | Button primary |
| Streak pill | DOM classes | h-8 (115×36 desktop) | orange gradient pill 🔥 | hover −0.5 lift, dialog | Status chip |
| Theme toggle | module CSS | 58×44 track, 24 thumb | track inputBg border cardBorder; thumb white/blue; sun/moon 15px | dark translate 26px, rotate sun 45° | Theme switch |
| Avatar | DOM | 40×40 (header) | rounded-full ring-4 blue-100, border-2 white | hover −0.5/ring-blue-200, menu | Account avatar |
| Ask/search bar | `.gemini-search-bar` | 760×64→expanded r24 | pill, animated aura, `view-transition-name: elif-composer` | focus ring suppressed (custom), expands with content | WorkspaceSearch |
| Prompt card (elif) | 4 buttons 354×87 | grid gap 12 | suggestion text card | hover UNKNOWN detail | Suggestion chip |
| Plan/quota banner | DOM | full-width r18 | gradient tag→white, zap tile | — | Trial banner |
| Modal/dialog | streak + share dialogs referenced (`aria-haspopup=dialog`) | — | scrim `#080e1a73` | open/close | Modal |
| Empty state | saved-resources screenshot 17; elif "No recent chats" text | — | text + illustration asset | — | EmptyState |
| Loading state | Lottie `robot-working-blue.json` asset; `dashboard-generating` classes exist | — | Lottie animation | — | LoadingVisual |
| Workshop card | 2 cards 389×176 art | gap ~24 | art + "Ended" chip + View details 90×44 | hover | — (no equivalent; optional) |
| FAB | `a.fixed.bottom-28` 48×48 | 48² | floating action (elif quick-ask) | — | — |

Not captured / not evidenced: data tables, toasts, forms beyond ask-bar, stepper/wizard screens (prior screenshots cover them at screenshot level only).

---

## 9. Motion system

Tokens — EXACT: `--duration-micro .2s`, `--motion-fast .26s`, `--motion-panel .38s`, `--duration-reveal .65s`, `--ease-premium cubic-bezier(.16,1,.3,1)`, `--ease-out cubic-bezier(.2,0,0,1)`, rail ease `cubic-bezier(.22,1,.36,1)`.

| Where | Spec | Confidence |
|---|---|---|
| Card hover (premium) | `transform/box-shadow/border-color/background var(--duration-micro) var(--ease-premium)`; hover `translateY(-6px)` + `0 24px 58px #271e5b21`; sm −4px/`0 18px 42px #271e5b1f`; active −2px | EXACT |
| Plain clickable card | transition all .2s; hover bg swap | EXACT |
| Rail expand | width/padding .56s `(.22,1,.36,1)` | EXACT |
| Rail labels | max-width .38s + transform .38s same ease; opacity .26s; stagger `--rail-label-delay` 28–80ms | EXACT |
| Greeting reveal | WAAPI 700ms linear (`animate-greeting-reveal`), class ease `cubic-bezier(0.16,1,0.3,1)` duration-300 on inner | EXACT |
| Ask-bar aura | 4 layers, 4400ms infinite, delays −11s steps | EXACT |
| Theme thumb | transform .3s `(.22,1,.36,1)`; track colors .22s | EXACT |
| Rail enter/exit | transform .28s / opacity .24s `cubic-bezier(.16,1,.3,1)`; off-state translate 24px/16px | EXACT |
| View transitions | `view-transition-name: elif-composer` on composer | EXACT |
| Reduced motion | `.reveal-card,.slide-in-*,.premium-hover*,.marketing-float-slow,.hero-float,.hero-blob,.workspace-resource-*` → `transition:none!important;animation:none!important` | EXACT |

---

## 10. What TeachPad does NOT have (negative evidence — EXACT absences)

- No custom UI webfont (system-ui only).
- No left full-height sidebar: the rail is a **floating vertically-centered glass pill**.
- No green/teal brand: single blue accent + pastel washes; success/warn/danger only for status.
- No sidebar account block: account = header avatar menu; quota = plan banner.
- No heavy gradients on surfaces: gradients only as pastel hovers and the two banner washes.

---

## 11. Unknown / unsupported

- Dark-mode token values (only scattered `html.dark` rules captured).
- Active nav-item background (exact class not present in extracted CSS; inferred soft blue).
- Mobile sheet/drawer geometry (no mobile capture in `live/`; prior v2 screenshots cover 390/768 at screenshot level only).
- Modal internals, wizard/stepper geometry, dropdown menus (not in the 5 captured pages).
- Exact line-height/letter-spacing per element beyond those listed (prior audit points to `browser-measurements.json` outside this evidence set).
