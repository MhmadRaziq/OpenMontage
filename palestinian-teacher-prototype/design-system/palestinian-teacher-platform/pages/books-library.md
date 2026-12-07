# Page override — كتبي (Books library & reader)

Inherits MASTER.md everywhere except the deviations below.

## Context hue
كتبي is the sanctioned home of the **secondary indigo** (`--color-secondary` family): shelf headings, unit chips, reader accents use indigo; all *buttons* remain primary green (a "ابدأ الإنشاء" action is green even on indigo surfaces). The `--shelf-*` aliases map to secondary tokens.

## Shelf heading
- Replace the decorative folio illustration with an optional small object cluster ≤ 88px height; hide below 900px.
- Heading: book title 22/700 (`--type-display` may compress to 22 here — the longest Arabic titles wrap), meta line 13px muted.
- Breadcrumb above the heading follows MASTER §10.8.

## Book grid
- Grid 5 / 4 / 2 columns (≥1280 / 1100 / 650) with `--space-4` gap; cards = standard card + cover object + caption (title 14/600, meta 12px, period pill 11/600 indigo wash).
- Placeholder shimmer = surface-subtle block, 195px min-height mobile.

## Unit/lesson browser
- Unit accordion row: 56px min-height, unit-number chip 32px (indigo wash), chevron trailing pointing down; open state = surface-subtle header.
- Lesson rows 44px: lesson-number (LTR tabular, 2-digit) + title + grounding pill ("متاح للإنشاء" primary wash / "قيد التجهيز" muted pill) + trailing create arrow.
- Create actions: the established 3-button pattern (ورقة عمل primary / اختبار secondary / تحضير secondary) inside the summary-strip source panel.

## Reader
- Toolbar: standard controls 36px compact; page input `dir="ltr"` 72px wide; counter `٣ / ١٢٤` Arabic-Indic outside the input; zoom −/ﬁت buttons mirror RTL (− at inline-start).
- Document canvas stays neutral `#f1f5fa` ground with no cards around page images.
