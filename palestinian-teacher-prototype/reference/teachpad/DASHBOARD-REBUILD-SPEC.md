# DASHBOARD REBUILD SPEC — TeachPad → our `/app`

Purpose: another agent can rebuild our `/app` dashboard shell **without making design decisions**. Every value is traced to evidence. Confidence labels: `EXACT` / `STRONG` / `INFERRED` / `UNKNOWN`.
Source of truth: `TEACHPAD-RECONSTRUCTION-KIT.md` + `reconstruction-tokens.json` (same dir). RTL layer: `TEACHPAD-RTL-RECONSTRUCTION.md`.

> Scope guard: this spec describes the TARGET design language only. It does not authorize touching `src/` — implementation happens in a later task.

---

## 1. Shell dimensions

| Token | Value | Confidence |
|---|---|---|
| Rail peek (default) | 72px wide floating pill, vertically centered (`left:12px; top:50%; translateY(-50%)`) | EXACT |
| Rail expanded | 280px (same anchor), hold-width 238px | EXACT (token) / visual STRONG |
| Rail gutter | 12px | EXACT |
| Header height | 64px, fixed, full-width | EXACT |
| Content left padding | `calc(rail-width + 2×12px)` → 96px collapsed | EXACT (CSS formula) |
| Content max width | 1480px centered; observed inner grid 1208px @1440 | EXACT |
| Content padding | inline 16/20/24px (mobile→desktop), block 16/20px | EXACT |
| Mobile bottom nav | fixed, 72px + safe-area reserved | EXACT |

Our mapping: keep our workspace grid but adopt floating-pill rail + 1480 max width. Our current fixed 232px left sidebar is NOT TeachPad — replace behavior only when the dashboard-rebuild task is opened.

## 2. Navigation (rail)

- Items in order: Home, Elif(→assistant), AI Tools(→tools), Books(→كتبي), Workshops(→n/a), Recent(→آخر الأعمال), Saved(→المحفوظات), Billing, Settings(→الإعدادات). Ours maps to: الرئيسية, المساعد, أدوات الإنشاء, كتبي, آخر الأعمال, المحفوظات, الإعدادات (no workshops/billing in our MVP). Confidence on order: EXACT for TeachPad, mapping INFERRED.
- Geometry: 48×48 rows, r12, Lucide 24×24 icons, 4px gap between rows (52px rhythm).
- Collapsed: icon-only, labels hidden. Expanded: labels slide to 190px max-width.
- States: hover icon `#1677ff` + `drop-shadow(0 0 5px #1677ff38)`; label ink `#25262b`; focus `outline:2px solid #1677ff, offset 2`. Active bg: UNKNOWN exact → use `#e3efff` wash (STRONG-inferred).
- Motion: expand .56s `cubic-bezier(.22,1,.36,1)`; label .38s same ease + .26s opacity, stagger 28–80ms.
- RTL: rail anchors to inline-start (right side in Arabic); see RTL doc §2.

## 3. Header (64px)

Composition (desktop):
1. Logo — wordmark image `max-h-8` (32px), width ≤154px, click → home. EXACT
2. (desktop-only) Text links: AI Tools, Books — h-10 buttons. EXACT
3. Streak/allowance pill — `h-8 rounded-full`, orange-50→amber-50 gradient, orange-200 border, orange-700 text, 12px bold, leading emoji/status icon, opens dialog. EXACT classes; our content = trial allowance (`⏳ 9 متبقي`). Mapping INFERRED.
4. Theme toggle — 58×44 pill switch: track `#f7f8fb` bg + `#eceef3` border, 24px thumb white (light) / `#0969e8` (dark, translate 26px); sun 15px left / moon 15px right; motion .3s `(.22,1,.36,1)`. EXACT
5. Account avatar — 40×40 circle, white border-2 + `ring-4 #dbeafe`, image cover, opens menu popover (`aria-haspopup="menu"`); hover lift −2px + ring `#bfdbfe`. EXACT
- Surface: `bg white/80`, `backdrop-blur-xl`, border-b `#eceef3`, shadow `0 10px 28px #1e505a14`. EXACT
- Header hosts NO page title breadcrumb (that lives in page content). EXACT absence.

## 4. Dashboard composition (section order)

Top→bottom, all inside `max-w-1480` centered column, `gap-6` (24px) rhythm:

1. **Plan/allowance banner** — full-width, r18, gradient `#f5f7fb→#fff`, border `#eceef3`; 32×32 rounded-card icon tile (zap; ours: spark) on tag bg; text `14px/800 ink` + muted segment; right: primary button h-8 r12 12px bold ("Upgrade"; ours: عرض الخطة). mb 12px. EXACT structure.
2. **Greeting (centered)** — mascot/avatar img 80px (96px ≥sm) with soft blue drop-shadow; h1 `36px/40px 800 slate-900 tracking-tight` (base 22/28) + trailing greeting icon 40→56px; subtitle `14px medium #64748b`: ours = "ماذا تريد أن تنجز اليوم؟ اسأل المساعد أو اختر أداة." (translation, INFERRED wording). Reveal 700ms.
3. **Ask bar** — max-w 760px, h-64 pill; input + trailing actions; 4-layer aura animation (blue `#78bafa8c`, green `#6ee2b88c`, yellow `#fad66e8c`, pink `#f8a8d28c`; 4400ms, stagger −11s). Ours: search entry → tools. EXACT visuals; ours behavior INFERRED.
4. **Tool stats grid** — 4 link-cards 290×126 (min-h 116, p-12, gap-8 inner; grid gap 16): pastel icon tile 36×40 r12 (22×22 icon), title 800, meta "N Total Created" muted. Hover: premium-sm (−4px + `0 18px 42px #271e5b1f`). Mobile: 2-col gap 12. Ours maps 1:1 to worksheet/exam/lesson_plan/books stats.
   - "View All Tools" pill (116×34) centered under grid. EXACT
5. **Recent generations** — heading + "View All" (73×30 text-button); rows h-60 full-width `clickable-card premium-hover-sm` (title + `Class · Subject · Type` meta). Ours = آخر أعمالك resource rows. EXACT geometry.
6. **Quick Access (desktop-only)** — heading + "Customize" (113×30); 5 cards 232×89 gap-12, white, hover pastel gradient `linear-gradient(135deg, pastel 0%, #fff 74%)` + lift −6px shadow `0 24px 58px #271e5b21`. Ours = الوصول السريع (4 cards; 5th optional). EXACT geometry.
7. **Workshops region** (TeachPad-only; SKIP in ours — no equivalent product area) — for completeness: 2 cards w/ 389×176 art, "Ended" chip, View details 90×44.

Density check: banner(~56) + greeting(~200) + ask(64+24) + stats(126+34) + recent(136) + quick(165) ≈ 1000px → matches captured full-page 1665px with workshops included. Our first viewport target: banner+greeting+ask+stats+recent start visible @900px height. STRONG.

## 5. Colors (use verbatim)

Primary `#1677ff`; hover `#0969e8`; soft wash `#e3efff`; ring `#1677ff80`; ink `#25262b`; muted `#6d6f78`; secondary `#7b7e89`; placeholder `#9ca0aa`; border `#eceef3`; canvas `#f7f8fb`; panel `#fff`; soft panel `#f8ffff`; tag `#f5f7fb`; scrims `#080e1a73`/`#25262b47`. Pastels for tiles: `#dffafa #e5ffc6 #e9e1ff #f2dcff #c7f7ed #ffe1d2 #ffdce8 #ffd9de #c9f7fb #fff0bf`. Status: success `#059669`, warn `#d97706`, danger `#ef4444`. All EXACT.

Our color-rule reconciliation (decision recorded for implementation task): our current primary green `#0F714B` is a product constraint — when rebuilding, EITHER adopt TeachPad blue as the workspace action color OR keep green and take TeachPad's neutral scale only. This spec does not decide that; it supplies exact TeachPad values.

## 6. Typography

- Stack: `ui-sans-serif, system-ui, sans-serif, …emoji fallbacks`. EXACT. (Our Alexandria stays for Arabic; TeachPad has no Arabic UI to copy.)
- h1 greeting 36/40 w800 tracking-tight (22/28 base). EXACT
- Body 14/20; subtitle 14/20 medium muted. EXACT
- Micro/labels 12/16; small buttons 12px bold/800. EXACT
- Rail labels 20px medium. EXACT
- Card titles 14/20 w800–900. STRONG

## 7. Radii & shadows

r12 cards/buttons/icons · r16 rail/mobile-menu · r18 banner · r999 pills · r24 expanded ask bar.
Shadows: `e1 0 1px 2px #1018280f`, `e2 0 4px 12px #10182814`, card `0 5px 18px #1e40640d`, header `0 10px 28px #1e505a14`, rail `0 12px 32px #1018281f`, premium `0 24px 58px #271e5b21` / sm `0 18px 42px #271e5b1f`, tool-tint `#1e325012`, drawer `−16px 0 48px #0f172a29, −4px 0 16px #0f172a14`. All EXACT.

## 8. Spacing constants

12 (rail gutter, card gaps) · 16 (grid gaps, content py) · 24 (section gap-6, px-6 desktop) · component dims: stat 290×126, quick 232×89, tool 596×126, recent row 60, ask 64, banner py-2.5. EXACT.
Do not import a 4/8 grid wholesale — TeachPad's observable rhythm is 12/16/24 with these fixed component sizes.

## 9. Motion

- Micro interactions: `--duration-micro` .2s + `--ease-premium` `cubic-bezier(.16,1,.3,1)`.
- Hover lift: −6px lg / −4px sm / −2px active with premium shadows above.
- Rail: .56s `cubic-bezier(.22,1,.36,1)`; labels .38s/.26s staggered.
- Greeting: 700ms reveal (linear WAAPI observed; class ease `.16,1,.3,1` 300ms on children).
- Aura: 4400ms infinite, 4 layers, −11s stagger.
- Theme thumb: .3s `(.22,1,.36,1)`.
- View transition name on composer. Reduced-motion: kill all decorative transitions/animations (list in kit §9). All EXACT.

## 10. Assets

Header/hero mascot: `elif-2.webp` (1024×1024), greeting icon `greeting-evening.webp` (128×128), logo `teachpad-logo.webp`, avatar set `animal-*.webp` (128×128), 3D section headers `*-3d-v1.webp` (1672×941), tool illustrations 384×288 set, Lottie `robot-working-blue.json`, pastel icon tiles (SVG). Treatment rule: **RECREATE or SUBSTITUTE** — never copy proprietary imagery into production (see ASSET-MAP for per-asset verdicts). Dimensions EXACT.

## 11. RTL differences (summary — full doc: TEACHPAD-RTL-RECONSTRUCTION.md)

- TeachPad captured product is LTR; its document-print surface supports RTL content (Urdu evidence) while shell stays LTR.
- Rebuild in RTL: rail anchors inline-start (right), label float offset mirrors to inline-end, arrow glyphs flip, text aligns right; numbers/Latin (math, "PDF", grades) stay LTR islands; step progression right→left; theme-toggle thumb travel mirrors.
- Do NOT mirror: logo lockup internal direction, media (photos/3D art), numeric digits policy (keep Western digits per our current convention), document numbering side per our assessment.css conventions.

## 12. Acceptance checklist for the rebuild task

1. Rail = floating centered pill 72px→280px with staggered label reveal; 48×48 rows; hover glow.
2. Header 64px glass with exact surface/border/shadow; avatar ring-4; theme switch 58×44.
3. Banner → greeting (mascot 80/96, h1 36/800) → ask bar 760×64 with aura → 4 stat cards 290×126 → recent rows 60px → quick access 232×89 desktop-only.
4. All colors/shadows/radii from §5–§7 verbatim; motion from §9; content max 1480.
5. RTL pass per §11; reduced-motion pass; 0 pageerrors; tests/build green.
