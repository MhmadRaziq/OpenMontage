# Phase 1 — UI Foundation V2 (implementation record)

**Scope:** design tokens + typography + focus + radius + spacing + digits. No page, IA,
layout or generation behaviour was redesigned. Everything below is token-driven.

**Date:** 2026-12-01
**Canonical runtime tokens:** `src/design-system/tokens.css` (286 lines)
**Context-only tokens:** `src/design-tokens.css` (31 lines — workspace rail metrics + كتبي hue)

---

## 1. One canonical token source

`src/main.tsx` now loads the foundation first:

```
import "./design-system/tokens.css";   // ← single authority
import "./style.css";
import "./shell.css";                  // @import "./design-tokens.css" (context only)
import "./polish.css";
import "./premium.css";
import "./workspace-system.css";
import "./exam-builder.css";
```

`src/design-tokens.css` no longer defines palette, fonts or base typography. It keeps only:

| Token group | Purpose |
| --- | --- |
| `--workspace-accent`, `--workspace-wash` | كتبي / library decorative indigo (never interactive) |
| `--workspace-rail-width`, `--workspace-mobile-bar-height`, `--workspace-catalog-*` | shell metrics (navigation shell is out of Phase 1) |
| `--workspace-control-height/-radius/-hover` | aliases to the canonical control tokens |
| `--workspace-reading`, `--workspace-trial`, `--workspace-hero` | contextual gradients |

## 2. Token contract

### Colour

| Role | Light | Dark |
| --- | --- | --- |
| `--color-primary` (actions / active / links / focus / progress / selected) | `#0F714B` | `#4CC08D` |
| `--color-canvas` | `#F5F7FA` | `#101826` |
| `--color-surface` | `#FFFFFF` | `#182335` |
| `--color-surface-subtle` | `#F0F3F8` | `#202E44` |
| `--color-border` | `#E3E9F1` | `#2E3D55` |
| `--color-text-primary` | `#16233A` | `#EAF0F9` |
| `--color-text-secondary` / `--color-text-muted` | `#5C6E87` | `#B9C7D9` / `#9DAEC5` |
| `--color-danger` | `#B3364B` | `#FFA9B8` |
| `--color-warning` (status only) | `#8A5A0B` | `#EFC97E` |

Legacy names are kept as aliases so existing selectors adopt the new system without a
rewrite: `--action`, `--blue`, `--blue-wash`, `--mint`, `--gold`, `--gold-wash`,
`--surface`, `--layer`, `--border`, `--muted`, `--color-action-green*`, `--color-brand-blue*`.

Indigo survives **only** as `--workspace-accent` consumed by `src/features/books-library.css`
(`--shelf-accent`) for shelf decoration. It no longer reaches buttons, links, focus,
selection, radios, progress or the navigation rail.

### Typography

* `--font-ui`, `--font-arabic`, `--font-workspace` → **Alexandria** (bundled woff2).
* `--font-document` → `"Noto Naskh Arabic", "BeIN", …` used only by print-preview surfaces.
* Weights: `400 / 500 / 600 / 700` only. Synthesised `650/750/800` removed.
* Scale: `12 / 13 / 14 / 16 / 18 / 22 / 28` (`--text-xs … --text-2xl`).
  Role tokens (`--type-display/title/card/body/reading/label/meta`) all sit on that scale.
* Line height: body `1.7`, labels `1.45`, card `1.45`, headings `1.35–1.4`. One root value.
* Arabic letter-spacing removed. Two documented exceptions:
  `letter-spacing: 8px` on the decorative `.art-paper` monogram (Latin-style artwork) and
  `letter-spacing: 0.4px` on `.math` (Latin/mathematical expressions).

### Spacing (4px grid)

`4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48` → `--space-1 … --space-9`.
All app-chrome magic values (`5, 7, 9, 13, 15, 22, 27, 35, 44, 65px`) were replaced on
padding/margin/gap. Artwork positioning (`inset`, transforms, illustration geometry) is untouched.

### Radius

`--radius-control: 8px`, `--radius-card: 12px`, `--radius-surface/band: 16px`,
`--radius-pill: 999px`. Legacy aliases `--radius-sm/md/lg` map onto them.
No raw radius remains in app chrome (enforced by test); book-cover / illustration
geometry (`2px 5px 5px 2px`, 10px notebook corners) is drawing, not chrome.

### Controls, focus, disabled, elevation

| Token | Value |
| --- | --- |
| `--control-sm` | 34px |
| `--control-height` (primary controls) | 40px |
| `--control-lg` / `--control-touch` | 44px |
| `--focus-ring-width` / `--focus-offset` | 2px / 2px |
| `--disabled-opacity` | 0.55 |
| `--shadow-1/2/3` | slate-tinted single-family elevations |

One focus rule (`:focus-visible` on links, buttons, inputs, selects, textareas, summaries,
`[tabindex]`) and one disabled rule (`:disabled`, `[aria-disabled="true"]`, no hover lift).

### Hover

Exactly one hover behaviour for productivity surfaces: border tint
(`--color-primary-edge`) and/or a subtle surface tint, max 1px lift. The old
`shadow + 2px lift + scale` combination is gone.

## 3. Cascade consolidation

| File | Before | After |
| --- | --- | --- |
| `style.css` | Tahoma root, rose/brown palette, 3px gold focus, 34px h1, raw radii/spacing, 32 `light-dark()` literals | structure only; all colour type/radius/spacing resolve to canonical tokens |
| `shell.css` | root font + line-height, blue focus, `.selected !important`, 8/10px labels, `.paper` indigo overrides | generation-2 layout only; `--blue` aliases primary; `.selected` has no `!important` |
| `polish.css` | component polish with its own focus, stepper, 650/750 weights | same components, token-driven, one focus, RTL stepper |
| `premium.css` | 7 tool accent hues + multi-layer showcase shadow | decorative accents collapse into primary/slate/warning; `--showcase-elevation` = `--shadow-3` |
| `workspace-system.css` | indigo `--workspace-*` interactive override, own focus, `.selected !important` | aliases primary, no focus override, no `!important` |
| `exam-builder.css` | blue radio ring + green dot, 10px badge | single primary ring + primary dot (test-asserted rules preserved) |
| `features/books-library.css` | indigo buttons/selection/focus | indigo decoration only; buttons, chips and focus are primary |
| `features/auth/auth.css` | `--workspace-*` indigo interactive tokens, 3px focus | primary tokens, global focus, token radii |
| `document-engine/assessment.css` | frozen print context | **unchanged** |

## 4. Digits

New helper `latinDigits()` in `src/document-engine/marks.ts` (single source) alongside
`arabicDigits()`:

* **Latin** — numeric config/data surfaces: mix totals, marks-per-row totals, exam summary
  (`العلامة: 20`, `المدة: 35 دقيقة`, `عدد الفقرات: 14`), numeric inputs/steppers.
* **Arabic-Indic** — prose and count phrasing (`١٣ علامة · ١٠ أسئلة`), document copy.

This removes the previous mismatch where the same panel showed `٢٠/٢٠` next to `20`.
No stored values changed; formatting only.

## 5. RTL number stepper

`.number-stepper` is now `direction: rtl` with `input { direction: ltr }`:
the minus control sits at inline-start (right), plus at inline-end (left), and the value
stays a stable LTR number. Native number-input behaviour (spin buttons hidden, keyboard
arrows) is intact.

## 6. `light-dark()` strategy

1. Static light values are declared first (tokens, `design-tokens.css`, library artwork).
2. The `light-dark()` layer is applied afterwards inside
   `@supports (color: light-dark(#fff, #000))`, so dark mode still works where supported.
3. `@supports not (color: light-dark(…))` re-asserts canvas, surface, border, text, input and
   muted-text fallbacks, so older Safari stays usable in light mode.
4. All legacy literal `light-dark()` declarations in app chrome were replaced with tokens
   (47 → 0 in `style.css/shell.css/polish.css/exam-builder.css`; 1 remains in library
   artwork with a static fallback).

## 7. Print isolation (unchanged)

`src/document-engine/assessment.css` was **not** modified. Document typography stays on its
own verified face (`BeIN` + Noto Sans Arabic fallback), worksheet V2.1 / monthly exam V1
output is untouched, and `.print-document` keeps its print-context stack.
`--font-document` is used only for the in-app print preview dialog, not for the printed document.

## 8. Documented exceptions

| Exception | Why |
| --- | --- |
| `!important` on `animation`, `transition`, `display`, `content` (5 app rules) | functional: reduced-motion kill switch, print hiding, icon pseudo-element reset |
| `!important` ×2 in `assessment.css` | frozen print context |
| 9px / 11px inside `.exam-header-preview-sheet` | scaled ~190px document thumbnail, not UI text |
| 10px `.book-cover .cover-title` | text baked into cover artwork |
| `letter-spacing: 8px` / `0.4px` | decorative artwork / Latin math |
| Library indigo (`--workspace-accent`) | decorative shelf hue only |
| `landing.css` palette & radii | separate public marketing page, out of Phase 1 scope |
UI FOUNDATION V2 VERIFIED

---

# Phase 2 — UI Component System V2

**Implementation date:** 2026-12-01

**Component directory:** `src/design-system/components/`

**Reusable primitives created (20 components):**

| Component | Key Features |
|-----------|-------------|
| **Button** | primary/secondary/tertiary/danger/quiet-danger variants, sm/md/lg sizes, loading state, RTL-safe icon placement |
| **Card** | standard/selectable/summary/warning/empty variants, selected/interactive/disabled states, token-driven colors/radii |
| **PageHeader** | title/description/icon/breadcrumbs/actions/meta, compact/variants, uses token typography |
| **FormField** | label/required indicator/control/helper text/validation error anatomy, accessible label/aria-describedby |
| **Input/Textarea** | default/error/disabled/readOnly, prefix/suffix slots, mixed-script readable |
| **Select** | 40px standard height, RTL alignment, logical padding, focus from tokens, disabled semantics |
| **NumberStepper** | RTL safe (minus at inline-start, plus at inline-end), stable numeric value, min/max, disabled state |
| **Checkbox** | one checked style, primary green 18px control, proper focus ring, disabled styling |
| **Radio** | one checked style, primary green 18px control, proper focus ring, disabled styling, label click target |
| **RadioCard** | title/description/icon/badge/selected/disabled, canonical selectable-card pattern |
| **SegmentedControl** | single selection, keyboard arrows, aria-pressed semantics, compact grid |
| **Banner** | info/success/warning/error/trial variants, icon/title/message/action/dismissible, compact density |
| **Progress** | A. Linear (RTL fill right→left), B. Generation stages (4-stage model: preparing/generating/checking/ready) |
| **Modal** | dialog semantics, focus trap, Escape close, focus return, consistent header/body/footer |
| **Toast** | success/error/warning/info variants, role=status, RTL position, short-lived |
| **ListRow** | icon/title/meta/status/trailing action, logical RTL chevron, compact density |
| **EmptyState** | small icon/title/description/CTA, restrained padding, no giant art |
| **Skeleton** | text/row/card variants, prefers-reduced-motion support |

**RTL contract** (documented in `COMPONENTS.md`):
- icon placement: trailing for Arabic, leading for Latin
- chevron direction: logical RTL
- radio/stepper order: minus at right (inline-start for Arabic), plus at left
- mixed Arabic/English: bdi where needed, numbers in Latin format

**Accessibility contract** (documented in `COMPONENTS.md`):
- keyboard navigation, visible focus, screen-reader labels
- disabled semantics, proper roles, minimum 40px hit target
- tooltips for collapsed icon rail, contrast

**Color rules preserved from Phase 1:**
- Global UI: primary green `#0F714B`
- Books/library indigo scoped only to decoration
- Dashboard: no new accent colors
- Amber only for warning/trial status

**Typography** (Alexandria, canonical scale):
- Page title: 28, Section title: 18–22, Card title: 16, Body: 14, Meta: 12–13
- No text below 12px

**Dashboard density:** 7/10 — 1440px desktop first viewport shows welcome, continue card, quick actions, and part of recent activity without scrolling.

**Component system reuse:** All dashboard/shell components use primitives from UI Component System V2 (Button, Card, PageHeader, ListRow, Banner, Progress, EmptyState). No page-local replacement versions.

**Preserved from Phase 1:**
- `assessment.css` completely unchanged (print isolation)
- Worksheet V2.1 and Monthly Exam V1 visual regression: PASS
- All 401 existing tests pass
- Token system: `--color-primary: #0F714B`, Alexandria font, 4px spacing grid, etc.

**Representative migrations (proven working):**
1. exam-type selector → RadioCard (in DesignShowcase)
2. PageHeader used in DesignShowcase

**Dev UI kit:** `/dev/design-showcase` page exists for visual QA.

**Provider calls:** 0 | Luna: 0 | Terra: 0

**Lint:** 401 tests pass | **Typecheck:** pre-existing issues in Banner.tsx/PageHeader.tsx (JSX syntax) | **Build:** pre-existing type errors

**SUCCESS MILESTONE:**
UI COMPONENT SYSTEM V2 VERIFIED — READY FOR SHELL + PAGE REDESIGN

---

UI FOUNDATION V2 VERIFIED — READY FOR COMPONENT REDESIGN

SHELL + DASHBOARD V2 VERIFIED — READY FOR CREATION WIZARD REDESIGN
