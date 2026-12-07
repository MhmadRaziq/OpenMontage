# Master Design System — منصة المعلم (Palestinian Teacher Platform)

> **LOGIC:** When building a specific page, first check `design-system/palestinian-teacher-platform/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.
> Tokens: `design-system/palestinian-teacher-platform/tokens.css` (reference copy — adoption happens in `src/design-tokens.css` later).

---

**Project:** Palestinian Teacher Platform (منصة المعلم)
**Audience:** Palestinian teachers, grades 1–12, daily productivity use, Arabic-first, RTL
**Stack:** React + Vite + TypeScript, desktop-first, responsive
**Generated:** 2026-12-01 · **Dials:** Variance 3/10 (centered/minimal) · Motion 3/10 (subtle) · Density 7/10 (standard-compact)
**Style basis (ui-ux-pro-max):** Minimalism & Swiss Style (`minimalism-and-swiss-style`) — enterprise dashboards, SaaS platforms, professional tools — combined with the `Arabic Elegant` RTL typography profile and an education-SaaS calm palette. The dataset's consumer "Educational App → Claymorphism" match was rejected: it targets children's apps, not professional teacher tooling.

**Design personality:** trustworthy, modern, calm, premium, educational. One quiet idea executed consistently — not decoration.

---

## 0. Prime directives

1. **One accent that acts.** Green is the only interactive/brand accent (buttons, links, active states, focus, progress). Indigo is a *contextual surface hue* for كتبي/library browsing only — never a button or link color. Amber is status-only (trial, warnings). Never mix two hues inside one control.
2. **Arabic is the default typography problem.** Every size, weight, and line-height decision is made for Arabic script first. No letter-spacing on Arabic. Line-height ≥ 1.6 for body text.
3. **Productivity density.** Medium/compact rhythm. Controls 40px, list rows ~60px, card padding 16–20px. No marketing-scale whitespace inside the workspace.
4. **Two design contexts, never mixed.** App = modern educational SaaS. Printed worksheet/exam = formal Palestinian school document (`pages/print-documents.md`). SaaS cards, radii, shadows, and wash colors must never appear inside `.assessment-document` / `.print-document`.
5. **Calm surfaces.** Subtle elevation only. No glassmorphism, no purple gradients, no decorative blobs in functional pages, no full-screen blur overlays. `backdrop-filter` allowed only on the sticky action bar and generation overlay, at ≤ 8px.
6. **Legibility floor.** Minimum text size 12px anywhere in the app UI (11px only inside pill badges). The current 9–10px footers/labels are below the floor and must be raised during implementation.

---

## 1. Color system

Anchored on the product's existing deep green (Palestinian identity, already the action color) with indigo demoted to a scoped secondary. Full token values in `tokens.css`.

### 1.1 Light mode (primary)

| Role | Token | Value | Notes |
|------|-------|-------|-------|
| Primary / brand / action | `--color-primary` | `#0F714B` | Buttons, links, active nav, selected states, progress. White text on it ≈ 5.9:1 ✓ AA |
| Primary hover | `--color-primary-hover` | `#0B5C3D` | Darker, never lighter |
| Primary active/pressed | `--color-primary-active` | `#094E33` | |
| Primary wash | `--color-primary-wash` | `#EAF5F0` | Selected backgrounds, notices |
| Primary edge | `--color-primary-edge` | `#9CCDB8` | Selected borders |
| On-primary text | `--color-on-primary` | `#FFFFFF` | |
| Primary text on wash | `--color-primary-text` | `#0B6241` | ≈ 6.1:1 on wash ✓ |
| Secondary (كتبي context) | `--color-secondary` | `#3F55A8` | Library browsing surfaces, info notices only |
| Secondary wash / edge / text | | `#EDF0FA` / `#B9C4E8` / `#34497F` | |
| Background (canvas) | `--color-canvas` | `#F5F7FA` | Page background |
| Surface | `--color-surface` | `#FFFFFF` | Cards, panels, rails |
| Surface subtle (layer) | `--color-surface-subtle` | `#F0F3F8` | Nested zones, table headers, segmented track |
| Success | `--color-success` | `#0F714B` (primary family) | One green for brand + success — deliberate |
| Success wash | `--color-success-wash` | `#EAF5F0` | |
| Warning text | `--color-warning` | `#8A5A0B` | ≈ 5.4:1 on wash ✓ |
| Warning wash | `--color-warning-wash` | `#FBF3DF` | Trial banner, mark-mismatch |
| Danger | `--color-danger` | `#B3364B` | ≈ 5.9:1 on white ✓ |
| Danger wash / edge | | `#FBEEF0` / `#E8B7BF` | |
| Border | `--color-border` | `#E3E9F1` | Default hairlines |
| Border strong (inputs) | `--color-border-strong` | `#C9D3E0` | Form controls |
| Text primary | `--color-text-primary` | `#16233A` | Headings, values |
| Text secondary | `--color-text-secondary` | `#3E5069` | Body copy, labels |
| Text muted | `--color-text-muted` | `#5C6E87` | Helper/meta ≥ 5:1 on white ✓ |
| Text disabled | `--color-text-disabled` | `#93A1B5` | Disabled only |
| Focus ring | `--color-focus` | `#0F714B` | 2px outline + 2px offset, always visible |

### 1.2 Dark mode

Ship dark mode as a *first-class mirror*, not an afterthought: canvas `#101826`, surface `#182335`, subtle `#202E44`, text `#EAF0F9` / `#C6D2E2` / `#9DAEC5`, border `#2E3D55` / strong `#44546E`, primary `#4CC08D` (≥ 7:1 on surface), primary wash `#17352A`, secondary `#9FB0EC` / wash `#232F52`, warning `#EFC97E` / wash `#33291A`, danger `#FFA9B8` / wash `#3A2229`. Verify every pair independently — do not assume light values work.

### 1.3 Rules

- Body text is never pure black on white in the app (use `--color-text-secondary`); print documents *are* near-black (`#111`) — see page override.
- Color is never the only signal: pair success/warning/danger with an icon + text label.
- Washes (`*-wash`) are backgrounds only, never text colors.
- Legacy rose (`#65253a`, `#9d6274`), gold-brown focus (`#aa8044`), and the triple `.selected` definitions (rose → mint → indigo `!important`) are retired by this system.

## 2. Typography

### 2.1 Families

| Context | Family | Fallback chain |
|---------|--------|----------------|
| App UI (all screens) | **Alexandria** (variable 400–700, already self-hosted) | `"Noto Sans Arabic", Tahoma, sans-serif` |
| Latin islands (brand names, "PDF", math) | Same Alexandria Latin subset | — |
| Printed formal documents | **Noto Naskh Arabic** (or Amiri) | `"Noto Sans Arabic", Tahoma` |

Rationale: Alexandria is a modern geometric-humanist Arabic sans with a full Latin subset — premium, screen-optimized, and already bundled. The dataset's `Arabic Elegant` pairing (Noto Naskh + Noto Sans Arabic) is adopted for the *document* context: Naskh is the traditional register of formal Palestinian school paperwork. **BeIN is a display face and is retired from body/document text** (it may remain only in the logo mark if desired).

### 2.2 Scale (desktop; mobile h1 −3px)

| Role | Token | Size / line-height | Weight | Usage |
|------|-------|--------------------|--------|-------|
| Page title | `--type-display` | 26px / 1.35 | 700 | One per page (h1). Wizard pages, page headers |
| Section title | `--type-title` | 18px / 1.4 | 600 | h2 — panels, sections |
| Card title | `--type-card` | 16px / 1.45 | 600 | h3, card headings, list titles |
| Body | `--type-body` | 14px / 1.7 | 400 | Default. Reading-heavy views may use 15px/1.75 (`--type-reading`) |
| Label | `--type-label` | 13px / 1.4 | 500 | Form labels, nav labels, button text 14/600 |
| Helper / meta | `--type-meta` | 12px / 1.5 | 400 | Helper text, timestamps, counts. **Absolute floor for app UI** |
| Badge | `--type-micro` | 11px / 1.2 | 600 | Pills/badges only |
| Numeric metric | `--type-metric` | 26px / 1.2 | 700 | The totals display (`العلامات`, price), `font-variant-numeric: tabular-nums` |

### 2.3 Rules

- **Never letter-space Arabic script.** Remove `letter-spacing: -0.5px` from h1 and `letter-spacing: 8px` decorations.
- Use only weights 400/500/600/700 (the app currently synthesizes 650/750 — stop).
- Digits: Arabic-Indic (٢١٤) inside Arabic prose via the existing `arabicDigits()` helper; Latin digits inside inputs, IDs, page counters, and math expressions. One convention per surface — the current mix (Arabic digits in `.total`, Latin in the exam summary grid) must converge on: **prose → Arabic-Indic, data entry → Latin.**
- Latin fragments inside RTL text are wrapped in `<bdi dir="ltr">` (the app already does this for math — extend to all Latin tokens: PDF, ₪ amounts, model names).
- Headings: margin rhythm 4px after title → 8px to content; no orphan headings (keep heading bound to first content line via `text-wrap: balance` on titles).

## 3. Spacing scale (density 7/10)

4px base grid. The legacy randoms (9, 13, 15, 22, 27, 35, 44px) map onto the scale.

| Token | Value | Usage |
|-------|-------|-------|
| `--space-1` | 4px | Icon↔label, chip gaps |
| `--space-2` | 8px | Inline gaps, compact list padding |
| `--space-3` | 12px | Control↔control, card inner gaps |
| `--space-4` | 16px | Card padding, grid gap default |
| `--space-5` | 20px | Panel padding, row padding-inline |
| `--space-6` | 24px | Between cards/sections |
| `--space-7` | 32px | Page-level section rhythm |
| `--space-8` | 40px | Page top/bottom padding |
| `--space-9` | 48px | Hero band vertical (home/tools only) |

Component targets: control height **40px** (34px compact, 48px primary hero CTA; 44px minimum inside `max-width: 850px` touch contexts); list row **~60px** (min 56, max 68); card padding 16–20px; panel padding 20px; page gutter `clamp(24px, 4vw, 56px)`; content max-width **1240px** (workspace), wizard content **960px**.

## 4. Radius scale (restrained — 3 steps + pill)

| Token | Value | Applies to |
|-------|-------|-----------|
| `--radius-control` | 8px | Buttons, inputs, selects, steppers, small chips-as-buttons |
| `--radius-card` | 12px | Cards, panels, popovers, resource list containers |
| `--radius-surface` | 16px | Page-level bands (hero/feature), dialogs |
| `--radius-pill` | 999px | Badges, avatars, segmented track |

Nothing between 13–18px, no 25px chips. Book covers keep the asymmetric spine treatment (`4px 9px 9px 4px`) as an intentional object style.

## 5. Elevation (subtle, tinted, capped at 3 levels)

| Token | Value | Usage |
|-------|-------|-------|
| `--shadow-1` | `0 1px 2px #14243d0a` | Resting cards (optional — border alone is acceptable) |
| `--shadow-2` | `0 4px 16px #14243d14` | Hover lift, popovers, sticky bar |
| `--shadow-3` | `0 16px 40px #14243d24` | Dialogs, command menus |

Rules: shadows are cool slate-tinted (current tint `#172e50xx` is correct — keep the hue, cap the blur). No hover shadow without a border-color change. `translateY(-1px)` max on hover. The print `.paper` sheet keeps its own soft ground shadow in preview; printed output has none.

## 6. Inputs

All controls: height 40px, radius 8, 1px `--color-border-strong`, surface background, text `--color-text-primary`, `::placeholder` = muted.

- **Label pattern:** label above (13px/500 secondary) → control → helper below (12px muted). Never placeholder-only.
- **Focus:** `outline: 2px solid var(--color-focus); outline-offset: 2px` + border shifts to primary. One focus style app-wide (retire the three current variants).
- **Text input:** as above; numeric entry keeps digits LTR (`unicode-bidi: plaintext`), labels RTL.
- **Select:** native select, custom chevron at inline-end (points down; opens native list). Min-width 0, full-width in forms.
- **Number stepper:** 3-zone control `[−][value][+]` — value cell digits LTR, centered, tabular; **buttons mirrored for RTL: − sits at inline-start (right), + at inline-end (left)**; buttons 36×40 with wash hover; disable at range bounds (current behavior kept).
- **Checkbox / radio:** 18px, `accent-color: primary`, placed at **inline-start (right)** before its label; label 14px secondary; the whole `<label class="check">` is the hit area (≥ 40px min-height in lists).
- **Segmented control** (filters, view switcher, theme picker): track = surface-subtle, radius pill-ish 10px, padding 3px; active segment = surface + `--shadow-1` + text primary 600; inactive text muted; min segment height 34px. Replaces ad-hoc `.choices` for *mutually exclusive* choices; `.choices` chip buttons remain for multi-facet filter rows.
- **Radio-card** (exam type picker): whole card is the label; radio dot leads at inline-start; selected = primary wash + 1.5px inset primary edge; "قريبًا" state = dashed border + muted + disabled input.
- **Textarea:** min-height 96px, line-height 1.7, resize vertical.

## 7. Buttons

Base: height 40px (compact 34, hero 48), padding-inline 18px, radius 8, font 14px/600, icon 18px leading inline-start, gap 8px. Transitions 150ms on background/border/color only — **no layout-shifting hover**.

| Variant | Look | Usage |
|---------|------|-------|
| Primary | `--color-primary` bg, white text, no border | One per view — the main action (إنشاء، التالي) |
| Secondary | Surface bg, 1px `--color-border-strong`, text primary; hover = wash bg + primary-ish border | All ordinary actions |
| Tertiary (text-button) | Transparent, text primary, 600, no border; hover = wash pill | Inline links-as-actions (عرض الكل، تخصيص) |
| Danger | `--color-danger` bg, white text; quiet variant = text danger on danger wash | Destructive only (delete question, sign out) |
| Disabled | opacity .55, `cursor: not-allowed`, no hover effects, helper explains why when non-obvious | |

Rules: primary buttons never sit beside each other; back/tertiary actions sit at the opposite edge; busy state replaces label with `جارٍ الإنشاء…` and disables (current behavior kept); icon-only buttons are 40×40 with `aria-label`.

## 8. Cards

| Kind | Spec |
|------|------|
| Standard | Surface, 1px border, radius 12, padding 16–20. Hover (if clickable): border tints toward its hue + `--shadow-2` + translateY(-1px) |
| Selectable | Standard + `aria-pressed`; selected = hue wash bg + `inset 0 0 0 1.5px <hue>` edge + check icon at inline-start. Keyboard reachable, focus ring standard |
| Summary | Standard + 3px `border-inline-start` in its semantic hue (this is the established "context strip" pattern — keep it for continue-card, source-note, exam summary) |
| Warning | Warning wash, `border-inline-start: 3px solid warning`, warning icon, 600 title 14px, body 13px |
| Empty state | Centered, max-height ~220px: 48px glyph chip (wash bg, hue icon) → title 15px/600 → one helper line 13px muted → **one** action. Never a giant blank canvas |

Icon chips (the tile system): 40px square, radius 12 (10 in dense rows), hue wash bg + hue icon, one hue per card, stroke width 1.75, single icon family (Phosphor via the existing `icons.tsx` — no emojis). The tilted `dimensional-tile` artwork is **showcase-only** (home hero art, loading visual); functional cards use flat chips.

## 9. Feedback

| State | Spec |
|-------|------|
| Success | Toast, bottom inline-end, surface bg + border + `--shadow-3`, check icon in primary, 13px text, auto-dismiss ~2.6s (current). Never blocks content |
| Warning | Inline banner (warning card spec) with explicit remedy button. Mark-total mismatch keeps its `role="alert"` |
| Validation error | Field-level: danger border + 12px danger helper with icon under the field. Form-level: error summary with `role="alert"` + focus moved to it. Errors persist until fixed — no toast-only errors |
| Loading (page/section) | Skeleton rows in surface-subtle (60px rows matching real rows). Spinners only for button-busy states |
| Generation progress | Dedicated card (no full-screen blur): tool mark 56px, **linear progress bar filling right→left**, the 4 existing stage labels ("نقرأ محتوى الدرس…" → "نرتب المستند للطباعة…") as an active-stage list with checkmarks for done stages, ETA-agnostic helper "لحظات وتصبح جاهزة للتعديل". Progress bar is the honesty device; dots retire |
| Save status | Topbar `role="status"` text (current) — 12px muted; error variant in danger |

## 10. RTL rules (binding)

Direction is `rtl` at `<html>`; all layout uses logical properties (`inline-start/end`, never left/right). Physical `left/right` values anywhere are defects.

1. **Icon placement:** leading icons (meaning, category) sit at inline-start **before** text; trailing icons (direction: arrows, carets, external) sit at inline-end.
2. **Chevron/arrow direction:** "forward / next / continue" arrows point **left** (`←`) in RTL; "back" points right. Accordion/disclosure chevrons point down (open: up). Breadcrumb separators point left (`‹` or chevron icon) — deeper levels sit further left. The book-card caret flip on expand is correct — keep.
3. **Numeric inputs:** digits render LTR and tabular inside the field; the field label stays RTL. Steppers mirror per §6. Page-number inputs in the reader keep `dir="ltr"`.
4. **Mixed Arabic/English:** Latin words, model/brand names, and math are isolated with `<bdi dir="ltr">` (or `unicode-bidi: isolate`). Math blocks are LTR containers, right-aligned visually (`text-align: right` on the LTR block — current `.math` pattern, keep). Currency: `15 ₪` reads with the currency at inline-end.
5. **Tables/lists:** columns order right→left; the row's primary action/link sits at inline-start (right); metadata trails inline-end; date/time cells LTR tabular. Row hover = subtle wash. The resource-row anatomy (icon → title/meta → date → star → menu) already reads correctly — standardize its paddings only.
6. **Form alignment:** labels and text start-aligned (visually right); radio/checkbox at inline-start; helper/error text under the control, start-aligned; two-column forms stack below 900px.
7. **Breadcrumbs:** start-aligned at top of content, 12px muted, `‹` separators, current page in text-secondary (not a link), truncation from the *start* (oldest levels collapse first: `… / الوحدة / الدرس`).
8. **Pagination / pager:** controls mirrored — "السابق" button at inline-start edge... precisely: the *next* action sits at the inline-end (left) side pointing left; "الصفحة السابقة / التالية" labels stay textual (current reader toolbar is fine); page counter `٣ / ١٢` in Arabic-Indic with LTR-isolated digits allowed in the input.
9. **Sidebar:** lives at **inline-start (visual right)** — correct for RTL and kept. Collapses: labeled sidebar (desktop) → icon rail ≤1200px → bottom bar ≤850px. Focus order follows DOM = visual order (current `inset-inline-start` DOM position is correct).
10. **Progress/wizard:** progress bars fill from the right; step counters use Arabic-Indic (١ من ٢); wizard back button at inline-start edge pointing right.
11. **Bidirectional mirrors:** popovers open toward inline-end; toasts bottom inline-end; `transform: rotate(-9deg)` artwork tilts mirror in dark mode is unnecessary — artwork tilt direction is free, but *functional* transforms (caret rotate, progress) must be logical, not physical.

## 11. Density

Productivity-first: the workspace shows a teacher's context (current lesson, recent artifacts) without scrolling on a 1440×900 laptop. Concretely: home shows greeting (1 line) + continue card + 4 shortcuts + recent 3 — no showcase below the fold; config page keeps two-column layout with sticky summary; saved/list rows at 60px. Marketing-scale spacing (64px+ gaps, min-height 245px cards) exists only on the public landing page, which is out of this system's scope.

## 12. Navigation (evaluation + recommendation)

**The right-side position is correct** (inline-start in RTL) — keep it. Problems with the current 72px icon rail: 10px labels under 40px glyphs (Arabic words like "آخر الأعمال" wrap/clip), weak active state (glyph tint only), duplicated brand (rail brand + topbar wordmark), and a floating trial card mid-rail.

Recommendation (no IA change — same destinations):
- **≥1200px:** labeled sidebar, 232px, surface bg, 1px inline-end border. Rows: 40px, icon 20px leading + label 13px/500; active = primary wash + 3px `border-inline-start` primary + label 600; hover = subtle wash. Sections: (الرئيسية / كتبي / الأدوات / آخر الأعمال / المحفوظات) … (الإعدادات) pinned at bottom with the **trial/allowance card above it** (moves out of the page top — removes a banner from every page).
- **851–1200px:** current icon rail (72px) but labels raised to 11px and active state = wash pill behind glyph+label.
- **≤850px:** bottom bar as-is (5 targets max, 44px+ targets, safe-area padding kept).
- Topbar keeps: wordmark (single brand instance), demo badge, save status, theme toggle, profile menu.

## 13. Page-specific directions

Full rules live in `pages/`. Summary:

- **dashboard (الرئيسية):** functional-first hero — greeting + continue/quick-create; showcase art shrinks to a compact side visual; quick access = 4 flat tool cards; recent 3 rows; pair chips. → `pages/dashboard.md`
- **كتبي:** the library's indigo context hue is sanctioned here; shelf heading loses the illustration box on narrow widths; grid 5→2 columns; reader toolbar standard controls. → `pages/books-library.md`
- **book/unit/lesson browser:** accordion units with unit-number chips, lesson rows 44px, grounding badge (متاح للإنشاء) as a pill; create actions use the 3-button pattern.
- **create worksheet / exam (wizard):** ≤960px column, step indicator (١ من ٢ + progress), sticky action bar carries the cost notice; exam adds radio-cards + coverage checkboxes + live total with honest progress. → `pages/creation-wizard.md`
- **generated artifact editor:** document chrome (versions tabs) + paper preview; the paper is a *document*, not a card; actions grouped right (نسخ/حفظ/طباعة) with print as primary-in-context.
- **saved artifacts:** filter chips + search + count; rows standard; empty states per §8.
- **settings:** form sections with section titles, theme segmented control, danger zone quiet variant.
- **print documents:** separate context. → `pages/print-documents.md`

## 14. Motion

Subtle only (dial 3/10): 150ms control states, 220ms panel/enter transitions, `cubic-bezier(0.2, 0, 0, 1)`. Allowed: hover tints, stage-label fade, toast slide-up 8px, progress fill. Not allowed: scroll-reveal inside the workspace, parallax, layout-shifting hovers, animated gradients. `prefers-reduced-motion` kills all non-essential motion (already global — keep).

## 15. Accessibility requirements (from skill checklist, adapted to RTL web)

- Contrast ≥ 4.5:1 for all text incl. wash backgrounds; ≥ 3:1 for control boundaries and meaningful icons.
- Visible focus everywhere, `outline-offset` 2px, never `outline: none` without replacement.
- Decorative icons `aria-hidden="true"`; icon-only controls labeled (current star/menu patterns kept).
- Form fields: label + hint + error, `role="alert"` summaries; auth allows paste & password managers.
- Touch targets ≥ 44px on ≤ 850px; hit-area expansion for small icon buttons.
- Reduced-motion honored; no auto-playing media.
- Screen-reader focus order = visual order (RTL-correct DOM).
- `light-dark()` requires Chrome 123+/Safari 17.5+/Firefox 120+ — ship a light-theme static fallback block before the `light-dark()` overrides so older browsers get the light theme, never unstyled defaults.

## 16. Anti-patterns (do NOT use)

- ❌ Generic AI purple gradients, glassmorphism panels, decorative blobs in functional pages
- ❌ Oversized empty cards; marketing whitespace inside the workspace
- ❌ Two hues inside one control (e.g., blue radio ring + green dot)
- ❌ Excessive shadows / hover lifts > 1px; animated borders
- ❌ Huge radius (≥ 18px) on small controls
- ❌ Text < 12px; gray-on-gray low contrast; letter-spaced Arabic
- ❌ Bootstrap/admin-template look: default blue links everywhere, bordered everything, centered everything
- ❌ Emoji as structural icons; mixed icon families
- ❌ Placeholder-only inputs; toast-only errors; silent failures
- ❌ Physical `left/right` CSS in RTL layouts; untranslated Latin-only fonts for Arabic UI

## 17. Pre-delivery checklist (per page/component)

- [ ] Checked `pages/[page].md` first — overrides applied
- [ ] Single accent per control; hue roles respected (§0.1)
- [ ] Arabic line-heights ≥ 1.6 body; no letter-spacing on Arabic; digits convention per surface
- [ ] Logical properties only; chevrons/arrows point correctly for RTL
- [ ] Spacing/radius/shadow from the scales — no new magic numbers
- [ ] Focus visible; contrast verified in *both* themes
- [ ] Densities: controls 40px, rows ~60px, card padding 16–20
- [ ] Empty/loading/error states designed, not an afterthought
- [ ] Print context untouched by SaaS styling (`.assessment-document` rules only)
- [ ] Verified at 1440, 1200, 850, 600 widths + reduced motion
