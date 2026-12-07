# UI/UX Audit — منصة المعلم (pre-redesign baseline)

**Scope:** read-only audit of `src/` on 2026-12-01. No code was modified.
**Files inspected:** `main.tsx` (routes/wizard/config/library), `features/Shell.tsx`, `Portal.tsx`, `BooksLibrary.tsx`, `Editor.tsx`, `components.tsx`, `style.css`, `shell.css`, `design-tokens.css`, `polish.css`, `premium.css`, `workspace-system.css`, `exam-builder.css`, `features/books-library.css`, `features/landing.css`, `document-engine/assessment.css`, `index.html`.

## Executive summary

The product logic, IA, and accessibility habits (aria-pressed, roles, logical properties, reduced-motion, safe-areas) are notably good for a prototype. The visual layer, however, is **three design generations stacked in one cascade**: (1) legacy `style.css` (Tahoma, rose/brown hues), (2) `shell.css` + `design-tokens.css` (Alexandria/BeIN, blue+green dual accent), (3) `workspace-system.css` (indigo workspace override with `!important` battles). The redesign's first job is consolidation, not decoration.

## 1. Visual inconsistency (highest severity)

- **Three accent systems coexist:** green `--action #117850`, brand blue `#2559bc`, workspace indigo `#4054a4`. Legacy rose survives in `.selected` (`#f5e9ed/#9d6274/#65253a`) in `style.css`, overridden by mint `.selected !important` in `shell.css`, overridden again by indigo `.selected !important` in `workspace-system.css`.
- **Two hues inside one control:** exam-type radio has a *blue* ring (`border: 2px solid var(--blue)`) with a *green* dot (`background: var(--action)`) — `exam-builder.css:44-69`.
- **Three focus styles:** `3px #aa8044` (gold-brown, style.css), `2px var(--blue)` (shell/polish), `2px var(--workspace-accent)` (workspace-system).
- **Radius chaos:** 5, 7, 8, 9, 10, 11, 12, 13, 15, 16, 18, 22, 25px all in use.
- **Two font stacks:** workspace = Alexandria, global root = Tahoma/Arial, documents = BeIN; landing yet another mix.
- Icon chip styles: flat wash chips, `dimensional-tile` pseudo-3D tiles, `pair-symbol`, `catalog-icon` — four related-but-different icon treatments.

## 2. Hierarchy problems

- Home page gives ~50% of the first viewport to the tilted `ProductShowcase` artwork; the teacher's actual next action (continue lesson / create) is below it.
- `.trial-banner` (amber gradient strip) renders on *every* page including editor, competing with real content; it's a status, not a section.
- Section heading style varies: `section-heading`, `portal-heading`, `tool-heading`, `editor-heading`, `shelf-heading` — five heading patterns with different icon/symbol treatments and margins.
- Card titles vs meta text weight steps are inconsistent (some cards 600, others 700; meta 10–12px).

## 3. Typography problems

- Primary face is Tahoma at root (`style.css:3`) with Alexandria only inside `.workspace` — the app's most-used font is a legacy bitmap-era face.
- `BeIN` (display font) used as `--font-arabic` and for formal 11pt documents — wrong register for long-form/print body.
- Synthesized weights `650`, `750` (`polish.css`) instead of real 600/700.
- `letter-spacing: -0.5px` on h1 and `letter-spacing: 8px` on art paper — Arabic script must not be letter-spaced.
- **Sub-floor text sizes:** nav labels 10px, `resource-open small` 10–11px, mobile `demo-badge` 9px, `page-footnote` 9–10px, mobile catalog small 10px.
- Line-height 1.8 root (loose) vs 1.65 workspace vs 1.25–1.35 headings — no consistent scale.
- **Digit inconsistency:** `arabicDigits()` in totals (`٦٥`) vs raw Latin `{config.target}`, `{questionCount}` in the exam summary grid (main.tsx:1492–1508).

## 4. Spacing problems

- Legacy magic numbers: 9, 13, 15, 22, 27, 35, 44, 65px paddings/margins in `style.css` (later files use tokens — inconsistent adoption).
- `panel` padding mutated 27px → 20px → `--space-6` across three files; final computed value depends on load order.
- Vertical rhythm: `margin: 44px` topbar (style.css) vs `9px` (shell.css) vs token-based (polish.css) — page top spacing is unpredictable.
- Card min-heights (`task-card: 245px` legacy vs 160px vs auto) leave oversized empty cards.

## 5. RTL problems

- Good: logical properties used broadly, nav on inline-start, `‹` breadcrumb separators, `bdi` for math.
- Physical properties remain in artwork/positions: `.art-paper`, `.product-showcase .float-*` insets use physical values (acceptable for art, must not spread to functional UI).
- `BookCover` spine highlight `inset -4px 0` assumes spine on the right — correct for RTL books, document it as intentional.
- Pagination in the reader is textual (`الصفحة السابقة/التالية`) — fine, but number input sits between buttons without mirrored order check.
- Stepper `direction: ltr` puts − on the visual left; Arabic convention prefers − at inline-start (right).
- Mixed digits across summary surfaces (see §3) is also an RTL reading problem (٣٥ vs 35 within one panel).

## 6. Interaction inconsistencies

- Selection idiom drift: `.choices` chips, `aria-pressed` buttons, `.tabs`, segmented `.recent-filters`, radio-cards, theme `.choices` with hardcoded `"✓ "` text glyph vs `Icon name="check"` — three check idioms.
- Hover semantics differ: some cards tint background, others lift with shadow, catalog tiles rise `-2px` + shadow, list rows wash — no unified elevation-on-hover rule.
- Buttons: `min-height: 44px` global (style.css) vs 40/38/36/34 in newer files; print CTA uses blue-wash fill while primary uses green.
- `disabled` opacity ranges .45–.68 across files.
- Modal close-label copy varies ("العودة إلى عملي" default vs "إغلاق" vs "إلغاء") without a rule.

## 7. Accessibility issues

- Focus ring inconsistency (§1) plus `outline-offset` 3px/2px mix.
- 10px nav/footnote text below WCAG-critical legibility comfort zone for middle-aged teachers (core audience).
- `demo-badge`/`exam-type-badge` 9–11px with muted color — contrast borderline at small sizes.
- `light-dark()` requires Chrome 123+/Safari 17.5+/FF 120+ — no static fallback; older browsers fall to UA defaults. Needs a light-theme fallback block.
- Good existing behaviors to keep: `aria-pressed`/`aria-current`, `role="status"` save indicator, Escape-closable `<details>` menus, focus return after modal, `prefers-reduced-motion` global kill, safe-area insets.

## 8. Unnecessary whitespace / density

- Home hero band + showcase ≈ 500px before quick access; productivity app needs the fold to contain continue + shortcuts + recent.
- Wizard pages cap at 920px but panels inside use 20–27px padding + 22px margins → long scroll on the config step.
- Empty states inherit unbounded padding (`50px` legacy).
- Books shelf heading min-height up to 142px with decorative illustration — heavy for a navigation header.

## 9. Information architecture

- IA itself is sound (home / books / tools / recent / saved / settings). No restructuring needed.
- Naming drift: "أدوات المعلم" vs "أدوات الإنشاء", "الكتب" vs "كتبي" vs "المناهج" for the same destination depending on mode — pick one label per destination per mode.
- The trial allowance appears twice (sidebar `rail-allowance` legacy + top `trial-banner`) — consolidate to one persistent, one contextual.
- Exam creation path is split: exam-type picker lives inside config (step 2) while the monthly-exam entry card exists on tools page — acceptable, but the picker's "قريبًا" disabled cards need clearer affordance.

## 10. Components to standardize (build-once list)

1. Button (primary/secondary/tertiary/danger/quiet-danger/disabled + sizes sm/md/lg)
2. Icon chip / tool tile (flat; retire dimensional-tile outside showcase)
3. Card set (standard/selectable/summary-strip/warning/empty)
4. Segmented control + filter chip row
5. Form controls (input/select/stepper/checkbox/radio/radio-card/textarea) with label+helper+error anatomy
6. List row (resource-row) + table rules
7. Page header (title + optional icon + description + trailing actions) — replaces 5 heading variants
8. Breadcrumb
9. Banner (trial/notice/warning/error) with single-slot placement rule
10. Modal + popover menu (one radius, one shadow, one close idiom)
11. Toast
12. Progress: linear bar + stage list (generation), thin bar (wizard step, trial)
13. Skeleton row
14. Book cover object style
15. Document paper shell (preview frame — separate context rules)

## Priority ranking for the fix sequence

P0: unify accents/focus/radius/typography tokens (single source) → P1: type scale + size floor + digit convention → P2: component standardization (buttons/inputs/cards/headings) → P3: density + navigation shell → P4: page-specific polish + showcase containment → P5: print document typography (Naskh) — separate context, no SaaS leakage.
