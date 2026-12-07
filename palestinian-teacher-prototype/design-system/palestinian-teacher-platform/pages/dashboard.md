# Page override — الرئيسية (Dashboard / Home)

Inherits MASTER.md everywhere except the deviations below.

## Purpose shift
Home is a **work desk, not a landing page**. Every module must be something a teacher acts on.

## Layout
1. Greeting row: `مرحباً {اسم}` at `--type-title` 18/600 + one-line lead 14px muted. (Current inverted hierarchy — 15px h1 under a 34px lead — is corrected: name is the title, question is the lead.)
2. **Continue card** (summary-strip): inline-start accent, lesson label 16/600, path 12px muted, primary action. If no lesson picked → "اختر درسك الأول" copy with primary CTA.
3. **الوصول السريع**: exactly 4 flat tool cards (`catalog-card` standard, 82px min-height, flat icon chips — no dimensional tiles in this row). "تخصيص" stays a tertiary button in the section header.
4. **موادي التدريسية**: compact pair chips (56px rows, icon chip + label + trailing arrow).
5. **آخر أعمالك**: 3 rows max + "عرض الكل" tertiary.

## Showcase art rules
The `ProductShowcase` mockup may survive **only** as a compact visual (≤ 200px height) beside the greeting, contained in the hero band (`--radius-surface`, wash gradient). It must never push quick access below ~640px viewport height. On ≤ 1100px it hides (current behavior kept).

## Density
Section rhythm `--space-6` (24px) between modules; no module exceeds one viewport-third. Trial status lives in the sidebar (MASTER §12) — no amber banner on home.
