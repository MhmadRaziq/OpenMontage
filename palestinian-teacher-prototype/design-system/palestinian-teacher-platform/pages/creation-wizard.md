# Page override — Creation wizard (اختيار الدرس → نوع المورد → تخصيص)

Inherits MASTER.md everywhere except the deviations below. Applies to worksheet, exam (monthly), and lesson-plan creation (`selector` / `task` / `config` pages).

## Frame
- Content column `--wizard-max` 960px, centered.
- **Step indicator** (replaces raw `<progress>`): "الخطوة ١ من ٢" 13/500 + thin 4px linear track filling right→left; completed steps show a check.
- Breadcrumb (grade › subject › semester › unit › lesson) directly under the step indicator, truncation per MASTER §10.8.
- Back action ("تغيير الدرس / تغيير نوع المورد") = tertiary with right-pointing back arrow at inline-start edge.

## Lesson selector (step 1)
- Five cascading sections with step-number chips (١–٥ Arabic-Indic, primary wash) + `--type-title` headings; choice chips = selectable cards (MASTER §8), selected = primary wash + inset edge + leading check.
- Search field follows the input anatomy; results as 60px rows; zero-result state per §8 (no giant empty card).

## Task picker (step 2a)
- Task cards: standard selectable, 160px min-height (not 245), icon chip 44px, title 16/600, one-line description 13px, trailing "تجهيز…" affordance 12/600 primary pointing left.
- Exam-type radio-cards per MASTER §6 (single hue: primary ring + primary dot — the current blue/green mix is a defect). Disabled "قريبًا" cards: dashed border, muted, `input disabled`, badge pill.

## Config (step 2b)
- Two-column `minmax(0,1fr) 300px` at ≥1000px; summary panel sticky at `top: 16px`; stack below.
- Question-mix rows: 60px min-height list rows, leading checkbox, stepper pair, total cell LTR-tabular Arabic-Indic value with `علامة/علامتان/علامات` noun logic (existing `marksNoun` kept).
- Coverage checkboxes: full-row 44px selectable labels; "اختيار الوحدة كاملة" secondary button per unit header.
- **Live total:** `--type-metric` 26/700 tabular; valid = primary wash + check icon; mismatch = warning wash + `role="alert"` + precise remedy copy (existing text kept). Latin/Arabic digit rule: prose Arabic-Indic, the `٦٥ / ٦٥` fraction stays LTR-isolated.
- Exam header preview: framed mini-sheet (document context!) — white, near-black text, no SaaS chrome around the sheet content; "معاينة فقط" pill 11/600.

## Sticky action bar
- Bottom sticky, surface + `--shadow-2` + top hairline; cost notice ("تستهلك عملية إنشاء واحدة" 13/600 + remaining 12px muted) at inline-start; primary CTA at inline-end with left-pointing arrow. Backdrop blur ≤ 8px only.

## Generation feedback
Full-screen blur overlay is retired → inline generation card per MASTER §9 (linear progress right→left + the four existing stage labels + helper line). Page beneath dims via scrim ≤ 40%, no blur.
