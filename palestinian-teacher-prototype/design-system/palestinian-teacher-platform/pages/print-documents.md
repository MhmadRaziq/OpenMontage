# Page override — Formal printed documents (ورقة عمل / اختبار شهري / نماذج المعلم)

**This is a separate design context.** The printed worksheet/exam is a formal Palestinian school document. None of the SaaS tokens (washes, radius, shadows, hue accents, Alexandria display styling) may leak into `.assessment-document`, `.print-document`, or the exam header renderer. The app frames the document; the document itself obeys only the rules below.

## Typography
- Family: **Noto Naskh Arabic** (fallback Amiri → Noto Sans Arabic → Tahoma). Retire BeIN for document body (display face; poor 11pt rendering).
- Body 12pt / line-height 1.9; question prompts 12pt; instructions 11pt.
- Document title (h1) 16–18pt / 700, centered. Section headers 13pt / 700. No letter-spacing. Weights limited to 400/700.

## Color & ink
- Ink `#111` on white only. Permitted non-black ink: school crest artwork; teacher-copy watermarks ("نموذج الإجابة — نسخة المعلم") in ≤ 12% tint.
- Hairlines `#222` (header table, section rules); dotted answer rules `#444`. No colored washes, badges, pills, or shadows — ever.

## Layout (A4)
- 210mm × 297mm, 14mm padding (current), single column, RTL.
- Header: school name + crest centered; ministry/exam metadata as a bordered 3-column table (current `assessment-exam-grid` structure is correct — keep).
- Student row (اسم الطالب / الشعبة / التاريخ) as labeled blanks.
- Marks: Arabic-Indic digits with the marks-noun grammar (existing `marksPhrase`/`marksNoun` — keep); question numbering ١٫ ٢٫ ٣٫
- MCQ options: two-column grid with `◯` markers (current); answer lines: dotted rules 8–10mm apart; answer-space heights follow the existing `answer-space.ts` logic.
- Teacher versions (الإجابات / سلم التصحيح) reuse the same sheet with the version label centered under the title — same typography, plus answer blocks set apart by a light `#f2f2f2` ground only.

## Digital preview framing (app side)
- The preview dialog may present the sheet on a neutral `#eef1f6` ground with `--shadow-2` — this chrome belongs to the *app*, not the sheet.
- The in-config mini header preview keeps its 8–9px scaled-down rendering (it is a thumbnail, exempt from the 12px app floor).

## Print CSS
- `@page { size: A4; margin: 16mm }` (current); `break-inside: avoid` per question section (current); UI controls `display: none` in print (current). Keep `-webkit-print-color-adjust: exact` for the crest only.
